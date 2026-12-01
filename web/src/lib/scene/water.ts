/**
 * Shared underwater shading, patched into three's standard material:
 * - caustics: the dancing light net the surface throws onto anything facing up,
 *   strongest in the shallows;
 * - grain: fine world-space noise so flat-coloured facets read as porous rock and coral.
 * One time uniform drives every patched material.
 */
import type { MeshStandardMaterial } from 'three';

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
	for (int i = 0; i < 4; i++) { v += a * uwNoise3(p); p *= 2.03; a *= 0.5; }
	return v;
}
vec2 uwHash2(vec2 p) {
	p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
	return fract(sin(p) * 43758.5453);
}
// Cellular noise: the gap between the nearest and second-nearest moving cell points
// is small along cell borders, which is exactly where caustic light gathers.
float uwCells(vec2 p, float t) {
	vec2 i = floor(p);
	vec2 f = fract(p);
	float d1 = 8.0, d2 = 8.0;
	for (int y = -1; y <= 1; y++)
	for (int x = -1; x <= 1; x++) {
		vec2 g = vec2(float(x), float(y));
		vec2 o = uwHash2(i + g);
		o = 0.5 + 0.42 * sin(t + 6.2831 * o);
		float d = length(g + o - f);
		if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) { d2 = d; }
	}
	return d2 - d1;
}
float uwCaustics(vec3 wp, float t) {
	// Warp the domain so cells are never regular polygons.
	vec2 w = vec2(uwNoise3(vec3(wp.xz * 0.21, t * 0.12)), uwNoise3(vec3(wp.zx * 0.21 + 5.0, t * 0.12)));
	vec2 p = wp.xz * 0.85 + w * 1.6;
	float a = 1.0 - smoothstep(0.0, 0.085, uwCells(p, t * 0.9));
	float b = 1.0 - smoothstep(0.0, 0.11, uwCells(p * 1.53 + 3.1, -t * 0.75));
	// Two nets overlapping: bright where they cross, faint elsewhere.
	float c = a * 0.55 + b * 0.35 + a * b * 1.3;
	// Patchy, like light focused through moving swell.
	c *= 0.3 + 0.9 * uwNoise3(vec3(wp.xz * 0.07, t * 0.06));
	// Deeper water spreads and dims the pattern.
	return c * exp(wp.y * 0.06);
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
}

/** Patches a MeshStandardMaterial with caustics and grain (see file header). */
export function underwater<T extends MeshStandardMaterial>(
	material: T,
	opts: UnderwaterOptions = {}
): T {
	const { grain = 0.12, caustics = 0.55 } = opts;
	material.onBeforeCompile = (shader) => {
		shader.uniforms.uTime = water.uTime;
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
				vUwPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
				vUwNormal = normalize(mat3(modelMatrix) * objectNormal);`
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
				${opts.colorGlsl ?? ''}`
			)
			.replace(
				'#include <normal_fragment_maps>',
				`#include <normal_fragment_maps>
				${opts.normalGlsl ?? ''}`
			)
			.replace(
				'#include <opaque_fragment>',
				`{
					// Flat-shaded materials have no smooth normal; derive the facet's from the surface.
					vec3 uwN = normalize(cross(dFdx(vUwPos), dFdy(vUwPos)));
					float up = clamp(uwN.y, 0.0, 1.0);
					outgoingLight += diffuseColor.rgb * uwCaustics(vUwPos, uTime) * up * ${caustics.toFixed(3)};
				}
				#include <opaque_fragment>`
			);
	};
	return material;
}
