/**
 * Shared underwater shading, patched into three's standard material:
 * - caustics: the dancing light net the surface throws onto anything facing up,
 *   strongest in the shallows;
 * - grain: fine world-space noise so flat-coloured facets read as porous rock and coral.
 * One time uniform drives every patched material.
 */
import type { MeshStandardMaterial } from 'three';
import { causticsTarget } from './causticsTexture.ts';

export const water = {
	uTime: { value: 0 }
};

/** GLSL: hash, value noise, fbm and an animated cellular caustic pattern. */
export const NOISE_GLSL = /* glsl */ `
float uwHash3(vec3 p) {
	p = fract(p * 0.3183099 + 0.1);
	p *= 17.0;
	return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float uwNoise3(vec3 x) {
	vec3 i = floor(x);
	vec3 f = fract(x);
	f = f * f * (3.0 - 2.0 * f);
	return mix(
		mix(mix(uwHash3(i), uwHash3(i + vec3(1, 0, 0)), f.x),
			mix(uwHash3(i + vec3(0, 1, 0)), uwHash3(i + vec3(1, 1, 0)), f.x), f.y),
		mix(mix(uwHash3(i + vec3(0, 0, 1)), uwHash3(i + vec3(1, 0, 1)), f.x),
			mix(uwHash3(i + vec3(0, 1, 1)), uwHash3(i + vec3(1, 1, 1)), f.x), f.y),
		f.z);
}
float uwFbm(vec3 p) {
	float v = 0.0, a = 0.5;
	for (int i = 0; i < 3; i++) { v += a * uwNoise3(p); p *= 2.03; a *= 0.5; }
	return v;
}
uniform sampler2D uCausticTex;
// Two samples of the precomputed caustics texture at different scales and drifts, so
// the 512-px tile never visibly repeats; deeper water spreads and dims the pattern.
float uwCaustics(vec3 wp, float t) {
	float a = texture2D(uCausticTex, wp.xz / 6.5 + vec2(t * 0.004, 0.0)).r;
	float b = texture2D(uCausticTex, wp.xz / 9.3 + vec2(0.31, t * -0.003)).r;
	float patchy = 0.45 + 0.75 * uwNoise3(vec3(wp.xz * 0.07, t * 0.06));
	return (a * 0.7 + b * 0.5) * patchy * exp(wp.y * 0.06);
}
`;

export interface UnderwaterOptions {
	/** Strength of the porous grain, 0..1. */
	grain?: number;
	/** Caustic brightness on up-facing surfaces. */
	caustics?: number;
	/** Extra GLSL run after the diffuse colour is known (can use vUwPos, vUwNormal). */
	colorGlsl?: string;
	/** Extra GLSL in the vertex shader after `transformed` is set. */
	vertexGlsl?: string;
	/** Extra declarations (attributes/varyings/uniforms) for the vertex shader. */
	vertexHead?: string;
	/** Extra declarations for the fragment shader. */
	fragmentHead?: string;
	/** Extra GLSL after the normal is known (can perturb the view-space `normal`). */
	normalGlsl?: string;
	/** Additional uniforms. */
	uniforms?: Record<string, { value: unknown }>;
	/**
	 * Which way a surface faces, for the caustics: `facet` derives it from the triangle
	 * (flat-shaded models without normals), `smooth` uses the interpolated vertex normal.
	 */
	normals?: 'facet' | 'smooth';
}

/**
 * The patch for animals: caustics and depth absorption like the reef (an orange octopus
 * at 16 m is brownish, not orange), but no rock grain, and smooth normals so the light net
 * slides over a turtle's shell instead of jumping between its facets.
 */
export const ANIMAL_WATER: UnderwaterOptions = { grain: 0, caustics: 0.45, normals: 'smooth' };

/** Patches a MeshStandardMaterial with caustics and grain (see file header). */
export function underwater<T extends MeshStandardMaterial>(
	material: T,
	opts: UnderwaterOptions = {}
): T {
	const { grain = 0.12, caustics = 0.55, normals = 'facet' } = opts;
	// Every patched material shares one function source; tell three the options differ.
	const key = JSON.stringify({ ...opts, uniforms: Object.keys(opts.uniforms ?? {}) });
	material.customProgramCacheKey = () => key;
	material.onBeforeCompile = (shader) => {
		shader.uniforms.uTime = water.uTime;
		shader.uniforms.uCausticTex = { value: causticsTarget.texture };
		Object.assign(shader.uniforms, opts.uniforms ?? {});
		shader.vertexShader = shader.vertexShader
			.replace(
				'#include <common>',
				`#include <common>
				uniform float uTime;
				varying vec3 vUwPos;
				varying vec3 vUwNormal;
				${opts.vertexHead ?? ''}`
			)
			.replace(
				'#include <begin_vertex>',
				`#include <begin_vertex>
				${opts.vertexGlsl ?? ''}`
			)
			.replace(
				'#include <worldpos_vertex>',
				`#include <worldpos_vertex>
				#ifdef USE_INSTANCING
					vUwPos = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
					vUwNormal = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal);
				#else
					vUwPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
					vUwNormal = normalize(mat3(modelMatrix) * objectNormal);
				#endif`
			);
		shader.fragmentShader = shader.fragmentShader
			.replace(
				'#include <common>',
				`#include <common>
				uniform float uTime;
				varying vec3 vUwPos;
				varying vec3 vUwNormal;
				${NOISE_GLSL}
				${opts.fragmentHead ?? ''}`
			)
			.replace(
				'#include <color_fragment>',
				`#include <color_fragment>
				diffuseColor.rgb *= 1.0 + ${grain.toFixed(3)} * (uwNoise3(vUwPos * 7.0) * 2.0 - 1.0)
					+ ${(grain * 0.8).toFixed(3)} * (uwNoise3(vUwPos * 1.3) * 2.0 - 1.0);
				${opts.colorGlsl ?? ''}
				// Water absorbs red light first, then green: the deeper the surface, the bluer.
				diffuseColor.rgb *= exp(-vec3(0.05, 0.018, 0.01) * max(0.0, -vUwPos.y));`
			)
			.replace(
				'#include <normal_fragment_maps>',
				`#include <normal_fragment_maps>
				${opts.normalGlsl ?? ''}`
			)
			.replace(
				'#include <opaque_fragment>',
				`{
					${
						normals === 'smooth'
							? 'vec3 uwN = normalize(vUwNormal);'
							: `// Flat-shaded materials have no smooth normal; derive the facet's from the surface.
					vec3 uwN = normalize(cross(dFdx(vUwPos), dFdy(vUwPos)));`
					}
					float up = clamp(uwN.y, 0.0, 1.0);
					outgoingLight += diffuseColor.rgb * uwCaustics(vUwPos, uTime) * up * ${caustics.toFixed(3)};
				}
				#include <opaque_fragment>`
			);
	};
	return material;
}
