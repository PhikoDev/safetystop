<script lang="ts">
	import { T, useTask } from '@threlte/core';
	import { AdditiveBlending, ConeGeometry, DoubleSide, ShaderMaterial } from 'three';
	import { mulberry32 } from '#lib/sim/prng.ts';

	interface Props {
		count?: number;
		seed?: number;
	}

	let { count = 14, seed = 7 }: Props = $props();

	/**
	 * God rays: open cones hanging from the surface, additive and depth-write off,
	 * fading out with distance from the surface. Cheap (one draw call per ray, no
	 * post-processing), which matters for the mobile target.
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

	const rays = $derived.by(() => {
		const rand = mulberry32(seed);
		return Array.from({ length: count }, () => ({
			x: (rand() - 0.5) * 70,
			z: (rand() - 0.5) * 70,
			radius: 1.5 + rand() * 3,
			length: 14 + rand() * 10,
			tilt: 0.12 + rand() * 0.08,
			phase: rand() * Math.PI * 2
		}));
	});

	let time = $state(0);
	useTask((delta) => {
		time += delta;
		material.uniforms.uTime.value = time;
	});
</script>

{#each rays as ray, i (i)}
	<T.Mesh
		{geometry}
		{material}
		position={[ray.x, 0, ray.z]}
		rotation={[ray.tilt + Math.sin(time * 0.15 + ray.phase) * 0.03, 0, ray.tilt * 0.5]}
		scale={[ray.radius, ray.length, ray.radius]}
		renderOrder={10}
	/>
{/each}
