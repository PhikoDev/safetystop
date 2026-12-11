/**
 * The error page's fish tank: the browser window is the front glass of a tank of water.
 *
 * The water is a shallow-water simulation (surface height plus horizontal flow on a grid,
 * walls at the window's edges). Moving the window accelerates the tank, and in the tank's
 * frame that shows up as the opposite force on the water: it lags, piles up against the
 * trailing wall, and sloshes back and forth until friction settles it. Things float on
 * the surface and drift with the current; the reef's animals swim underneath. Clicking
 * the water splashes; clicking a floating thing dunks it.
 */
import {
	ACESFilmicToneMapping,
	AmbientLight,
	AnimationMixer,
	Box3,
	BufferAttribute,
	BufferGeometry,
	CanvasTexture,
	CapsuleGeometry,
	Color,
	ConeGeometry,
	CylinderGeometry,
	DataTexture,
	DataUtils,
	DirectionalLight,
	DoubleSide,
	Group,
	HalfFloatType,
	HemisphereLight,
	LinearFilter,
	LinearMipmapLinearFilter,
	Mesh,
	MeshBasicMaterial,
	MeshPhysicalMaterial,
	MeshStandardMaterial,
	Object3D,
	PerspectiveCamera,
	PlaneGeometry,
	PMREMGenerator,
	Points,
	PointsMaterial,
	Quaternion,
	Raycaster,
	RedFormat,
	RepeatWrapping,
	Scene,
	ShaderMaterial,
	SphereGeometry,
	SRGBColorSpace,
	TorusGeometry,
	Vector2,
	Vector3,
	WebGLRenderer
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { ANIMALS, loadGltf } from '#lib/scene/models.ts';

const NX = 90; // water cells, left to right
const NZ = 18; // front to back
const TD = 7; // tank depth (world units, z from 0 back to -TD)
const Y0 = -0.5; // still-water level
const FOV = 38;
/**
 * Gravity in world units/s². Lower than true scale (~580) on purpose: the water reads
 * as heavier and calmer, rolling back and forth in about two seconds instead of one.
 */
const G = 140;
/**
 * How much of the window's acceleration reaches the water: a gentle lean and a slow
 * roll back, never a splash.
 */
const COUPLING = 0.3;
/** Friction on the flow (1/s): a slosh fades within a few swings. */
const DRAG = 0.8;
/** The idle swell: a slow push on the water (units/s²) so it's never quite still. */
/** How long the window's position takes to catch up (s): turns jumpy OS updates into a smooth push. */
const WINDOW_SMOOTHING = 0.12;
const SWELL = 3;
/** Per substep; stable well past this (checked against a standalone run of the solver). */
const VISCOSITY = 0.02;

export interface TankOptions {
	/** prefers-reduced-motion: no rising bubbles popping on the surface. */
	calm?: boolean;
	/** Called once a floating thing is under the pointer (for the cursor). */
	onHover?: (over: boolean) => void;
}

export function startTank(canvas: HTMLCanvasElement, label: string, opts: TankOptions = {}) {
	const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
	renderer.setClearColor(0x000000, 0);
	renderer.outputColorSpace = SRGBColorSpace;
	renderer.toneMapping = ACESFilmicToneMapping;
	renderer.toneMappingExposure = 1.05;

	const scene = new Scene();
	const pmrem = new PMREMGenerator(renderer);
	const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
	scene.environment = envTarget.texture;
	scene.environmentIntensity = 0.55;
	scene.add(new HemisphereLight(0xcff8ff, 0x0b3d4d, 0.9));
	scene.add(new AmbientLight(0x8fe9dc, 0.15));
	const sun = new DirectionalLight(0xfff4dc, 2.6);
	sun.position.set(-4, 12, 6);
	scene.add(sun);

	const camera = new PerspectiveCamera(FOV, 1, 0.1, 200);

	// ── Layout (depends on the window's shape) ────────────────────────────────────
	let TW = 20; // grid width: covers what's visible at the back of the tank
	let floorY = -5;
	let worldPerPx = 0.01;
	const tmpV = new Vector3();
	const tanHalf = Math.tan(((FOV / 2) * Math.PI) / 180);
	/** Half the visible width at depth z, on the water's surface. */
	const halfWAt = (z: number) => 1 / tmpV.set(1, Y0, z).project(camera).x;

	// ── Water: shallow-water equations on a staggered grid ─────────────────────────
	// eta: surface height above Y0 at cell centres. u: flow in x on the faces between
	// cells (NX + 1 per row); w: flow in z, likewise. The tank's side walls follow the
	// edges of the screen at every depth (it flares with the perspective), so the water
	// always fills the window and piles up against its edges. Cells outside are solid.
	const eta = new Float32Array(NX * NZ);
	const u = new Float32Array((NX + 1) * NZ);
	const w = new Float32Array(NX * (NZ + 1));
	const lo = new Int16Array(NZ); // first and last water cell in each row
	const hi = new Int16Array(NZ);
	const uOpen = new Uint8Array((NX + 1) * NZ);
	const wOpen = new Uint8Array(NX * (NZ + 1));
	let cells = NX * NZ;
	const dxOf = () => TW / NX;
	const dz = TD / NZ;
	const depth = () => Y0 - floorY;

	function shapeTank() {
		const d = dxOf();
		cells = 0;
		for (let iz = 0; iz < NZ; iz++) {
			const half = halfWAt(-(iz + 0.5) * dz) + d;
			lo[iz] = Math.max(0, Math.floor((TW / 2 - half) / d));
			hi[iz] = Math.min(NX - 1, Math.ceil((TW / 2 + half) / d) - 1);
			cells += hi[iz] - lo[iz] + 1;
		}
		uOpen.fill(0);
		wOpen.fill(0);
		for (let iz = 0; iz < NZ; iz++)
			for (let ix = lo[iz] + 1; ix <= hi[iz]; ix++) uOpen[iz * (NX + 1) + ix] = 1;
		for (let iz = 1; iz < NZ; iz++)
			for (let ix = Math.max(lo[iz], lo[iz - 1]); ix <= Math.min(hi[iz], hi[iz - 1]); ix++)
				wOpen[iz * NX + ix] = 1;
		eta.fill(0);
		u.fill(0);
		w.fill(0);
	}

	function etaAt(x: number, z: number): number {
		const fx = Math.min(NX - 1, Math.max(0, (x + TW / 2) / dxOf() - 0.5));
		const fz = Math.min(NZ - 1, Math.max(0, -z / dz - 0.5));
		const ix = Math.min(NX - 2, Math.floor(fx));
		const iz = Math.min(NZ - 2, Math.floor(fz));
		const tx = fx - ix;
		const tz = fz - iz;
		const a = eta[iz * NX + ix] * (1 - tx) + eta[iz * NX + ix + 1] * tx;
		const b = eta[(iz + 1) * NX + ix] * (1 - tx) + eta[(iz + 1) * NX + ix + 1] * tx;
		return a * (1 - tz) + b * tz;
	}
	const surfaceAt = (x: number, z: number) => Y0 + etaAt(x, z);

	/** The water's own velocity at a point (for things floating in it). */
	function flowAt(x: number, z: number): [number, number] {
		const fx = Math.min(NX, Math.max(0, (x + TW / 2) / dxOf()));
		const iz = Math.min(NZ - 1, Math.max(0, Math.floor(-z / dz)));
		const ix = Math.min(NX - 1, Math.floor(fx));
		const tx = fx - ix;
		const ux = u[iz * (NX + 1) + ix] * (1 - tx) + u[iz * (NX + 1) + ix + 1] * tx;
		const fz = Math.min(NZ, Math.max(0, -z / dz));
		const jz = Math.min(NZ - 1, Math.floor(fz));
		const jx = Math.min(NX - 1, Math.max(0, Math.floor((x + TW / 2) / dxOf())));
		const tz = fz - jz;
		const wz = w[jz * NX + jx] * (1 - tz) + w[(jz + 1) * NX + jx] * tz;
		// w runs towards the back (-z) when positive.
		return [ux, -wz];
	}

	/**
	 * Pushes the surface down around a point (negative raises it). The volume moved is
	 * put back evenly over the whole tank in `settle()`, so the water level never drifts.
	 */
	let displaced = 0;
	function displace(x: number, z: number, amount: number, radius = 0.7) {
		const d = dxOf();
		const cx = (x + TW / 2) / d - 0.5;
		const cz = -z / dz - 0.5;
		const rx = Math.ceil((radius * 3) / d);
		const rz = Math.ceil((radius * 3) / dz);
		for (let iz = Math.max(0, Math.floor(cz - rz)); iz <= Math.min(NZ - 1, cz + rz); iz++)
			for (let ix = Math.max(lo[iz], Math.floor(cx - rx)); ix <= Math.min(hi[iz], cx + rx); ix++) {
				const r2 = (((ix - cx) * d) ** 2 + ((iz - cz) * dz) ** 2) / (radius * radius);
				const dh = amount * Math.exp(-r2);
				eta[iz * NX + ix] -= dh;
				displaced += dh;
			}
	}
	function settle() {
		if (!displaced) return;
		const back = displaced / cells;
		for (let iz = 0; iz < NZ; iz++)
			for (let ix = lo[iz]; ix <= hi[iz]; ix++) eta[iz * NX + ix] += back;
		displaced = 0;
	}
	function splash(x: number, z: number, amount: number, radius = 0.7) {
		displace(x, z, amount, radius);
		settle();
	}

	/** Pushes all the water at once (units/s added to its flow), e.g. when the tank moves. */
	function push(ax: number, az: number) {
		for (let i = 0; i < u.length; i++) if (uOpen[i]) u[i] += ax;
		for (let i = 0; i < w.length; i++) if (wOpen[i]) w[i] += az;
	}

	function fluidStep(dt: number) {
		const d = dxOf();
		const H = depth();
		const damp = Math.exp(-DRAG * dt);
		// Momentum: the surface slope pushes the flow downhill; closed faces stay shut.
		for (let iz = 0; iz < NZ; iz++)
			for (let ix = lo[iz] + 1; ix <= hi[iz]; ix++) {
				const i = iz * (NX + 1) + ix;
				u[i] = (u[i] - (G * dt * (eta[iz * NX + ix] - eta[iz * NX + ix - 1])) / d) * damp;
			}
		for (let i = NX; i < NX * NZ; i++)
			if (wOpen[i]) w[i] = (w[i] - (G * dt * (eta[i] - eta[i - NX])) / dz) * damp;
		// Viscosity: neighbouring water drags along, which smooths grid-sized wiggles.
		// (Smoothing the surface height instead feeds back into the waves and blows up.)
		for (let iz = 0; iz < NZ; iz++) {
			const row = iz * (NX + 1);
			let prev = u[row + lo[iz]];
			for (let ix = lo[iz] + 1; ix <= hi[iz]; ix++) {
				const cur = u[row + ix];
				u[row + ix] += VISCOSITY * (prev + u[row + ix + 1] - 2 * cur);
				prev = cur;
			}
		}
		for (let ix = 0; ix < NX; ix++) {
			let prev = w[ix];
			for (let iz = 1; iz < NZ; iz++) {
				const i = iz * NX + ix;
				const cur = w[i];
				if (wOpen[i]) w[i] += VISCOSITY * (prev + w[i + NX] - 2 * cur);
				prev = cur;
			}
		}
		// Continuity: what flows in raises the surface.
		for (let iz = 0; iz < NZ; iz++)
			for (let ix = lo[iz]; ix <= hi[iz]; ix++) {
				const i = iz * NX + ix;
				const ui = iz * (NX + 1) + ix;
				const div = (u[ui + 1] - u[ui]) / d + (w[i + NX] - w[i]) / dz;
				eta[i] = Math.max(-H * 0.85, Math.min(H * 0.85, eta[i] - H * div * dt));
			}
	}

	/** Steps the water by `dt` seconds, in as many substeps as the wave speed needs. */
	function simulateWater(dt: number) {
		const c = Math.sqrt(G * depth());
		const n = Math.min(24, Math.ceil((dt * c * 1.6) / Math.min(dxOf(), dz)));
		for (let k = 0; k < n; k++) fluidStep(dt / n);
		// Off-screen solid cells mirror the wall's water line, so the mesh has no step.
		for (let iz = 0; iz < NZ; iz++) {
			const row = iz * NX;
			eta.fill(eta[row + lo[iz]], row, row + lo[iz]);
			eta.fill(eta[row + hi[iz]], row + hi[iz] + 1, row + NX);
		}
	}

	/**
	 * The tank's velocity just changed by `dvx` world units/s: everything inside keeps
	 * going as it was, so relative to the tank it moves the other way.
	 */
	function jolt(dvx: number) {
		push(-dvx, 0);
		for (const f of floaters) f.vel.x -= dvx;
	}

	// Surface height as a texture, so the walls know where the water line is.
	const heightData = new Uint16Array(NX * NZ);
	const heightTex = new DataTexture(heightData, NX, NZ, RedFormat, HalfFloatType);
	heightTex.magFilter = LinearFilter;
	heightTex.minFilter = LinearFilter;
	heightTex.needsUpdate = true;
	const sizeU = { value: new Vector2(TW, TD) };

	const vx = (ix: number) =>
		ix === 0 ? -TW / 2 : ix === NX - 1 ? TW / 2 : -TW / 2 + (ix + 0.5) * dxOf();
	const vz = (iz: number) => (iz === 0 ? 0 : iz === NZ - 1 ? -TD : -(iz + 0.5) * dz);

	const surfaceGeo = new BufferGeometry();
	surfaceGeo.setAttribute('position', new BufferAttribute(new Float32Array(NX * NZ * 3), 3));
	const idx: number[] = [];
	for (let iz = 0; iz < NZ - 1; iz++)
		for (let ix = 0; ix < NX - 1; ix++) {
			const a = iz * NX + ix;
			idx.push(a, a + NX, a + 1, a + 1, a + NX, a + NX + 1);
		}
	surfaceGeo.setIndex(idx);
	surfaceGeo.setAttribute('uv', new BufferAttribute(new Float32Array(NX * NZ * 2), 2));

	// Fine ripples too small for the simulation: a tiling normal map, two layers drifting
	// in different directions (the base normal map and the clear coat's), so the
	// highlights shimmer instead of sliding like a sticker.
	const RIPPLE = 128;
	const rippleData = new Uint8Array(RIPPLE * RIPPLE * 4);
	{
		const height = (x: number, y: number) => {
			const a = (x / RIPPLE) * Math.PI * 2;
			const b = (y / RIPPLE) * Math.PI * 2;
			return (
				Math.sin(a * 3 + Math.sin(b * 2) * 1.3) +
				0.6 * Math.sin(b * 5 + Math.sin(a * 3) * 1.1) +
				0.35 * Math.sin((a + b) * 7 + 1.7) +
				0.25 * Math.sin((a * 2 - b * 9) * 1 + Math.sin(a * 4))
			);
		};
		for (let y = 0; y < RIPPLE; y++)
			for (let x = 0; x < RIPPLE; x++) {
				const dx = height(x + 1, y) - height(x - 1, y);
				const dy = height(x, y + 1) - height(x, y - 1);
				const n = new Vector3(-dx * 2, -dy * 2, 1).normalize();
				rippleData.set(
					[(n.x * 0.5 + 0.5) * 255, (n.y * 0.5 + 0.5) * 255, (n.z * 0.5 + 0.5) * 255, 255],
					(y * RIPPLE + x) * 4
				);
			}
	}
	const rippleTex = (repeat: number) => {
		const t = new DataTexture(rippleData, RIPPLE, RIPPLE);
		t.wrapS = t.wrapT = RepeatWrapping;
		t.magFilter = LinearFilter;
		t.minFilter = LinearMipmapLinearFilter;
		t.generateMipmaps = true;
		t.repeat.set(repeat, repeat);
		t.needsUpdate = true;
		return t;
	};
	const ripplesA = rippleTex(0.45);
	const ripplesB = rippleTex(0.6);

	const surface = new Mesh(
		surfaceGeo,
		new MeshPhysicalMaterial({
			color: 0x0b5a6b,
			roughness: 0.12,
			metalness: 0,
			transparent: true,
			opacity: 0.82,
			depthWrite: false,
			side: DoubleSide,
			// The sky it reflects is the sea's own blue-green, not the studio's gray.
			specularColor: 0x6fd3df,
			specularIntensity: 0.7,
			clearcoat: 0.25,
			clearcoatRoughness: 0.08,
			envMapIntensity: 0.3,
			normalMap: ripplesA,
			normalScale: new Vector2(0.07, 0.07),
			clearcoatNormalMap: ripplesB,
			clearcoatNormalScale: new Vector2(0.05, 0.05)
		})
	);
	surface.renderOrder = 2;
	surface.frustumCulled = false;
	scene.add(surface);

	// The water's cut face behind the front glass: light near the top, deep below.
	const frontGeo = new BufferGeometry();
	frontGeo.setAttribute('position', new BufferAttribute(new Float32Array(NX * 2 * 3), 3));
	const frontColor = new Float32Array(NX * 2 * 4);
	for (let ix = 0; ix < NX; ix++) {
		frontColor.set([0.03, 0.3, 0.38, 0.3], ix * 8);
		frontColor.set([0.005, 0.04, 0.07, 0.88], ix * 8 + 4);
	}
	frontGeo.setAttribute('color', new BufferAttribute(frontColor, 4));
	const fIdx: number[] = [];
	for (let ix = 0; ix < NX - 1; ix++) {
		const a = ix * 2;
		fIdx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
	}
	frontGeo.setIndex(fIdx);
	const front = new Mesh(
		frontGeo,
		new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false })
	);
	front.renderOrder = 3;
	front.frustumCulled = false;
	scene.add(front);
	// The water line on the glass.
	const lineGeo = new BufferGeometry();
	lineGeo.setAttribute('position', new BufferAttribute(new Float32Array(NX * 2 * 3), 3));
	lineGeo.setIndex(fIdx);
	const line = new Mesh(
		lineGeo,
		new MeshBasicMaterial({ color: 0x9ff3e6, transparent: true, opacity: 0.6, depthWrite: false })
	);
	line.renderOrder = 4;
	line.frustumCulled = false;
	scene.add(line);

	function updateWaterMeshes() {
		const p = surfaceGeo.getAttribute('position') as BufferAttribute;
		for (let iz = 0; iz < NZ; iz++)
			for (let ix = 0; ix < NX; ix++) {
				const i = iz * NX + ix;
				p.setXYZ(i, vx(ix), Y0 + eta[i], vz(iz));
				heightData[i] = DataUtils.toHalfFloat(eta[i]);
			}
		p.needsUpdate = true;
		const uv = surfaceGeo.getAttribute('uv') as BufferAttribute;
		for (let iz = 0; iz < NZ; iz++)
			for (let ix = 0; ix < NX; ix++) uv.setXY(iz * NX + ix, vx(ix) / 3.5, vz(iz) / 3.5);
		uv.needsUpdate = true;
		surfaceGeo.computeVertexNormals();
		heightTex.needsUpdate = true;
		const f = frontGeo.getAttribute('position') as BufferAttribute;
		const l = lineGeo.getAttribute('position') as BufferAttribute;
		const lw = 0.022 * (camera.position.z / 15);
		for (let ix = 0; ix < NX; ix++) {
			const x = vx(ix);
			const y = Y0 + eta[ix];
			f.setXYZ(ix * 2, x, y, 0.001);
			f.setXYZ(ix * 2 + 1, x, floorY - 3, 0.001);
			l.setXYZ(ix * 2, x, y + lw, 0.002);
			l.setXYZ(ix * 2 + 1, x, y - lw, 0.002);
		}
		f.needsUpdate = true;
		l.needsUpdate = true;
	}

	// ── Sand floor and walls, lit by moving caustics, wet only below the water ───────
	const time = { value: 0 };
	const floorU = { value: -5 };
	const causticMaterial = (base: string, strength: number) =>
		new ShaderMaterial({
			side: DoubleSide,
			uniforms: {
				uTime: time,
				uBase: { value: new Color(base) },
				uStrength: { value: strength },
				uFloor: floorU,
				uHeight: { value: heightTex },
				uSize: sizeU
			},
			vertexShader: /* glsl */ `
				varying vec3 vWorld;
				void main() {
					vec4 w = modelMatrix * vec4(position, 1.0);
					vWorld = w.xyz;
					gl_Position = projectionMatrix * viewMatrix * w;
				}`,
			fragmentShader: /* glsl */ `
				uniform float uTime;
				uniform vec3 uBase;
				uniform float uStrength;
				uniform float uFloor;
				uniform sampler2D uHeight;
				uniform vec2 uSize;
				varying vec3 vWorld;
				// Domain-warped sine net: bright threads where the warped waves cross zero.
				float caustic(vec2 p, float t) {
					vec2 q = p;
					for (int i = 0; i < 3; i++) {
						float k = float(i);
						q += vec2(sin(q.y * 1.7 + t * 0.9 + k), cos(q.x * 1.5 - t * 0.7 + k * 1.3)) * 0.45;
					}
					float v = sin(q.x * 2.0) * sin(q.y * 2.0);
					return pow(1.0 - abs(v), 7.0);
				}
				void main() {
					vec2 uv = clamp(vec2(vWorld.x / uSize.x + 0.5, -vWorld.z / uSize.y), 0.0, 1.0);
					float water = ${Y0.toFixed(2)} + texture2D(uHeight, uv).r;
					if (vWorld.y > water + 0.01) discard;
					vec2 p = vec2(vWorld.x + vWorld.z * 0.7, vWorld.z * 0.7 + vWorld.y * 0.8) * 0.9;
					float c = caustic(p, uTime * 0.6);
					// Brighter near the surface, dimmer far back.
					float depth = clamp((vWorld.y - uFloor) / (${Y0.toFixed(2)} - uFloor), 0.0, 1.0);
					float fade = clamp(1.0 + vWorld.z / 10.0, 0.4, 1.0);
					vec3 col = uBase * (0.7 + 0.6 * depth) + vec3(0.6, 1.0, 0.92) * c * uStrength * fade;
					col = mix(vec3(0.01, 0.07, 0.1), col, fade);
					gl_FragColor = vec4(col, 1.0);
					#include <colorspace_fragment>
				}`
		});
	const floor = new Mesh(new PlaneGeometry(1, 1), causticMaterial('#2c4a44', 0.32));
	floor.rotation.x = -Math.PI / 2;
	const back = new Mesh(new PlaneGeometry(1, 1), causticMaterial('#0b3b4a', 0.12));
	scene.add(floor, back);

	function layout() {
		const wpx = innerWidth;
		const hpx = innerHeight;
		renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
		renderer.setSize(wpx, hpx, false);
		camera.aspect = wpx / hpx;
		// Portrait screens: back off until the floating numbers fit across.
		const camZ = Math.max(15, 4.6 / (tanHalf * camera.aspect));
		camera.position.set(0, camZ * 0.19, camZ);
		camera.lookAt(0, -0.2, -2);
		camera.updateProjectionMatrix();
		camera.updateMatrixWorld();
		// Wide enough for what's visible at the back (plus a cell of margin each side).
		TW = halfWAt(-TD) * 2 * (1 + 4 / NX);
		sizeU.value.set(TW, TD);
		// The sand meets the bottom edge of the screen at the glass.
		floorY = -3;
		while (floorY > -60 && tmpV.set(0, floorY, 0).project(camera).y > -1.02) floorY -= 0.1;
		worldPerPx = (2 * halfWAt(0)) / wpx;
		floorU.value = floorY;
		const wallH = Y0 - floorY + 6;
		floor.scale.set(TW * 1.5, TD, 1);
		floor.position.set(0, floorY, -TD / 2);
		back.scale.set(TW * 1.5, wallH, 1);
		back.position.set(0, floorY + wallH / 2, -TD);
		shapeTank();
	}
	layout();
	// ── Floating things ────────────────────────────────────────────────────────────
	// Each one is a rigid body (unit mass, position at its centre of mass). A few
	// "columns" under it measure how deep they sit in the water; each pushes up along the
	// local surface normal in proportion, and drags against the water's own flow. So
	// things float as deep as their density says, rock with phase lag, slide down slopes,
	// get carried by the current, and each bobs at its own rhythm.
	interface Floater {
		body: Group;
		pos: Vector3;
		vel: Vector3;
		q: Quaternion;
		/** Angular velocity (world, rad/s). */
		spin: Vector3;
		/** Collision radius. */
		r: number;
		/** Fraction of its volume that sits under water at rest (water = 1). */
		density: number;
		/** Half the height of each buoyancy column. */
		ey: number;
		/** Column centres in the body frame, relative to the centre of mass. */
		cols: Vector3[];
		inertia: number;
		/** Pushed under by a click: splashes when it pops back up. */
		dunked?: boolean;
	}
	const floaters: Floater[] = [];
	const std = (color: string | number, roughness = 0.5, extra = {}) =>
		new MeshStandardMaterial({ color, roughness, ...extra });

	interface FloaterSpec {
		/** Across the visible width at its depth, -1..1. */
		fx: number;
		z: number;
		r: number;
		density: number;
		ey: number;
		/** Column positions (x, z) in the body frame. */
		cols: [number, number][];
		/** Height of the centre of mass in the mesh's frame (< 0 = weighted bottom). */
		comY?: number;
		/** The mesh's rest orientation inside the body. */
		base?: Quaternion;
		yaw?: number;
	}
	function addFloater(mesh: Object3D, spec: FloaterSpec) {
		const comY = spec.comY ?? 0;
		const body = new Group();
		if (spec.base) mesh.quaternion.copy(spec.base);
		mesh.position.set(0, -comY, 0);
		body.add(mesh);
		const reach = Math.max(...spec.cols.map(([x, z]) => Math.hypot(x, z)));
		const floater: Floater = {
			body,
			pos: new Vector3(spec.fx * (halfWAt(spec.z) - 1), Y0 + 1 + Math.random() * 1.5, spec.z),
			vel: new Vector3(),
			q: new Quaternion().setFromAxisAngle(
				new Vector3(0, 1, 0),
				spec.yaw ?? (Math.random() - 0.5) * 0.6
			),
			spin: new Vector3(),
			r: spec.r,
			density: spec.density,
			ey: spec.ey,
			cols: spec.cols.map(([x, z]) => new Vector3(x, -comY, z)),
			inertia: (reach * reach + spec.ey * spec.ey) / 3 + comY * comY
		};
		body.traverse((o) => (o.userData.floater = floater));
		scene.add(body);
		floaters.push(floater);
	}

	// The status code, as foam bath blocks.
	const blockColors = ['#5eead4', '#fb923c', '#fcd34d', '#a5b4fc'];
	[...label].forEach((ch, k) => {
		const c = document.createElement('canvas');
		c.width = c.height = 256;
		const g = c.getContext('2d')!;
		g.fillStyle = blockColors[k % blockColors.length];
		g.fillRect(0, 0, 256, 256);
		g.fillStyle = '#06293a';
		g.font = "800 200px system-ui, -apple-system, 'Segoe UI', sans-serif";
		g.textAlign = 'center';
		g.textBaseline = 'middle';
		g.fillText(ch, 128, 142);
		const tex = new CanvasTexture(c);
		tex.colorSpace = SRGBColorSpace;
		tex.anisotropy = 4;
		// Foam, weighted at the bottom like a bath toy so it floats upright.
		const block = new Mesh(
			new RoundedBoxGeometry(1.3, 1.3, 1.3, 4, 0.18),
			std('#ffffff', 0.9, { map: tex })
		);
		const n = label.length;
		addFloater(block, {
			fx: ((k - (n - 1) / 2) * 1.9) / (halfWAt(-1.4) - 1),
			z: -1.4,
			r: 0.88,
			density: 0.62,
			ey: 0.65,
			comY: -0.35,
			cols: [
				[-0.45, -0.45],
				[0.45, -0.45],
				[-0.45, 0.45],
				[0.45, 0.45]
			],
			yaw: (k - 1) * 0.18
		});
	});

	// Ring buoy.
	{
		const ring = new Group();
		for (let k = 0; k < 8; k++) {
			const seg = new Mesh(
				new TorusGeometry(0.7, 0.2, 14, 10, Math.PI / 4),
				std(k % 2 ? '#f8fafc' : '#ef4444', 0.45)
			);
			seg.rotation.z = (k * Math.PI) / 4;
			ring.add(seg);
		}
		const base = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2);
		addFloater(ring, {
			fx: -0.72,
			z: -2.6,
			r: 0.95,
			density: 0.5,
			ey: 0.2,
			base,
			cols: [
				[-0.7, 0],
				[0.7, 0],
				[0, -0.7],
				[0, 0.7]
			]
		});
	}

	// Rubber duck.
	{
		const duck = new Group();
		const yellow = std('#fcd34d', 0.35);
		const body = new Mesh(new SphereGeometry(0.5, 24, 16), yellow);
		body.scale.set(1, 0.72, 1.25);
		const head = new Mesh(new SphereGeometry(0.3, 20, 14), yellow);
		head.position.set(0, 0.45, 0.32);
		const beak = new Mesh(new ConeGeometry(0.11, 0.26, 12), std('#fb923c', 0.4));
		beak.rotation.x = Math.PI / 2;
		beak.position.set(0, 0.42, 0.66);
		const eye = std('#0f172a', 0.2);
		for (const s of [-1, 1]) {
			const e = new Mesh(new SphereGeometry(0.045, 8, 6), eye);
			e.position.set(s * 0.14, 0.54, 0.56);
			duck.add(e);
		}
		const tail = new Mesh(new ConeGeometry(0.16, 0.3, 12), yellow);
		tail.rotation.x = -Math.PI / 2.6;
		tail.position.set(0, 0.2, -0.6);
		duck.add(body, head, beak, tail);
		addFloater(duck, {
			fx: 0.62,
			z: -2.2,
			r: 0.7,
			density: 0.5,
			ey: 0.36,
			comY: -0.12,
			yaw: -0.8,
			cols: [
				[-0.3, -0.4],
				[0.3, -0.4],
				[-0.3, 0.4],
				[0.3, 0.4]
			]
		});
	}

	// Message in a bottle.
	{
		const bottle = new Group();
		const glass = new MeshPhysicalMaterial({
			color: '#4ade80',
			roughness: 0.08,
			transparent: true,
			opacity: 0.45,
			clearcoat: 1
		});
		const bodyB = new Mesh(new CylinderGeometry(0.22, 0.22, 0.9, 20), glass);
		const shoulder = new Mesh(
			new SphereGeometry(0.22, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2),
			glass
		);
		shoulder.position.y = 0.45;
		const neck = new Mesh(new CylinderGeometry(0.08, 0.1, 0.32, 14), glass);
		neck.position.y = 0.72;
		const cork = new Mesh(new CylinderGeometry(0.075, 0.07, 0.14, 10), std('#a16207', 0.9));
		cork.position.y = 0.92;
		const note = new Mesh(new CylinderGeometry(0.1, 0.1, 0.6, 12), std('#fef3c7', 0.9));
		bottle.add(note, bodyB, shoulder, neck, cork);
		const base = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), Math.PI / 2 - 0.12);
		// Glass with air inside: about half under.
		addFloater(bottle, {
			fx: -0.3,
			z: -4.2,
			r: 0.75,
			density: 0.72,
			ey: 0.22,
			base,
			cols: [
				[-0.4, -0.12],
				[-0.4, 0.12],
				[0.45, -0.1],
				[0.45, 0.1]
			]
		});
	}

	// Beach ball.
	{
		const c = document.createElement('canvas');
		c.width = 512;
		c.height = 256;
		const g = c.getContext('2d')!;
		const stripes = ['#ef4444', '#f8fafc', '#3b82f6', '#f8fafc', '#facc15', '#f8fafc'];
		stripes.forEach((col, k) => {
			g.fillStyle = col;
			g.fillRect((k * 512) / stripes.length, 0, 512 / stripes.length + 1, 256);
		});
		const tex = new CanvasTexture(c);
		tex.colorSpace = SRGBColorSpace;
		const ball = new Mesh(new SphereGeometry(0.55, 32, 20), std('#ffffff', 0.3, { map: tex }));
		// Mostly air: rides high and skittish.
		addFloater(ball, {
			fx: 0.78,
			z: -4.6,
			r: 0.6,
			density: 0.28,
			ey: 0.55,
			cols: [
				[-0.28, -0.28],
				[0.28, -0.28],
				[-0.28, 0.28],
				[0.28, 0.28]
			]
		});
	}

	// Safety sausage (a diver's surface marker buoy).
	{
		const smb = new Mesh(new CapsuleGeometry(0.2, 1.5, 8, 16), std('#f97316', 0.5));
		const base = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), Math.PI / 2);
		addFloater(smb, {
			fx: 0.15,
			z: -5.3,
			r: 0.95,
			density: 0.6,
			ey: 0.2,
			base,
			yaw: 0.6,
			cols: [
				[-0.7, -0.1],
				[-0.7, 0.1],
				[0.7, -0.1],
				[0.7, 0.1]
			]
		});
	}

	// ── Animals underneath (loaded in the background; the tank works without them) ──
	const mixers: AnimationMixer[] = [];
	const swimmers: { obj: Object3D; path: (t: number) => Vector3 }[] = [];
	let disposed = false;
	async function animal(path: string, size: number, clip?: string) {
		const gltf = await loadGltf(path);
		if (disposed) return null;
		const root = cloneSkinned(gltf.scene);
		root.traverse((o) => {
			if (o instanceof Mesh) o.frustumCulled = false;
		});
		const box = new Box3().setFromObject(root);
		const dims = box.getSize(new Vector3());
		root.scale.setScalar(size / Math.max(dims.x, dims.y, dims.z));
		const centre = box.getCenter(new Vector3()).multiplyScalar(root.scale.x);
		root.position.sub(centre);
		const holder = new Group();
		holder.add(root);
		if (gltf.animations.length) {
			const mixer = new AnimationMixer(root);
			const pick =
				gltf.animations.find((a) => a.name.split('|').pop() === clip) ?? gltf.animations[0];
			const action = mixer.clipAction(pick);
			action.play();
			action.time = Math.random() * pick.duration;
			mixers.push(mixer);
		}
		scene.add(holder);
		return holder;
	}
	const midY = () => (Y0 + floorY) / 2;
	void (async () => {
		try {
			for (let k = 0; k < 3; k++) {
				const fish = await animal(ANIMALS.butterflyfish, 0.9, 'Swim');
				if (!fish) return;
				const speed = 0.16 + k * 0.05;
				const ph = k * 2.1;
				swimmers.push({
					obj: fish,
					path: (t) =>
						new Vector3(
							Math.cos(t * speed + ph) * halfWAt(-3) * (0.5 + k * 0.12),
							midY() + 0.5 - k * 0.7 + Math.sin(t * speed * 2.3 + ph) * 0.35,
							-3.2 + Math.sin(t * speed + ph) * (1.6 + k * 0.3)
						)
				});
			}
			const jelly = await animal(ANIMALS.jellyfish, 1.4, 'Swim');
			if (jelly)
				swimmers.push({
					obj: jelly,
					path: (t) =>
						new Vector3(
							-halfWAt(-4.5) * 0.35 + Math.sin(t * 0.07) * 1.5,
							midY() - 0.3 + Math.sin(t * 0.25) * 0.6,
							-4.5
						)
				});
			const star = await animal(ANIMALS.seastar, 1.1);
			if (star) {
				star.position.set(halfWAt(-3.5) * 0.5, floorY + 0.12, -3.5);
				star.rotation.y = 0.7;
			}
			const crab = await animal(ANIMALS.crab, 0.9, 'Walk');
			if (crab)
				swimmers.push({
					obj: crab,
					path: (t) =>
						new Vector3(
							Math.sin(t * 0.09) * halfWAt(-5.2) * 0.6,
							floorY + 0.3,
							-5.2 + Math.cos(t * 0.05) * 0.3
						)
				});
		} catch {
			// No animals is fine.
		}
	})();

	// ── Bubbles and spray ─────────────────────────────────────────────────────────
	const dot = document.createElement('canvas');
	dot.width = dot.height = 64;
	{
		const g = dot.getContext('2d')!;
		const grad = g.createRadialGradient(32, 32, 18, 32, 32, 31);
		grad.addColorStop(0, 'rgba(255,255,255,0.15)');
		grad.addColorStop(0.75, 'rgba(255,255,255,0.9)');
		grad.addColorStop(1, 'rgba(255,255,255,0)');
		g.fillStyle = grad;
		g.beginPath();
		g.arc(32, 32, 31, 0, Math.PI * 2);
		g.fill();
	}
	const dotTex = new CanvasTexture(dot);
	const BUBBLES = 70;
	const bubblePos = new Float32Array(BUBBLES * 3);
	const bubbleSpeed = new Float32Array(BUBBLES);
	function resetBubble(i: number, anywhere: boolean) {
		const z = -0.5 - Math.random() * (TD - 1);
		bubblePos[i * 3] = (Math.random() * 2 - 1) * halfWAt(z) * 0.95;
		bubblePos[i * 3 + 1] = anywhere ? floorY + Math.random() * (Y0 - floorY) : floorY;
		bubblePos[i * 3 + 2] = z;
		bubbleSpeed[i] = 0.012 + Math.random() * 0.02;
	}
	for (let i = 0; i < BUBBLES; i++) resetBubble(i, true);
	const bubbleGeo = new BufferGeometry();
	bubbleGeo.setAttribute('position', new BufferAttribute(bubblePos, 3));
	const bubbles = new Points(
		bubbleGeo,
		new PointsMaterial({
			size: 0.13,
			map: dotTex,
			transparent: true,
			opacity: 0.7,
			depthWrite: false,
			color: 0xe6fbff
		})
	);
	bubbles.frustumCulled = false;
	scene.add(bubbles);

	const SPRAY = 120;
	const sprayPos = new Float32Array(SPRAY * 3).fill(-999);
	const sprayVel = new Float32Array(SPRAY * 3);
	let sprayNext = 0;
	const sprayGeo = new BufferGeometry();
	sprayGeo.setAttribute('position', new BufferAttribute(sprayPos, 3));
	const spray = new Points(
		sprayGeo,
		new PointsMaterial({
			size: 0.16,
			map: dotTex,
			transparent: true,
			opacity: 0.85,
			depthWrite: false,
			color: 0xd9fbff
		})
	);
	spray.frustumCulled = false;
	spray.renderOrder = 5;
	scene.add(spray);
	function throwSpray(x: number, z: number, n: number, power: number) {
		const y = surfaceAt(x, z);
		for (let k = 0; k < n; k++) {
			const i = sprayNext++ % SPRAY;
			const a = Math.random() * Math.PI * 2;
			const s = (0.3 + Math.random()) * 0.04 * power;
			sprayPos.set([x, y, z], i * 3);
			sprayVel.set(
				[Math.cos(a) * s, (0.08 + Math.random() * 0.08) * power, Math.sin(a) * s],
				i * 3
			);
		}
	}
	// ── Simulation ────────────────────────────────────────────────────────────────
	const pw = new Vector3();
	const rel = new Vector3();
	const vp = new Vector3();
	const nrm = new Vector3();
	const force = new Vector3();
	const torque = new Vector3();
	const tmpT = new Vector3();
	const dq = new Quaternion();
	/** Water drag on a submerged column, per unit of buoyancy (1/s). */
	const DRAG_UP = 0.06;
	const DRAG_ALONG = 0.035;
	/** How much a bobbing column shoves water aside (rings around things that bob). */
	const WAKE = 0.05;

	function floaterStep(f: Floater, dt: number) {
		force.set(0, -G, 0);
		torque.set(0, 0, 0);
		let wet = 0;
		const lift = G / f.density / f.cols.length;
		for (const col of f.cols) {
			rel.copy(col).applyQuaternion(f.q);
			pw.copy(rel).add(f.pos);
			const h = surfaceAt(pw.x, pw.z);
			const sub = Math.min(1, Math.max(0, (h - (pw.y - f.ey)) / (2 * f.ey)));
			if (sub <= 0) continue;
			wet += sub / f.cols.length;
			// Buoyancy acts across the surface, so things slide down the slopes of waves.
			const e = 0.25;
			nrm
				.set(
					surfaceAt(pw.x - e, pw.z) - surfaceAt(pw.x + e, pw.z),
					2 * e,
					surfaceAt(pw.x, pw.z - e) - surfaceAt(pw.x, pw.z + e)
				)
				.normalize();
			tmpT.copy(nrm).multiplyScalar(lift * sub);
			// Drag against the water around this column (which flows, but doesn't sink).
			vp.copy(f.spin).cross(rel).add(f.vel);
			const [fx, fz] = flowAt(pw.x, pw.z);
			tmpT.x += (fx - vp.x) * lift * sub * DRAG_ALONG;
			tmpT.y += -vp.y * lift * sub * DRAG_UP;
			tmpT.z += (fz - vp.z) * lift * sub * DRAG_ALONG;
			force.add(tmpT);
			torque.add(rel.clone().cross(tmpT));
			// A column moving down pushes water out of the way, one moving up lets it back.
			displace(pw.x, pw.z, -vp.y * sub * dt * WAKE, 0.45);
		}
		f.vel.addScaledVector(force, dt);
		f.vel.multiplyScalar(Math.exp(-0.15 * dt)); // air
		f.pos.addScaledVector(f.vel, dt);
		f.spin.addScaledVector(torque, dt / f.inertia);
		f.spin.multiplyScalar(Math.exp(-(0.2 + 2.5 * wet) * dt));
		const angle = f.spin.length() * dt;
		if (angle > 1e-6) {
			dq.setFromAxisAngle(tmpT.copy(f.spin).normalize(), angle);
			f.q.premultiply(dq).normalize();
		}
		return wet;
	}

	let clock = 0;
	function step(dt: number) {
		clock += dt;
		// A slow, wandering swell, well off the tank's own rhythm so it never builds up.
		const swellX = SWELL * Math.sin(clock * 0.9) * Math.sin(clock * 0.23 + 1);
		const swellZ = SWELL * 0.5 * Math.sin(clock * 0.7 + 2);
		push(swellX * dt, swellZ * dt);
		simulateWater(dt);

		// Floaters, in small steps: a beach ball's bob is quick.
		const n = Math.ceil(dt / (1 / 180));
		for (const f of floaters) {
			let wet = 0;
			for (let k = 0; k < n; k++) wet = floaterStep(f, dt / n);
			if (f.dunked && wet < 0.9 && f.vel.y > 0) {
				f.dunked = false;
				splash(f.pos.x, f.pos.z, 0.3, 0.6);
				throwSpray(f.pos.x, f.pos.z, 10, 0.8);
			}
			// The tank's walls (the sides are the screen's edges).
			const minZ = -TD + f.r;
			const maxZ = -f.r * 0.6;
			if (f.pos.z < minZ || f.pos.z > maxZ) {
				f.pos.z = Math.min(maxZ, Math.max(minZ, f.pos.z));
				f.vel.z *= -0.3;
			}
			const side = halfWAt(f.pos.z) - f.r * 0.9;
			if (Math.abs(f.pos.x) > side) {
				f.pos.x = Math.sign(f.pos.x) * side;
				f.vel.x *= -0.3;
			}
		}
		settle();
		// Floaters bump into each other.
		for (let a = 0; a < floaters.length; a++)
			for (let b = a + 1; b < floaters.length; b++) {
				const A = floaters[a];
				const B = floaters[b];
				const ddx = B.pos.x - A.pos.x;
				const ddz = B.pos.z - A.pos.z;
				const d = Math.hypot(ddx, ddz) || 0.001;
				const overlap = A.r + B.r - d;
				if (overlap > 0) {
					const ux = ddx / d;
					const uz = ddz / d;
					A.pos.x -= (ux * overlap) / 2;
					A.pos.z -= (uz * overlap) / 2;
					B.pos.x += (ux * overlap) / 2;
					B.pos.z += (uz * overlap) / 2;
					const relV = (B.vel.x - A.vel.x) * ux + (B.vel.z - A.vel.z) * uz;
					if (relV < 0) {
						A.vel.x += relV * ux * 0.6;
						A.vel.z += relV * uz * 0.6;
						B.vel.x -= relV * ux * 0.6;
						B.vel.z -= relV * uz * 0.6;
						// A glancing knock sets them turning.
						const turn = ((B.vel.x - A.vel.x) * uz - (B.vel.z - A.vel.z) * ux) * 0.3;
						A.spin.y += turn;
						B.spin.y -= turn;
					}
				}
			}
		for (const f of floaters) {
			f.body.position.copy(f.pos);
			f.body.quaternion.copy(f.q);
		}

		for (let i = 0; i < BUBBLES; i++) {
			const x = bubblePos[i * 3];
			const z = bubblePos[i * 3 + 2];
			bubblePos[i * 3 + 1] += bubbleSpeed[i] * dt * 60;
			bubblePos[i * 3] += Math.sin(clock * 2 + i) * 0.18 * dt;
			if (bubblePos[i * 3 + 1] > surfaceAt(x, z) - 0.08) {
				if (!opts.calm) splash(x, z, 0.012, 0.35);
				resetBubble(i, false);
			}
		}
		for (let i = 0; i < SPRAY; i++) {
			if (sprayPos[i * 3 + 1] < -100) continue;
			const f = dt * 60; // spray speeds are per 60 Hz frame
			sprayVel[i * 3 + 1] -= 0.012 * f;
			sprayPos[i * 3] += sprayVel[i * 3] * f;
			sprayPos[i * 3 + 1] += sprayVel[i * 3 + 1] * f;
			sprayPos[i * 3 + 2] += sprayVel[i * 3 + 2] * f;
			if (
				sprayVel[i * 3 + 1] < 0 &&
				sprayPos[i * 3 + 1] < surfaceAt(sprayPos[i * 3], sprayPos[i * 3 + 2])
			)
				sprayPos[i * 3 + 1] = -999;
		}
		bubbleGeo.getAttribute('position').needsUpdate = true;
		sprayGeo.getAttribute('position').needsUpdate = true;
	}

	// ── The window's motion ───────────────────────────────────────────────────────
	// There's no "window moved" event, so screenX is polled every frame. The OS reports
	// positions in uneven bursts, so the tank follows the window on a critically damped
	// spring (no overshoot), and its acceleration is low-passed once more: the water gets
	// a smooth push that rises and fades, never a series of kicks.
	let tankX = screenX;
	let tankV = 0; // px/s
	let tankA = 0; // px/s², smoothed
	function trackWindow(dt: number) {
		const target = screenX;
		// A jump across monitors or a restored window isn't a throw.
		if (Math.abs(target - tankX) > 1500) {
			tankX = target;
			tankV = 0;
			tankA = 0;
			return;
		}
		// Smooth damp (as in game cameras): exact for any frame time.
		const omega = 2 / WINDOW_SMOOTHING;
		const x = omega * dt;
		const decay = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
		const change = tankX - target;
		const temp = (tankV + omega * change) * dt;
		const nextV = (tankV - omega * temp) * decay;
		tankX = target + (change + temp) * decay;
		tankA += ((nextV - tankV) / dt - tankA) * (1 - Math.exp(-dt / 0.1));
		tankV = nextV;
		jolt(tankA * dt * worldPerPx * COUPLING);
	}

	// ── Pointer: splash the water, dunk the floaters ──────────────────────────────
	const ray = new Raycaster();
	const ndc = new Vector2();
	function hit(e: PointerEvent) {
		ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
		ray.setFromCamera(ndc, camera);
		const objs = ray.intersectObjects(
			floaters.map((f) => f.body),
			true
		);
		if (objs.length) return { floater: objs[0].object.userData.floater as Floater };
		const water = ray.intersectObject(surface)[0];
		return water ? { point: water.point } : null;
	}
	function onDown(e: PointerEvent) {
		const target = hit(e);
		if (!target) return;
		if (target.floater) {
			const f = target.floater;
			f.vel.y -= 7;
			f.dunked = true;
			f.spin.x += (Math.random() - 0.5) * 4;
			f.spin.z += (Math.random() - 0.5) * 4;
			splash(f.pos.x, f.pos.z, 0.4, 0.7);
			throwSpray(f.pos.x, f.pos.z, 18, 1);
		} else if (target.point) {
			splash(target.point.x, target.point.z, 0.6, 0.6);
			throwSpray(target.point.x, target.point.z, 14, 0.9);
		}
	}
	let hovering = false;
	function onMove(e: PointerEvent) {
		if (e.pointerType !== 'mouse') return;
		const over = !!hit(e)?.floater;
		if (over !== hovering) opts.onHover?.((hovering = over));
	}
	canvas.addEventListener('pointerdown', onDown);
	canvas.addEventListener('pointermove', onMove);
	addEventListener('resize', layout);

	// ── Loop ──────────────────────────────────────────────────────────────────────
	let raf = 0;
	let last = performance.now();
	const tmp = new Vector3();
	function frame(t: number) {
		const dt = Math.min(0.1, (t - last) / 1000);
		last = t;
		// Every frame advances by its real duration, so motion is smooth at any refresh
		// rate (the water substeps itself as finely as it needs).
		if (dt > 0) {
			trackWindow(dt);
			step(Math.min(dt, 1 / 30));
		}
		time.value = t / 1000;
		ripplesA.offset.set(time.value * 0.031, time.value * 0.019);
		ripplesB.offset.set(-time.value * 0.023, time.value * 0.034);
		for (const m of mixers) m.update(dt);
		for (const s of swimmers) {
			const p = s.path(t / 1000);
			s.obj.position.copy(p);
			s.obj.lookAt(tmp.copy(s.path(t / 1000 + 0.3)));
		}
		updateWaterMeshes();
		renderer.render(scene, camera);
		raf = requestAnimationFrame(frame);
	}
	raf = requestAnimationFrame(frame);

	return () => {
		disposed = true;
		cancelAnimationFrame(raf);
		canvas.removeEventListener('pointerdown', onDown);
		canvas.removeEventListener('pointermove', onMove);
		removeEventListener('resize', layout);
		envTarget.dispose();
		pmrem.dispose();
		heightTex.dispose();
		scene.traverse((o) => {
			if (o instanceof Mesh || o instanceof Points) (o.geometry as BufferGeometry).dispose();
		});
		renderer.dispose();
	};
}
