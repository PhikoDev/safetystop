import { DoubleSide, MeshStandardMaterial } from 'three';
import { underwater } from './water.ts';

/**
 * Weathered marble and limestone: faint veining, grime blotches, an olive algae film on
 * everything facing up, and pink specks of encrusting coralline algae. Smooth shading:
 * the ruins are modelled with real bevels, so they read as cut stone, not facets.
 */
export function stoneMaterial(): MeshStandardMaterial {
	// Double-sided: lathe and tube pieces (amphora mouths, the wreck's ribs) have open
	// edges, and no ruin should show a see-through hole from any angle.
	return underwater(
		new MeshStandardMaterial({
			vertexColors: true,
			roughness: 0.86,
			metalness: 0,
			side: DoubleSide
		}),
		{
			grain: 0.08,
			caustics: 0.75,
			colorGlsl: /* glsl */ `{
			vec3 p = vUwPos;
			float up = smoothstep(0.35, 0.9, vUwNormal.y);
			// Marble veins, faint: centuries underwater dull the polish.
			float warp = uwFbm(p * 0.32);
			float vein = 1.0 - smoothstep(0.0, 0.04, abs(fract(warp * 3.5 + p.y * 0.08) - 0.5));
			diffuseColor.rgb *= 1.0 - vein * 0.08;
			// Weathering: uneven grime, darker toward the base and in big blotches.
			float grime = uwFbm(p * 0.9 + 7.0);
			diffuseColor.rgb *= mix(0.62, 1.0, grime);
			// Algae streaks running down the sides.
			float streak = uwFbm(vec3(p.x * 2.4, p.y * 0.35, p.z * 2.4) + 5.0);
			diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.2, 0.1), (1.0 - up) * smoothstep(0.5, 0.75, streak) * 0.55);
			// Tops: turf algae and settled silt, the way real wrecks and ruins look.
			float turf = smoothstep(0.35, 0.65, uwFbm(p * 0.7 + 3.0));
			vec3 silt = vec3(0.42, 0.37, 0.25);
			vec3 algae = vec3(0.17, 0.21, 0.09);
			diffuseColor.rgb = mix(diffuseColor.rgb, mix(silt, algae, turf), up * 0.72);
			// Encrusting coralline algae: pink-violet patches anywhere.
			float crust = smoothstep(0.8, 0.88, uwNoise3(p * 4.2)) * smoothstep(0.4, 0.6, uwFbm(p * 0.5 + 11.0));
			diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.45, 0.17, 0.24), crust * 0.45);
			// Sponge and tunicate dots: small specks of colour.
			float dots = step(0.93, uwNoise3(p * 9.0));
			diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.55, 0.32, 0.08), dots * 0.5);
		}`
		}
	);
}
