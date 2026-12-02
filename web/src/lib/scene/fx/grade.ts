import { Uniform, Vector3 } from 'three';
import { Effect } from 'postprocessing';

/**
 * The final colour grade, after tone mapping: split-toning (cool, teal shadows; warm
 * highlights) and a saturation trim. This is what makes the frame read as one image
 * instead of a pile of differently coloured models.
 */
const fragment = /* glsl */ `
uniform float saturation;
uniform vec3 shadowTint;
uniform vec3 highlightTint;
uniform float contrast;

void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
	vec3 c = inputColor.rgb;
	float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
	c = mix(vec3(l), c, saturation);
	c *= mix(shadowTint, highlightTint, smoothstep(0.05, 0.75, l));
	c = (c - 0.5) * contrast + 0.5;
	outputColor = vec4(clamp(c, 0.0, 1.0), inputColor.a);
}
`;

export class UnderwaterGrade extends Effect {
	constructor({
		saturation = 0.92,
		shadowTint = new Vector3(0.9, 1.0, 1.06),
		highlightTint = new Vector3(1.05, 1.02, 0.95),
		contrast = 1.06
	} = {}) {
		super('UnderwaterGrade', fragment, {
			uniforms: new Map<string, Uniform>([
				['saturation', new Uniform(saturation)],
				['shadowTint', new Uniform(shadowTint)],
				['highlightTint', new Uniform(highlightTint)],
				['contrast', new Uniform(contrast)]
			])
		});
	}
}
