/**
 * Caustics, rendered once per frame into a small tileable texture that every underwater
 * material samples, instead of each pixel computing the cellular pattern itself. The
 * pattern is periodic (cells wrap at the tile edge), so it repeats seamlessly; materials
 * sample it twice at different scales so the repeat is never visible.
 */
import {
	LinearFilter,
	Mesh,
	OrthographicCamera,
	PlaneGeometry,
	RepeatWrapping,
	Scene,
	ShaderMaterial,
	WebGLRenderTarget,
	type WebGLRenderer
} from 'three';

const SIZE = 512;

export const causticsTarget = new WebGLRenderTarget(SIZE, SIZE, {
	wrapS: RepeatWrapping,
	wrapT: RepeatWrapping,
	minFilter: LinearFilter,
	magFilter: LinearFilter,
	depthBuffer: false
});

const material = new ShaderMaterial({
	uniforms: { uTime: { value: 0 } },
	vertexShader: /* glsl */ `
		varying vec2 vUv;
		void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
	`,
	fragmentShader: /* glsl */ `
		uniform float uTime;
		varying vec2 vUv;
		vec2 hash2(vec2 p) {
			p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
			return fract(sin(p) * 43758.5453);
		}
		// Periodic cellular noise: cell coordinates wrap every 'period' cells.
		float cells(vec2 uv, float period, float t) {
			vec2 p = uv * period;
			vec2 i = floor(p);
			vec2 f = fract(p);
			float d1 = 8.0, d2 = 8.0;
			for (int y = -1; y <= 1; y++)
			for (int x = -1; x <= 1; x++) {
				vec2 g = vec2(float(x), float(y));
				vec2 o = hash2(mod(i + g, period));
				o = 0.5 + 0.42 * sin(t + 6.2831 * o);
				float d = length(g + o - f);
				if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) { d2 = d; }
			}
			return d2 - d1;
		}
		void main() {
			// A gentle periodic warp keeps the cells from looking like a grid.
			vec2 uv = vUv + 0.03 * vec2(sin(6.2831 * (vUv.y * 2.0) + uTime * 0.4), cos(6.2831 * (vUv.x * 2.0) + uTime * 0.35));
			float a = 1.0 - smoothstep(0.0, 0.09, cells(uv, 6.0, uTime * 0.9));
			float b = 1.0 - smoothstep(0.0, 0.11, cells(uv + 0.37, 9.0, -uTime * 0.7));
			float c = a * 0.55 + b * 0.35 + a * b * 1.3;
			gl_FragColor = vec4(vec3(c), 1.0);
		}
	`,
	depthTest: false,
	depthWrite: false
});

const scene = new Scene();
scene.add(new Mesh(new PlaneGeometry(2, 2), material));
const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

/** Renders this frame's caustics (call once per frame, before the scene). */
export function updateCaustics(renderer: WebGLRenderer, time: number) {
	material.uniforms.uTime.value = time;
	const previous = renderer.getRenderTarget();
	renderer.setRenderTarget(causticsTarget);
	renderer.render(scene, camera);
	renderer.setRenderTarget(previous);
}
