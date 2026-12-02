<script lang="ts">
	import { T, useTask } from '@threlte/core';
	import {
		DynamicDrawUsage,
		IcosahedronGeometry,
		InstancedMesh,
		MeshBasicMaterial,
		Object3D,
		type Vector3
	} from 'three';
	import { pressureAt } from '#lib/sim/dive.ts';

	interface Props {
		/** Diver position; read every frame, never copied. */
		origin: Vector3;
		active: boolean;
		depthM: number;
	}

	let { origin, active, depthM }: Props = $props();

	const MAX = 160;
	const BREATH_PERIOD_S = 4.5;
	const PER_EXHALE = 14;
	const RISE_SPEED = 0.9;

	interface Bubble {
		x: number;
		y: number;
		z: number;
		age: number;
		delay: number;
		baseRadius: number;
		bornPressure: number;
		wobble: number;
	}

	/**
	 * Air seen in water: almost clear in the middle, a bright silvery rim where light
	 * reflects off the surface of the bubble (a Fresnel rim, cheap in the fragment shader).
	 */
	function bubbleMaterial() {
		const m = new MeshBasicMaterial({
			color: '#dff7ff',
			transparent: true,
			opacity: 1,
			depthWrite: false
		});
		m.onBeforeCompile = (shader) => {
			shader.vertexShader = shader.vertexShader
				.replace(
					'#include <common>',
					'#include <common>\nvarying vec3 vBubbleN;\nvarying vec3 vBubbleV;'
				)
				.replace(
					'#include <project_vertex>',
					`#include <project_vertex>
					vBubbleN = normalize(normalMatrix * normal);
					vBubbleV = normalize(-mvPosition.xyz);`
				);
			shader.fragmentShader = shader.fragmentShader
				.replace(
					'#include <common>',
					'#include <common>\nvarying vec3 vBubbleN;\nvarying vec3 vBubbleV;'
				)
				.replace(
					'#include <opaque_fragment>',
					`float rim = pow(1.0 - abs(dot(normalize(vBubbleN), normalize(vBubbleV))), 2.5);
					diffuseColor.a = 0.08 + rim * 0.75;
					#include <opaque_fragment>`
				);
		};
		return m;
	}

	const bubbles: Bubble[] = [];
	const mesh = new InstancedMesh(new IcosahedronGeometry(1, 2), bubbleMaterial(), MAX);
	mesh.instanceMatrix.setUsage(DynamicDrawUsage);
	mesh.frustumCulled = false;
	mesh.count = 0;
	const dummy = new Object3D();
	let sinceExhale = BREATH_PERIOD_S * 0.6;

	function exhale() {
		const p = pressureAt(depthM);
		for (let i = 0; i < PER_EXHALE && bubbles.length < MAX; i++) {
			// Regulator exhaust: a ring just beside and below the mask, out of the eye line.
			const angle = Math.random() * Math.PI * 2;
			const r = 0.35 + Math.random() * 0.2;
			bubbles.push({
				x: origin.x + Math.cos(angle) * r,
				y: origin.y - 0.25,
				z: origin.z + Math.sin(angle) * r,
				age: 0,
				delay: Math.random() * 0.35,
				baseRadius: 0.012 + Math.random() * 0.03,
				bornPressure: p,
				wobble: Math.random() * Math.PI * 2
			});
		}
	}

	useTask((delta) => {
		sinceExhale += delta;
		if (active && sinceExhale >= BREATH_PERIOD_S) {
			sinceExhale = 0;
			exhale();
		}

		let n = 0;
		for (let i = bubbles.length - 1; i >= 0; i--) {
			const b = bubbles[i];
			b.age += delta;
			if (b.age < b.delay) continue;
			b.y += RISE_SPEED * delta;
			b.x += Math.sin(b.age * 6 + b.wobble) * 0.15 * delta;
			if (b.y > -0.05 || b.age > 10) {
				bubbles.splice(i, 1);
				continue;
			}
			// Boyle's law: volume ∝ 1/P, so radius ∝ cbrt(P_born / P_now).
			// Real bubbles split once they grow past ~1 cm, so cap the size.
			const radius = Math.min(
				b.baseRadius * Math.cbrt(b.bornPressure / pressureAt(-b.y)),
				b.baseRadius * 1.8
			);
			dummy.position.set(b.x, b.y, b.z);
			dummy.scale.setScalar(radius);
			dummy.updateMatrix();
			mesh.setMatrixAt(n++, dummy.matrix);
		}
		mesh.count = n;
		mesh.instanceMatrix.needsUpdate = true;
	});
</script>

<T is={mesh} />
