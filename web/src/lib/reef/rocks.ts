/**
 * Procedural reef rock: a noise-displaced sphere, cut flat where it meets the sand,
 * with growth on top (turf algae, coralline crusts) and darker, bare flanks.
 *
 * The shape is an explicit function of direction (`surface`), so the layout can plant
 * corals exactly on the rock and fit collision spheres without building any geometry.
 */
import { BufferAttribute, BufferGeometry, Color, IcosahedronGeometry, Vector3 } from 'three';
import { fbm3, noise3 } from './noise.ts';

export interface RockShape {
	x: number;
	z: number;
	/** Sand height under the rock centre. */
	ground: number;
	/** Half-extents of the (unrounded) rock body, metres. */
	sx: number;
	sy: number;
	sz: number;
	rotY: number;
	/** Shape and colour variation. */
	seed: number;
	/** Picks the bare-rock tone (also what a hiding octopus blends into). */
	tone: number;
}

/** Where the sphere is cut flat; everything below is buried. */
const CUT = -0.3;

/** Bare-rock flank tones (sRGB), one per terrain `colorIndex`. */
export const ROCK_TONES = ['#7d766a', '#6b716b', '#857664', '#71767a'];

/** Radius multiplier of the rock surface in unit direction (x, y, z). */
export function radius(x: number, y: number, z: number, seed: number): number {
	const lumps = fbm3(x * 1.4 + 11, y * 1.4, z * 1.4, seed) - 0.5;
	const detail = noise3(x * 4.5, y * 4.5 + 3, z * 4.5, seed + 7) - 0.5;
	return 1 + lumps * 0.55 + detail * 0.12;
}

/** World position of the rock surface in unit direction `dir` (model space, y up). */
export function surface(shape: RockShape, dir: Vector3, out = new Vector3()): Vector3 {
	const r = radius(dir.x, dir.y, dir.z, shape.seed);
	let y = dir.y * r;
	if (y < CUT) y = CUT;
	const lx = dir.x * r * shape.sx;
	const lz = dir.z * r * shape.sz;
	const cos = Math.cos(shape.rotY);
	const sin = Math.sin(shape.rotY);
	return out.set(
		shape.x + lx * cos + lz * sin,
		shape.ground + (y - CUT) * shape.sy - 0.12,
		shape.z - lx * sin + lz * cos
	);
}

