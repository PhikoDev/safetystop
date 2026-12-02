/**
 * Procedural reef rock: a noise-displaced sphere, cut flat where it meets the sand,
 * with growth on top (turf algae, coralline crusts) and darker, bare flanks.
 *
 * The shape is an explicit function of direction (`surface`), so the layout can plant
 * corals exactly on the rock and fit collision spheres without building any geometry.
 */
import { BufferAttribute, BufferGeometry, Color, IcosahedronGeometry, Vector3 } from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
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

/**
 * Smooth-shaded, vertex-coloured, world-space rock geometry (non-indexed, with normals).
 * Rendered with the ruins' weathered-stone material, which adds silt, algae and crusts,
 * so natural rock and cut stone look like they've been in the same sea for centuries.
 */
export function rockGeometry(shape: RockShape): BufferGeometry {
	const detail = Math.max(shape.sx, shape.sz) > 2.2 ? 4 : 3;
	const base = new IcosahedronGeometry(1, detail);
	const src = base.getAttribute('position');
	const position = new Float32Array(src.count * 3);
	const dir = new Vector3();
	const p = new Vector3();
	for (let i = 0; i < src.count; i++) {
		dir.fromBufferAttribute(src, i).normalize();
		surface(shape, dir, p);
		position.set([p.x, p.y, p.z], i * 3);
	}
	base.dispose();
	// Weld the shared corners so normals come out smooth across faces.
	let geo = new BufferGeometry();
	geo.setAttribute('position', new BufferAttribute(position, 3));
	geo = mergeVertices(geo, 1e-4);
	geo.computeVertexNormals();
	geo = geo.toNonIndexed();

	const pos = geo.getAttribute('position');
	const nrm = geo.getAttribute('normal');
	const color = new Float32Array(pos.count * 3);
	const tone = new Color(ROCK_TONES[shape.tone % ROCK_TONES.length]);
	const turf = new Color('#6d7044');
	const col = new Color();
	const height = (CUT * -1 + 1.3) * shape.sy;
	for (let i = 0; i < pos.count; i++) {
		const x = pos.getX(i);
		const y = pos.getY(i);
		const z = pos.getZ(i);
		const ny = nrm.getY(i);
		// Smooth colour fields: growth on top, bare rock on the flanks, shade at the base.
		const patch = fbm3(x * 0.5, y * 0.5, z * 0.5, shape.seed + 3, 3);
		const growth = Math.min(1, Math.max(0, (ny - 0.45) * 2.4)) * (0.4 + patch);
		col.copy(tone).lerp(turf, Math.min(0.8, growth));
		col.multiplyScalar(0.82 + 0.3 * noise3(x * 0.9, y * 1.8, z * 0.9, shape.seed + 21));
		const above = (y - (shape.ground - 0.12)) / Math.max(0.01, height);
		col.multiplyScalar(0.55 + 0.45 * Math.min(1, above * 2.2));
		color.set([col.r, col.g, col.b], i * 3);
	}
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
