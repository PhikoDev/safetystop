<script lang="ts">
	import { T, useTask } from '@threlte/core';
	import { BackSide, Color, ShaderMaterial, UniformsLib, UniformsUtils } from 'three';
	import { SUN_IN_AIR } from './sun.ts';

	interface Props {
		/** Colour of deep water, reflected by the surface outside Snell's window. */
		water: string;
	}

	let { water }: Props = $props();

	/**
	 * The underside of the sea surface, from the optics rather than a painted texture.
	 * Every point gets a normal from a sum of small waves; the view ray is refracted out
	 * through that facet (Snell's law, n = 1.33). If it escapes you see sky, and the sun
	 * glints wherever a facet points at it; if it can't (total internal reflection) the
	 * facet mirrors the dark water below. Snell's window, its crinkled edge and the glitter
	 * all fall out of that. Wave detail fades with distance so it never turns to noise.
	 */
	// svelte-ignore state_referenced_locally
	const material = new ShaderMaterial({
		side: BackSide,
		fog: true,
		uniforms: UniformsUtils.merge([
			UniformsLib.fog,
			{
				uTime: { value: 0 },
				uSunAir: { value: SUN_IN_AIR.clone() },
				uDeep: { value: new Color(water) },
				uSky: { value: new Color('#8fd3ea') }
			}
		]),
		vertexShader: /* glsl */ `
			#include <common>
			#include <fog_pars_vertex>
			varying vec3 vWorld;
			void main() {
				vec4 world = modelMatrix * vec4(position, 1.0);
				vWorld = world.xyz;
				vec4 mvPosition = viewMatrix * world;
				gl_Position = projectionMatrix * mvPosition;
				#include <fog_vertex>
			}
		`,
		fragmentShader: /* glsl */ `
			#include <common>
			#include <fog_pars_fragment>
			uniform float uTime;
			uniform vec3 uSunAir;
			uniform vec3 uDeep;
			uniform vec3 uSky;
			varying vec3 vWorld;

			// Slope (dh/dx, dh/dz) of one travelling wave.
			vec2 wave(vec2 p, vec2 dir, float wavelength, float steep, float speed) {
				float k = 6.2831 / wavelength;
				float phase = dot(normalize(dir), p) * k + uTime * speed;
				return normalize(dir) * steep * cos(phase);
			}

			void main() {
				vec3 ray = normalize(vWorld - cameraPosition);
				vec2 p = vWorld.xz;
				// Swell plus wind chop, from a few directions.
				vec2 slope = wave(p, vec2(1.0, 0.3), 7.0, 0.05, 1.1)
					+ wave(p, vec2(-0.4, 1.0), 3.1, 0.07, 1.7)
					+ wave(p, vec2(0.8, -0.7), 1.7, 0.08, 2.4)
					+ wave(p, vec2(-1.0, -0.2), 1.1, 0.07, 3.1)
					+ wave(p, vec2(0.3, 0.9), 0.7, 0.06, 3.9)
					+ wave(p, vec2(-0.7, 0.5), 0.45, 0.05, 4.8);
				// Far away, the facets are smaller than a pixel: average them out.
				float dist = length(vWorld - cameraPosition);
				slope *= 1.0 / (1.0 + dist * 0.06);
				vec3 n = normalize(vec3(-slope.x, 1.0, -slope.y));

				// Refract the upward view ray out of the water through this facet.
				vec3 out_ = refract(ray, -n, 1.33);
				vec3 colour;
				if (dot(out_, out_) < 0.001) {
					// Total internal reflection: the facet mirrors the water below.
					vec3 down = reflect(ray, -n);
					colour = uDeep * (0.55 + 0.35 * clamp(-down.y, 0.0, 1.0));
				} else {
					// Sky, brighter toward the zenith; some light still reflects back down.
					float zenith = clamp(out_.y, 0.0, 1.0);
					vec3 sky = uSky * (0.6 + 0.95 * zenith);
					float fresnel = pow(1.0 - clamp(dot(-ray, n), 0.0, 1.0), 5.0);
					colour = mix(sky, uDeep * 0.7, clamp(fresnel * 3.0, 0.0, 0.85));
					// The sun: a hard glint on facets that point at it.
					float s = max(dot(out_, uSunAir), 0.0);
					colour += vec3(1.0, 0.97, 0.88) * (pow(s, 2200.0) * 7.0 + pow(s, 180.0) * 0.35);
				}
				gl_FragColor = vec4(colour, 1.0);
				#include <fog_fragment>
			}
		`
	});

	useTask((delta) => {
		material.uniforms.uTime.value += delta;
	});
</script>

<T.Mesh rotation.x={-Math.PI / 2} position.y={0} {material} renderOrder={-1}>
	<T.PlaneGeometry args={[400, 400]} />
</T.Mesh>
