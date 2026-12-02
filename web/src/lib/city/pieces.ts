/**
 * Architectural pieces of the sunken city, modelled in code: fluted columns with Doric
 * bases and capitals, dressed-stone blocks with bevelled edges, stepped platforms,
 * masonry walls, arches, amphitheatre seating and amphorae.
 *
 * Every builder returns a non-indexed geometry in model space (y up, base at y = 0) with
 * smooth normals and a vertex colour that carries the stone's tone plus baked darkening
 * in grooves and toward the ground. One shared stone material shades it all.
 */
import {
	BufferAttribute,
	BufferGeometry,
	Color,
	CatmullRomCurve3,
	CylinderGeometry,
	Euler,
	ExtrudeGeometry,
	LatheGeometry,
	Matrix4,
	Quaternion,
	Shape,
	TubeGeometry,
	Vector2,
	Vector3
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { noise3 } from '#lib/reef/noise.ts';

/** Limestone and marble tones (sRGB); every block picks one and varies it slightly. */
export const STONE = ['#bfb39c', '#cac2b1', '#ad9f86', '#b8a98c'];
const TERRACOTTA = '#b06a45';

export type Part = BufferGeometry;

/** Final form of every part: non-indexed, with position, normal and colour. */
function finish(
	g: BufferGeometry,
	color: Color,
	shade: (p: Vector3, n: Vector3) => number = () => 1
): Part {
	const geo = g.index ? g.toNonIndexed() : g;
	if (!geo.getAttribute('normal')) geo.computeVertexNormals();
	const pos = geo.getAttribute('position');
	const nrm = geo.getAttribute('normal');
	const col = new Float32Array(pos.count * 3);
	const p = new Vector3();
	const n = new Vector3();
	for (let i = 0; i < pos.count; i++) {
		p.fromBufferAttribute(pos, i);
		n.fromBufferAttribute(nrm, i);
		const s = shade(p, n);
		col[i * 3] = color.r * s;
		col[i * 3 + 1] = color.g * s;
		col[i * 3 + 2] = color.b * s;
	}
	const out = new BufferGeometry();
	out.setAttribute('position', pos);
	out.setAttribute('normal', nrm);
	out.setAttribute('color', new BufferAttribute(col, 3));
	return out;
}

/** Merges parts (already transformed) into one part. */
export function combine(parts: Part[]): Part {
	return mergeGeometries(parts, false) ?? new BufferGeometry();
}

/** Transforms a part in place: rotation (Euler XYZ, radians) then translation. */
export function place(
	part: Part,
	x: number,
	y: number,
	z: number,
	rx = 0,
	ry = 0,
	rz = 0,
	s = 1
): Part {
	const m = new Matrix4().compose(
		new Vector3(x, y, z),
		new Quaternion().setFromEuler(new Euler(rx, ry, rz)),
		new Vector3(s, s, s)
	);
	part.applyMatrix4(m);
	return part;
}

/** Picks a stone tone, varied by a deterministic hash of `key`. */
export function stoneColor(key: number): Color {
	const base = new Color(STONE[Math.abs(key) % STONE.length]);
	const v = noise3(key * 0.37, 1.3, 2.1);
	return base.multiplyScalar(0.9 + v * 0.16);
}

/** Darkens toward the ground (baked contact shadow) over `fade` metres. */
const groundShade =
	(fade: number, floor = 0.6) =>
	(p: Vector3) =>
		floor + (1 - floor) * Math.min(1, Math.max(0, p.y / fade));

// ------------------------------------------------------------------ blocks and steps

/** A dressed stone block with bevelled edges and slightly chipped faces. */
export function block(w: number, h: number, d: number, key: number, chip = 0.025): Part {
	const g = new RoundedBoxGeometry(w, h, d, 1, Math.min(0.06, Math.min(w, h, d) * 0.15));
	const pos = g.getAttribute('position');
	const v = new Vector3();
	for (let i = 0; i < pos.count; i++) {
		v.fromBufferAttribute(pos, i);
		const k = noise3(v.x * 3 + key, v.y * 3, v.z * 3) - 0.5;
		pos.setXYZ(i, v.x + k * chip, v.y + k * chip, v.z + k * chip);
	}
	g.translate(0, h / 2, 0);
	g.computeVertexNormals();
	return finish(g, stoneColor(key), groundShade(0.5, 0.75));
}

/** A stepped platform (stylobate): `count` steps, each `rise` high and `tread` deep. */
export function steps(
	width: number,
	depth: number,
	count: number,
	rise: number,
	tread: number,
	key: number
): Part {
	const parts: Part[] = [];
	for (let i = 0; i < count; i++) {
		const w = width - i * tread * 2;
		const d = depth - i * tread * 2;
		parts.push(place(block(w, rise, d, key + i, 0.015), 0, i * rise, 0));
	}
	return combine(parts);
}

// ------------------------------------------------------------------ columns

/** Fluted, tapering (entasis) column shaft; `breakAt` < 1 snaps it off jaggedly there. */
export function shaft(radius: number, height: number, key: number, breakAt = 1): Part {
	const flutes = 16;
	const radial = flutes * 3;
	const rings = Math.max(3, Math.ceil(height / 0.6));
	const top = height * breakAt;
	const broken = breakAt < 1;
	const verts: number[] = [];
	const grid: Vector3[][] = [];
	for (let j = 0; j <= rings; j++) {
		const row: Vector3[] = [];
		for (let i = 0; i <= radial; i++) {
			const a = (i / radial) * Math.PI * 2;
			// Jagged break: the top ring follows noise around the circumference.
			const tipY = broken
				? top - noise3(Math.cos(a) * 2, Math.sin(a) * 2, key) * radius * 1.4
				: top;
			const y = (j / rings) * tipY;
			const taper = 1 - 0.14 * (y / height);
			const groove = 0.5 - 0.5 * Math.cos(a * flutes);
			const r = radius * taper * (1 - 0.07 * (1 - groove));
			row.push(new Vector3(Math.cos(a) * r, y, Math.sin(a) * r));
		}
		grid.push(row);
	}
	const push = (...ps: Vector3[]) => ps.forEach((p) => verts.push(p.x, p.y, p.z));
	for (let j = 0; j < rings; j++) {
		for (let i = 0; i < radial; i++) {
			const a = grid[j][i];
			const b = grid[j][i + 1];
			const c = grid[j + 1][i + 1];
			const d = grid[j + 1][i];
			push(a, c, b, a, d, c);
		}
	}
	// Cap the top: flat when whole, a rough fracture surface when broken.
	const centre = new Vector3(0, broken ? top - radius * 0.5 : top, 0);
	const topRow = grid[rings];
	for (let i = 0; i < radial; i++) push(topRow[i], centre, topRow[i + 1]);
	// And the bottom: a fallen drum lying in the sand shows this end.
	const bottom = new Vector3(0, 0, 0);
	const bottomRow = grid[0];
	for (let i = 0; i < radial; i++) push(bottomRow[i + 1], bottom, bottomRow[i]);
	const g = new BufferGeometry();
	g.setAttribute('position', new BufferAttribute(new Float32Array(verts), 3));
	g.computeVertexNormals();
	const color = stoneColor(key);
	return finish(g, color, (p) => {
		// Grooves hold shadow and silt; the fracture face is fresher, paler stone.
		const a = Math.atan2(p.z, p.x);
		const groove = 0.5 - 0.5 * Math.cos(a * flutes);
		const ground = Math.min(1, Math.max(0, p.y / 0.8));
		return (0.78 + 0.22 * groove) * (0.65 + 0.35 * ground);
	});
}

/** Attic base: a square plinth with two torus mouldings. */
export function columnBase(radius: number, key: number): Part {
	const plinth = block(radius * 2.7, radius * 0.32, radius * 2.7, key, 0.01);
	const profile = [
		[1.22, 0],
		[1.24, 0.08],
		[1.18, 0.16],
		[1.06, 0.2],
		[1.1, 0.26],
		[1.04, 0.32],
		[1.0, 0.34]
	].map(([r, y]) => new Vector2(r * radius, y * radius));
	const torus = finish(new LatheGeometry(profile, 40), stoneColor(key), groundShade(radius, 0.75));
	return combine([plinth, place(torus, 0, radius * 0.32, 0)]);
}

/** Doric capital: the curved echinus under a square abacus slab. */
export function capital(radius: number, key: number): Part {
	const profile = [
		[0.86, 0],
		[0.9, 0.06],
		[1.02, 0.16],
		[1.22, 0.3],
		[1.3, 0.34]
	].map(([r, y]) => new Vector2(r * radius, y * radius));
	const echinus = finish(new LatheGeometry(profile, 40), stoneColor(key));
	const abacus = block(radius * 2.8, radius * 0.34, radius * 2.8, key + 1, 0.01);
	return combine([echinus, place(abacus, 0, radius * 0.34, 0)]);
}

/** A whole column: base, shaft and (if unbroken) capital. Returns its total height. */
export function column(
	radius: number,
	height: number,
	key: number,
	breakAt = 1
): { part: Part; top: number } {
	const base = columnBase(radius, key);
	const baseH = radius * 0.66;
	const sh = place(shaft(radius, height, key + 3, breakAt), 0, baseH, 0);
	const parts = [base, sh];
	let top = baseH + height * breakAt;
	if (breakAt >= 1) {
		parts.push(place(capital(radius * 0.92, key + 5), 0, baseH + height, 0));
		top += radius * 0.7;
	}
	return { part: combine(parts), top };
}

/** A fallen column drum lying on its side (axis along x). */
export function drum(radius: number, length: number, key: number): Part {
	const g = shaft(radius, length, key);
	g.translate(0, -length / 2, 0);
	g.rotateZ(Math.PI / 2);
	g.translate(0, radius * 0.9, 0);
	return g;
}

// ------------------------------------------------------------------ walls and arches

/**
 * A masonry wall along x, centred: courses of offset blocks, its top worn into a ruined
 * profile. `height` is the intact height; `ruin` 0..1 how much has fallen.
 */
export function wall(
	length: number,
	height: number,
	thickness: number,
	key: number,
	ruin = 0.5
): Part {
	const course = 0.5;
	const parts: Part[] = [];
	const courses = Math.max(1, Math.round(height / course));
	for (let c = 0; c < courses; c++) {
		let x = -length / 2 - (c % 2 ? 0.55 : 0);
		let b = 0;
		while (x < length / 2) {
			const len = Math.min(1 + noise3(c * 1.3, b * 2.1, key) * 0.6, length / 2 - x);
			const mid = x + len / 2;
			// Ruined profile: higher courses survive only where the wall's noise is high.
			const survive =
				1 - ruin * (c / courses) * 1.6 + (noise3(mid * 0.35, key * 0.1, 3) - 0.5) * 1.2;
			if (len > 0.25 && survive > 0.35) {
				parts.push(
					place(
						block(len - 0.03, course - 0.02, thickness, key + c * 31 + b, 0.03),
						mid,
						c * course,
						0
					)
				);
			}
			x += len;
			b++;
		}
	}
	return combine(parts);
}

/** A free-standing arch (gateway) across x: two piers and a ring of voussoirs. */
export function arch(span: number, pierHeight: number, depth: number, key: number): Part {
	const pier = 0.9;
	const parts: Part[] = [];
	for (const side of [-1, 1]) {
		for (let c = 0; c * 0.6 < pierHeight; c++) {
			parts.push(
				place(
					block(pier, 0.58, depth, key + c * 7 + side, 0.03),
					side * (span / 2 + pier / 2),
					c * 0.6,
					0
				)
			);
		}
	}
	const r = span / 2 + pier / 2;
	const n = 11;
	for (let i = 0; i < n; i++) {
		const a = Math.PI * (1 - (i + 0.5) / n);
		const stone = block(
			pier * (i === (n - 1) / 2 ? 1.15 : 1),
			0.62,
			depth * 1.02,
			key + 100 + i,
			0.02
		);
		stone.translate(0, -0.31, 0);
		stone.rotateZ(a - Math.PI / 2);
		stone.translate(Math.cos(a) * r, pierHeight + Math.sin(a) * r, 0);
		parts.push(stone);
	}
	return combine(parts);
}

/** A beam (architrave) of length along x, resting on columns. */
export function beam(length: number, key: number): Part {
	return block(length, 0.55, 0.85, key, 0.03);
}

// ------------------------------------------------------------------ larger works

/**
 * Amphitheatre seating facing +z: `rows` stepped ring sectors, broken into segments of
 * which some have collapsed (`ruin`).
 */
export function amphitheatre(innerRadius: number, rows: number, key: number, ruin = 0.25): Part {
	const parts: Part[] = [];
	const segments = 9;
	const spread = Math.PI * 0.9;
	for (let r = 0; r < rows; r++) {
		const r0 = innerRadius + r * 0.95;
		for (let s = 0; s < segments; s++) {
			if (noise3(r * 0.7, s * 0.9, key) < ruin * 0.9 && r > 0) continue;
			const a0 = -spread / 2 + (s / segments) * spread + 0.01;
			const a1 = -spread / 2 + ((s + 1) / segments) * spread - 0.01;
			const shape = new Shape();
			shape.absarc(0, 0, r0 + 0.95, a0, a1, false);
			shape.absarc(0, 0, r0, a1, a0, true);
			const g = new ExtrudeGeometry(shape, {
				depth: (r + 1) * 0.42,
				bevelEnabled: true,
				bevelThickness: 0.04,
				bevelSize: 0.04,
				bevelSegments: 1,
				curveSegments: 6
			});
			// Extruded along +z: stand it up so the seat height is y, and face the stage (+z).
			g.rotateX(-Math.PI / 2);
			g.rotateY(Math.PI / 2);
			parts.push(finish(g, stoneColor(key + r * 13 + s), groundShade(1.2, 0.7)));
		}
	}
	return combine(parts);
}

/** A paved square: slabs on a grid, some sunk, tilted or buried in sand. */
export function paving(width: number, depth: number, key: number, missing = 0.25): Part {
	const parts: Part[] = [];
	const tile = 1.25;
	for (let x = -width / 2 + tile / 2; x < width / 2; x += tile) {
		for (let z = -depth / 2 + tile / 2; z < depth / 2; z += tile) {
			const n = noise3(x * 0.4, z * 0.4, key);
			if (n < missing) continue;
			const slab = block(tile - 0.06, 0.18, tile - 0.06, key + Math.round(x * 7 + z * 13), 0.02);
			const tilt = (noise3(x, z, key + 5) - 0.5) * 0.12;
			slab.rotateX(tilt);
			slab.rotateZ(-tilt * 0.7);
			// Sand has drifted over the square: many slabs sink until only an edge shows.
			const buried = Math.max(0, noise3(x * 0.18, z * 0.18, key + 11) - 0.32) * 0.75;
			slab.translate(x, -0.08 + (n - 0.5) * 0.06 - buried, z);
			parts.push(slab);
		}
	}
	return combine(parts);
}

/** A round fountain basin with a central pedestal. */
export function fountain(radius: number, key: number): Part {
	const rim = [
		[radius - 0.35, 0],
		[radius, 0],
		[radius + 0.08, 0.55],
		[radius - 0.02, 0.62],
		[radius - 0.3, 0.6],
		[radius - 0.35, 0.2],
		[0.01, 0.2]
	].map(([r, y]) => new Vector2(r, y));
	const basin = finish(new LatheGeometry(rim, 48), stoneColor(key), groundShade(0.5, 0.65));
	const pedestal = column(0.32, 1.3, key + 9, 0.85).part;
	return combine([basin, place(pedestal, 0, 0.2, 0)]);
}

/** A terracotta amphora (two-handled storage jar), upright. */
export function amphora(height: number, key: number): Part {
	const s = height;
	const profile = [
		[0.0, 0],
		[0.05, 0.02],
		[0.14, 0.12],
		[0.2, 0.32],
		[0.21, 0.5],
		[0.17, 0.64],
		[0.08, 0.74],
		[0.06, 0.86],
		[0.08, 0.92],
		[0.07, 0.95]
	].map(([r, y]) => new Vector2(r * s, y * s));
	const body = new LatheGeometry(profile, 24);
	const handles = [-1, 1].map((side) => {
		const h = new CylinderGeometry(0.018 * s, 0.018 * s, 0.22 * s, 6);
		h.rotateZ(side * 0.5);
		h.translate(side * 0.12 * s, 0.8 * s, 0);
		return h.toNonIndexed();
	});
	const merged = mergeGeometries([body.toNonIndexed(), ...handles], false);
	merged.computeVertexNormals();
	const color = new Color(TERRACOTTA).multiplyScalar(0.85 + noise3(key, 1, 2) * 0.25);
	return finish(merged, color, groundShade(0.3 * s, 0.7));
}

/** A fallen triangular pediment, lying on its back (for the temple front). */
export function pediment(width: number, height: number, depth: number, key: number): Part {
	const shape = new Shape();
	shape.moveTo(-width / 2, 0);
	shape.lineTo(width / 2, 0);
	shape.lineTo(0, height);
	shape.closePath();
	const g = new ExtrudeGeometry(shape, {
		depth,
		bevelEnabled: true,
		bevelSize: 0.05,
		bevelThickness: 0.05,
		bevelSegments: 1
	});
	g.translate(0, 0, -depth / 2);
	return finish(g, stoneColor(key), groundShade(0.6, 0.7));
}

// ------------------------------------------------------------------ the ancient wreck

const WOOD = '#4d3b29';

/**
 * The bones of an ancient merchant ship along z: a keel and curved ribs rising out of
 * the sand, some snapped short, a few planks still clinging. Its cargo of amphorae is
 * placed around it by the plan.
 */
export function shipRibs(length: number, beam: number, key: number): Part {
	const parts: Part[] = [];
	const wood = new Color(WOOD);
	const keel = block(0.35, 0.4, length, key, 0.04);
	parts.push(finish(keel, wood.clone().multiplyScalar(0.9), groundShade(0.4, 0.6)));
	const ribs = 13;
	for (let i = 0; i < ribs; i++) {
		const t = i / (ribs - 1);
		const z = -length / 2 + 0.6 + t * (length - 1.2);
		// Fuller amidships, narrowing at both ends.
		const half = beam * (0.35 + 0.65 * Math.sin(t * Math.PI));
		for (const side of [-1, 1]) {
			// Each rib: a curve from the keel out and up, often broken off part way.
			const keep = 0.35 + 0.65 * noise3(i * 1.7, side * 3.1, key);
			const pts: Vector3[] = [];
			for (let s = 0; s <= 8; s++) {
				const u = (s / 8) * keep;
				const a = u * Math.PI * 0.5;
				pts.push(new Vector3(side * Math.sin(a) * half, (1 - Math.cos(a)) * half * 0.9 + 0.15, z));
			}
			const curve = new CatmullRomCurve3(pts);
			const tube = new TubeGeometry(curve, 10, 0.09, 5, false);
			parts.push(
				finish(
					tube,
					wood.clone().multiplyScalar(0.8 + noise3(i, side, key + 3) * 0.3),
					groundShade(0.6, 0.55)
				)
			);
		}
	}
	// A few surviving planks along one side.
	for (let p = 0; p < 4; p++) {
		const len = length * (0.25 + noise3(p, 2, key) * 0.3);
		const plank = block(0.08, 0.22, len, key + 50 + p, 0.02);
		const g = finish(plank, wood.clone().multiplyScalar(0.75), groundShade(0.5, 0.6));
		g.rotateZ(-0.6 - p * 0.18);
		g.translate(
			beam * (0.45 + p * 0.12),
			0.25 + p * 0.28,
			(noise3(p, 5, key) - 0.5) * length * 0.3
		);
		parts.push(g);
	}
	return combine(parts);
}
