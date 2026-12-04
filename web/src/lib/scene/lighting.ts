/**
 * Light in open water. In the sea, the water itself is the light source: sunlight is
 * scattered by every cubic metre of it. So the water is bright toward the surface, darkest
 * straight down, and glows toward the sun. Three things here share that one model:
 *
 * - the fog: distant things fade into the water colour *in that direction*, not into one
 *   flat blue (three's fog shader chunks are patched once, globally);
 * - the backdrop: a sphere around the camera painted the same way, where nothing is;
 * - the environment map: the same water, pre-filtered (PMREM), so every standard material
 *   is lit from all around by it: blue-white from above, dark blue bounce from below, and
 *   a soft sheen at grazing angles.
 */
import {
	BackSide,
	Color,
	Mesh,
	PMREMGenerator,
	Scene,
	ShaderChunk,
	ShaderMaterial,
	SphereGeometry,
	type Texture,
	type Vector3,
	type WebGLRenderer
} from 'three';
import { SUN_UNDERWATER } from './sun.ts';

const vec3 = (v: Vector3) => `vec3(${v.x.toFixed(4)}, ${v.y.toFixed(4)}, ${v.z.toFixed(4)})`;

/**
 * GLSL: the colour of open water along a direction, given its colour looking horizontally.
 * Brighter and slightly greener upward, much darker downward, a halo toward the sun.
 */
export const WATER_LIGHT_GLSL = /* glsl */ `
vec3 uwWaterLight(vec3 base, vec3 dir) {
	float below = smoothstep(0.0, -0.9, dir.y);
	float above = smoothstep(0.0, 0.95, dir.y);
	vec3 c = base * mix(1.0, 0.4, below) * mix(vec3(1.0), vec3(1.55, 1.8, 1.7), above);
	float sun = max(dot(dir, ${vec3(SUN_UNDERWATER)}), 0.0);
	return c + base * vec3(0.8, 1.15, 1.1) * (pow(sun, 5.0) * 0.45 + pow(sun, 40.0) * 0.6);
}
`;

let fogPatched = false;

/**
 * Makes three's fog direction-aware (see the file header). Only the underwater scene uses
 * fog, so patching the shared chunks is safe; it runs once, before any material compiles.
 */
export function installWaterFog() {
	if (fogPatched) return;
	fogPatched = true;
	const patch = (name: keyof typeof ShaderChunk, find: string, replace: string) => {
		const src = ShaderChunk[name];
		if (!src.includes(find)) throw new Error(`water fog: ${name} has changed`);
		(ShaderChunk as Record<string, string>)[name] = src.replace(find, replace);
	};
	patch(
		'fog_pars_vertex',
		'varying float vFogDepth;',
		'varying float vFogDepth;\nvarying vec3 vFogDir;'
	);
	// World-space view direction: the view-space offset rotated back by the view matrix.
	patch(
		'fog_vertex',
		'vFogDepth = - mvPosition.z;',
		'vFogDepth = - mvPosition.z;\n\tvFogDir = ( vec4( mvPosition.xyz, 0.0 ) * viewMatrix ).xyz;'
	);
	patch(
		'fog_pars_fragment',
		'varying float vFogDepth;',
		`varying float vFogDepth;\n\tvarying vec3 vFogDir;\n${WATER_LIGHT_GLSL}`
	);
	patch(
		'fog_fragment',
		'fogColor, fogFactor',
		'uwWaterLight( fogColor, normalize( vFogDir ) ), fogFactor'
	);
}

/**
 * Painted water: `color` is the horizontal colour, `gain` scales the whole sphere,
 * `below` darkens the lower half further, `sunDisc` adds the sun itself.
 */
function waterSphereMaterial(color: Color, { gain = 1, below = 1, sunDisc = 0 } = {}) {
	return new ShaderMaterial({
		side: BackSide,
		depthWrite: false,
		fog: false,
		uniforms: { uColor: { value: color } },
		vertexShader: /* glsl */ `
			varying vec3 vDir;
			void main() {
				vDir = position;
				gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
			}
		`,
		fragmentShader: /* glsl */ `
			uniform vec3 uColor;
			varying vec3 vDir;
			${WATER_LIGHT_GLSL}
			void main() {
				vec3 dir = normalize(vDir);
				vec3 c = uwWaterLight(uColor, dir) * ${gain.toFixed(3)};
				c *= mix(1.0, ${below.toFixed(3)}, smoothstep(0.0, -0.9, dir.y));
				// The sun itself, for the environment map's specular highlights.
				c += vec3(1.0, 0.97, 0.9) * pow(max(dot(dir, ${vec3(SUN_UNDERWATER)}), 0.0), 300.0) * ${sunDisc.toFixed(2)};
				gl_FragColor = vec4(c, 1.0);
			}
		`
	});
}

/**
 * The open water behind everything, replacing a flat `scene.background`. Follows the
 * camera; drawn first and without depth, so the scene and the surface paint over it.
 */
export function createBackdrop(color: Color) {
	const mesh = new Mesh(new SphereGeometry(150, 32, 16), waterSphereMaterial(color));
	mesh.frustumCulled = false;
	mesh.renderOrder = -1000;
	return mesh;
}

/**
 * The environment map: the same water, brighter (it stands in for the hemisphere light it
 * replaced) and with the sun in it. Built once; the depth-dependent darkening is done per
 * surface by the underwater material patch, so the map doesn't need to change.
 */
export function createWaterEnvironment(renderer: WebGLRenderer): Texture {
	const scene = new Scene();
	const sphere = new Mesh(
		new SphereGeometry(10, 64, 32),
		waterSphereMaterial(new Color('#6cc3d6'), { gain: 1.3, below: 0.3, sunDisc: 6 })
	);
	scene.add(sphere);
	const pmrem = new PMREMGenerator(renderer);
	const target = pmrem.fromScene(scene, 0.03);
	pmrem.dispose();
	sphere.geometry.dispose();
	sphere.material.dispose();
	return target.texture;
}
