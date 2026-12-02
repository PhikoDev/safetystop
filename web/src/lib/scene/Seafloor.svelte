<script lang="ts">
	import { T } from '@threlte/core';
	import { MeshStandardMaterial, PlaneGeometry } from 'three';
	import { FLOOR_DEPTH, FLOOR_SIZE, floorY } from '#lib/sim/terrain.ts';
	import { underwater } from './water.ts';

	interface Props {
		seed: number;
	}

	let { seed }: Props = $props();

	/** Finer than the collision grid, so dunes shade smoothly instead of in big facets. */
	const SEGMENTS = 128;

	/**
	 * The floor follows the same `floorY` the diver collides with; all small-scale detail
	 * (ripples, grain, colour) lives in the shader, so it costs no geometry.
	 */
	function buildFloor(seed: number) {
		const geo = new PlaneGeometry(FLOOR_SIZE, FLOOR_SIZE, SEGMENTS, SEGMENTS);
		geo.rotateX(-Math.PI / 2);
		const pos = geo.attributes.position;
		for (let i = 0; i < pos.count; i++) {
			pos.setY(i, floorY(seed, pos.getX(i), pos.getZ(i)) + FLOOR_DEPTH);
		}
		geo.computeVertexNormals();
		return geo;
	}

	const material = underwater(new MeshStandardMaterial({ roughness: 1, color: '#ffffff' }), {
		grain: 0,
		caustics: 0.7,
		fragmentHead: /* glsl */ `
			// Ripple height: wave-formed bands, bent by noise so they never look ruled,
			// fading in and out across the floor.
			float sandRipple(vec2 p) {
				float bend = uwNoise3(vec3(p * 0.18, 3.3)) * 6.0;
				float r = sin(dot(p, vec2(0.83, 0.55)) * 3.1 + bend);
				return (r * 0.5 + 0.5) * (0.35 + 0.65 * uwNoise3(vec3(p * 0.07, 7.0)));
			}`,
		// Light the ripples: tilt the normal along the ripple slope.
		normalGlsl: /* glsl */ `{
			float e = 0.08;
			float h0 = sandRipple(vUwPos.xz);
			vec2 slope = vec2(sandRipple(vUwPos.xz + vec2(e, 0.0)) - h0, sandRipple(vUwPos.xz + vec2(0.0, e)) - h0) / e;
			vec3 worldTilt = vec3(-slope.x, 0.0, -slope.y) * 0.12;
			normal = normalize(normal + (viewMatrix * vec4(worldTilt, 0.0)).xyz);
		}`,
		colorGlsl: /* glsl */ `
			vec3 p = vUwPos;
			// Large patches: pale coral sand, warmer drifts, greyer silt.
			float patches = uwFbm(vec3(p.xz * 0.045, 1.7));
			float drift = uwFbm(vec3(p.xz * 0.11 + 9.0, 4.2));
			// (Linear colour: ≈ #cdbd94 → #e0d3ad in sRGB.)
			vec3 sand = mix(vec3(0.61, 0.51, 0.30), vec3(0.75, 0.65, 0.42), smoothstep(0.35, 0.65, patches));
			sand = mix(sand, vec3(0.46, 0.44, 0.35), smoothstep(0.55, 0.8, drift) * 0.5);
			// Ripple crests catch a little more light-coloured sand.
			sand *= 0.94 + 0.1 * sandRipple(p.xz);
			// Grain and the odd darker speck of shell grit.
			sand *= 0.95 + 0.1 * uwNoise3(p * 18.0);
			sand *= 1.0 - 0.18 * step(0.93, uwNoise3(p * 9.0));
			diffuseColor.rgb = sand;
		`
	});

	const floor = $derived(buildFloor(seed));

	$effect(() => () => floor.dispose());
</script>

<T.Mesh geometry={floor} position.y={-FLOOR_DEPTH} {material} />