/** Flat-shaded, vertex-coloured, world-space rock geometry (non-indexed). */
export function rockGeometry(shape: RockShape): BufferGeometry {
	const detail = Math.max(shape.sx, shape.sz) > 2.2 ? 3 : 2;
	const base = new IcosahedronGeometry(1, detail);
	const src = base.getAttribute('position');
	const count = src.count;
	const position = new Float32Array(count * 3);
	const dir = new Vector3();
	const p = new Vector3();
	for (let i = 0; i < count; i++) {
		dir.fromBufferAttribute(src, i).normalize();
		surface(shape, dir, p);
		position.set([p.x, p.y, p.z], i * 3);
	}
	base.dispose();

	// Colour per face: up-facing faces carry growth, flanks are rock, the base is shaded.
	const color = new Float32Array(count * 3);
	const tone = new Color(ROCK_TONES[shape.tone % ROCK_TONES.length]);
	const turf = [new Color('#6d7444'), new Color('#7f7a45'), new Color('#5f6c48')];
	const coralline = [new Color('#a07484'), new Color('#87709a'), new Color('#b0846c')];
	const sponges = [new Color('#c8823c'), new Color('#b8a03c'), new Color('#a8483c')];
	const a = new Vector3();
	const b = new Vector3();
	const c = new Vector3();
	const n = new Vector3();
	const col = new Color();
	const turfMix = new Color();
	const height = (CUT * -1 + 1.3) * shape.sy;
	for (let f = 0; f < count; f += 3) {
		a.fromArray(position, f * 3);
		b.fromArray(position, f * 3 + 3);
		c.fromArray(position, f * 3 + 6);
		n.subVectors(c, b).cross(b.clone().sub(a)).normalize();
		if (n.y < 0) n.negate();
		const cx = (a.x + b.x + c.x) / 3;
		const cy = (a.y + b.y + c.y) / 3;
		const cz = (a.z + b.z + c.z) / 3;
		// Smooth fields (not per-face picks), so neighbouring facets share a colour story.
		const patch = fbm3(cx * 0.5, cy * 0.5, cz * 0.5, shape.seed + 3, 3);
		// Growth needs light: tops and gentle shoulders; flanks stay bare rock.
		const growth = Math.min(1, Math.max(0, (n.y - 0.55) * 2.6)) * (0.4 + patch);
		const t = Math.min(1, Math.max(0, (patch - 0.3) * 2.5));
		turfMix
			.copy(turf[0])
			.lerp(turf[1], t)
			.lerp(turf[2], Math.max(0, t - 0.5));
		col.copy(tone).lerp(turfMix, Math.min(1, growth));
		const crust = fbm3(cx * 0.8, cy * 0.8, cz * 0.8, shape.seed + 9, 2);
		if (crust > 0.58)
			col.lerp(coralline[Math.floor(patch * 2.999)], Math.min(0.75, (crust - 0.58) * 4));
		// Encrusting sponges on the flanks, and dark hollows.
		const crustSponge = noise3(cx * 1.2 + 40, cy * 1.2, cz * 1.2, shape.seed + 31);
		if (n.y < 0.6 && crustSponge > 0.74) col.lerp(sponges[Math.floor(patch * 2.999)], 0.7);
		if (noise3(cx * 2.2, cy * 2.2, cz * 2.2, shape.seed + 41) < 0.2) col.multiplyScalar(0.62);
		// Darker streaks down the bare flanks.
		col.multiplyScalar(0.88 + 0.24 * noise3(cx * 0.6, cy * 3.5, cz * 0.6, shape.seed + 21));
		// Contact shadow toward the sand, and a little per-facet jitter.
		const above = (cy - (shape.ground - 0.12)) / Math.max(0.01, height);
		col.multiplyScalar(
			(0.55 + 0.45 * Math.min(1, above * 2.2)) *
				(0.97 + noise3(cx * 5, cy * 5, cz * 5, shape.seed) * 0.06)
		);
		for (let k = 0; k < 3; k++) color.set([col.r, col.g, col.b], (f + k) * 3);
	}

	const geo = new BufferGeometry();
	geo.setAttribute('position', new BufferAttribute(position, 3));
	geo.setAttribute('color', new BufferAttribute(color, 3));
	return geo;
}

/**
 * Collision spheres for a rock: a few overlapping spheres sized to its height, spread
 * over its footprint, so flat rocks don't get an invisible dome above them.
 */
export function rockColliders(
	shape: RockShape
): { x: number; y: number; z: number; radius: number }[] {
	const top = surface(shape, new Vector3(0, 1, 0)).y;
	const h = top - shape.ground;
	const r = Math.max(0.3, Math.min(h * 0.75, Math.min(shape.sx, shape.sz) * 0.9));
	const spheres = [];
	const cos = Math.cos(shape.rotY);
	const sin = Math.sin(shape.rotY);
	const reachX = Math.max(0, shape.sx * 0.85 - r * 0.6);
	const reachZ = Math.max(0, shape.sz * 0.85 - r * 0.6);
	const offsets: [number, number][] = [[0, 0]];
	if (reachX > r * 0.3) offsets.push([reachX, 0], [-reachX, 0]);
	if (reachZ > r * 0.3) offsets.push([0, reachZ], [0, -reachZ]);
	for (const [ox, oz] of offsets) {
		spheres.push({
			x: shape.x + ox * cos + oz * sin,
			y: shape.ground + Math.max(h - r, r * 0.35),
			z: shape.z - ox * sin + oz * cos,
			radius: r
		});
	}
	return spheres;
}
