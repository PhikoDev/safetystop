<script lang="ts">
	import { T, useTask, useThrelte } from '@threlte/core';
	import {
		AdditiveBlending,
		ConeGeometry,
		DoubleSide,
		Group,
		Mesh,
		Quaternion,
		ShaderMaterial,
		Vector3
	} from 'three';
	import { SUN_UNDERWATER } from './sun.ts';
	import { mulberry32 } from '#lib/sim/prng.ts';

	interface Props {
		count?: number;
		seed?: number;
	}

	let { count = 18, seed = 7 }: Props = $props();

	/**
	 * Light shafts: open cones hanging from the surface, additive and depth-write off,
	 * fading out with depth. They all slant along the refracted sun direction, so they're
	 * parallel like real shafts, and they wrap around the diver so there are always some
	 * nearby. Real geometry, so they sit correctly in the water at any viewing angle.
	 */
	const material = new ShaderMaterial({
		transparent: true,
		depthWrite: false,
		blending: AdditiveBlending,
		side: DoubleSide,
		uniforms: { uTime: { value: 0 } },
		vertexShader: /* glsl */ `
			varying float vFade;
			varying vec2 vUv;
			void main() {
				vUv = uv;
				// Cone geometry: uv.y = 1 at the tip (surface), 0 at the base (deep).
				vFade = uv.y;
				gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
			}
		`,
		fragmentShader: /* glsl */ `
			uniform float uTime;
			varying float vFade;
			varying vec2 vUv;
			void main() {
				float shimmer = 0.75 + 0.25 * sin(uTime * 0.8 + vUv.x * 18.0);
				float edge = smoothstep(0.0, 0.25, vUv.x) * smoothstep(1.0, 0.75, vUv.x);
				float a = pow(vFade, 1.6) * shimmer * (0.35 + 0.65 * edge) * 0.14;
				gl_FragColor = vec4(vec3(0.75, 0.95, 1.0) * a, a);
			}
		`
	});

	const geometry = new ConeGeometry(1, 1, 12, 1, true);
	// Tip at y=0 (the surface), base at y=-1, so scale.y is simply the ray length.
	geometry.translate(0, -0.5, 0);

	/** Shafts live in an 80 m square that follows the diver (wrapping like a treadmill). */
	const SPAN = 80;
	// svelte-ignore state_referenced_locally
	const rand = mulberry32(seed);
	// Cone axis (+y) turned onto the sun direction: the shafts slant down, away from the sun.
	const slant = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), SUN_UNDERWATER);
	const group = new Group();
	// svelte-ignore state_referenced_locally
	const rays = Array.from({ length: count }, () => {
		const mesh = new Mesh(geometry, material);
		mesh.quaternion.copy(slant);
		mesh.renderOrder = 10;
		mesh.frustumCulled = false;
		group.add(mesh);
		return {
			mesh,
			x: rand() * SPAN,
			z: rand() * SPAN,
			radius: 1.2 + rand() * 2.8,
			length: 14 + rand() * 12,
			phase: rand() * Math.PI * 2
		};
	});

	const { camera } = useThrelte();
	const wrap = (v: number, centre: number) =>
		centre + ((((v - centre) % SPAN) + SPAN * 1.5) % SPAN) - SPAN / 2;

	// Updated imperatively: no reactive state touched per frame.
	let time = 0;
	useTask((delta) => {
		time += delta;
		material.uniforms.uTime.value = time;
		const { x, z } = camera.current.position;
		for (const r of rays) {
			r.mesh.position.set(wrap(r.x, x), 0, wrap(r.z, z));
			r.mesh.scale.set(r.radius * (1 + Math.sin(time * 0.2 + r.phase) * 0.15), r.length, r.radius);
		}
	});
</script>

<T is={group} />
