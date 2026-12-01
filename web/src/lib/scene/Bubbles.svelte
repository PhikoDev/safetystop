<script lang="ts">
	import { T, useTask } from '@threlte/core';
	import {
		DynamicDrawUsage,
		IcosahedronGeometry,
		InstancedMesh,
		MeshStandardMaterial,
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

	const bubbles: Bubble[] = [];
	const mesh = new InstancedMesh(
		new IcosahedronGeometry(1, 1),
		new MeshStandardMaterial({
			color: '#e9fbff',
			transparent: true,
			opacity: 0.55,
			roughness: 0.1,
			metalness: 0.3,
			flatShading: true
		}),
		MAX
	);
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
			const radius = b.baseRadius * Math.cbrt(b.bornPressure / pressureAt(-b.y));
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
