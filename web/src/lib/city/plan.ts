/**
 * The plan of the sunken city: what stands where, how it decayed, what you collide with,
 * and where coral took hold. A designed layout (gate → colonnaded avenue → temple on the
 * high ground, plaza and amphitheatre to the sides, house foundations in the districts),
 * with the seed deciding the decay: which columns stand, snapped or toppled, where blocks
 * fell, how high the walls survive, and whether the city is mirrored.
 *
 * Pure data, no geometry: the renderer turns `ruins` into meshes (pieces.ts); the diver,
 * the camera and the layout use the rest.
 */
import { mulberry32 } from '#lib/sim/prng.ts';
import { floorY } from '#lib/sim/terrain.ts';

export type RuinSpec =
	| { type: 'column'; radius: number; height: number; breakAt: number }
	| { type: 'drum'; radius: number; length: number }
	| { type: 'block'; w: number; h: number; d: number }
	| { type: 'steps'; width: number; depth: number; count: number; rise: number; tread: number }
	| { type: 'wall'; length: number; height: number; thickness: number; ruin: number }
	| { type: 'arch'; span: number; pierHeight: number; depth: number }
	| { type: 'beam'; length: number }
	| { type: 'amphitheatre'; innerRadius: number; rows: number; ruin: number }
	| { type: 'paving'; width: number; depth: number; missing: number }
	| { type: 'fountain'; radius: number }
	| { type: 'amphora'; height: number }
	| { type: 'pediment'; width: number; height: number; depth: number }
	| { type: 'ribs'; length: number; beam: number };

export interface Ruin {
	spec: RuinSpec;
	x: number;
	y: number;
	z: number;
	rotY: number;
	/** Extra tilt for fallen pieces. */
	rotX?: number;
	rotZ?: number;
	/** Seeds the piece's stone tones and chipping. */
	key: number;
}

export interface Sphere {
	x: number;
	y: number;
	z: number;
	radius: number;
}

/** A raised walkable surface (temple platform, amphitheatre seats): part of the ground. */
export type Platform =
	| { kind: 'rect'; x: number; z: number; halfW: number; halfD: number; rotY: number; top: number }
	| {
			kind: 'seats';
			x: number;
			z: number;
			rotY: number;
			inner: number;
			rows: number;
			base: number;
			spread: number;
	  };

/** A spot where coral grows on the ruins: on top of something, or at its foot. */
export interface Growth {
	x: number;
	y: number;
	z: number;
	/** Scale range of what may grow there. */
	size: [number, number];
}

/** A rubble heap an octopus can live beside. */
export interface Den {
	x: number;
	z: number;
	radius: number;
	tone: number;
}

/** A landmark the reef's regulars gather around. */
export interface Feature {
	x: number;
	z: number;
	radius: number;
}

export interface CityPlan {
	ruins: Ruin[];
	colliders: Sphere[];
	platforms: Platform[];
	growth: Growth[];
	dens: Den[];
	features: Feature[];
	/** Footprints to keep sand plants and scatter out of. */
	footprints: Feature[];
}

const CITY_XOR = 0x7e3a1e5;

export function cityPlan(seed: number): CityPlan {
	const rand = mulberry32((seed ^ CITY_XOR) >>> 0);
	const between = (a: number, b: number) => a + rand() * (b - a);
	const mirror = rand() < 0.5 ? -1 : 1;
	let key = Math.floor(rand() * 1e6);

	const plan: CityPlan = {
		ruins: [],
		colliders: [],
		platforms: [],
		growth: [],
		dens: [],
		features: [],
		footprints: []
	};
	const ground = (x: number, z: number) => floorY(seed, x, z);
	/** Plan coordinates → world (the seed may mirror the city). */
	const wx = (x: number) => x * mirror;
	const add = (spec: RuinSpec, x: number, y: number, z: number, rotY = 0, rotX = 0, rotZ = 0) =>
		plan.ruins.push({
			spec,
			x: wx(x),
			y,
			z,
			rotY: rotY * mirror,
			rotX,
			rotZ: rotZ * mirror,
			key: key++
		});
	const collide = (x: number, y: number, z: number, radius: number) =>
		plan.colliders.push({ x: wx(x), y, z, radius });
	/**
	 * Coral only ever grows on the ground (sand, or the temple floor): its base must touch
	 * something solid, so the height is taken from the spot itself, not from whatever
	 * structure it was placed next to. (The `_y` argument is kept for readability.)
	 */
	const grow = (x: number, _y: number, z: number, size: [number, number]) => {
		const gx = wx(x);
		const y = Math.max(ground(gx, z), platformHeight(plan, gx, z));
		plan.growth.push({ x: gx, y, z, size });
	};
	const footprint = (x: number, z: number, radius: number) =>
		plan.footprints.push({ x: wx(x), z, radius });

	/** A column in some state of decay, with its rubble and collision. */
	const ruinedColumn = (
		x: number,
		z: number,
		radius: number,
		height: number,
		standChance = 0.5
	) => {
		const base = ground(wx(x), z);
		const r = rand();
		if (r < standChance) {
			add({ type: 'column', radius, height, breakAt: 1 }, x, base, z);
			stackColliders(x, base, z, radius * 1.15, height + radius);
		} else if (r < standChance + (1 - standChance) * 0.6) {
			const breakAt = between(0.25, 0.75);
			add({ type: 'column', radius, height, breakAt }, x, base, z);
			stackColliders(x, base, z, radius * 1.15, height * breakAt);
			fallenDrums(x, z, radius, height * (1 - breakAt));
		} else {
			// Toppled: only the base remains; the shaft lies broken in drums beside it.
			add({ type: 'column', radius, height, breakAt: 0.08 }, x, base, z);
			fallenDrums(x, z, radius, height * 0.9);
		}
		grow(x + radius * 1.6, base, z + radius * 0.4, [0.5, 1]);
	};
	const stackColliders = (x: number, base: number, z: number, radius: number, height: number) => {
		for (let y = radius * 0.8; y < height; y += radius * 1.4) collide(x, base + y, z, radius);
	};
	const fallenDrums = (x: number, z: number, radius: number, length: number) => {
		const a = rand() * Math.PI * 2;
		let d = radius * 2.5;
		let left = length;
		while (left > radius) {
			const len = Math.min(left, between(radius * 2.2, radius * 3.5));
			const dx = x + Math.cos(a) * (d + len / 2);
			const dz = z + Math.sin(a) * (d + len / 2);
			const y = ground(wx(dx), dz);
			const turn = a + between(-0.4, 0.4);
			add({ type: 'drum', radius, length: len }, dx, y - radius * 0.15, dz, -turn);
			collide(dx, y + radius * 0.8, dz, radius * 1.1);
			if (rand() < 0.4)
				grow(
					dx + Math.cos(turn + Math.PI / 2) * radius * 1.8,
					y,
					dz - Math.sin(turn + Math.PI / 2) * radius * 1.8,
					[0.35, 0.6]
				);
			d += len + between(0.2, 0.8);
			left -= len;
		}
	};
	const fallenBlock = (x: number, z: number, scale = 1) => {
		const w = between(0.9, 1.6) * scale;
		const h = between(0.5, 0.8) * scale;
		const d = between(0.6, 1) * scale;
		const y = ground(wx(x), z);
		add(
			{ type: 'block', w, h, d },
			x,
			y - 0.1,
			z,
			rand() * Math.PI,
			between(-0.25, 0.25),
			between(-0.2, 0.2)
		);
		collide(x, y + h * 0.5, z, Math.max(w, d) * 0.55);
		if (rand() < 0.7) grow(x + Math.max(w, d) * 0.8, y, z + 0.3, [0.35, 0.7]);
	};

	// ---------------------------------------------------------------- the gate
	const gateZ = 2.5;
	{
		const span = 4.6;
		const pierH = 3.6;
		const base = Math.min(ground(wx(-3), gateZ), ground(wx(3), gateZ)) - 0.1;
		add({ type: 'arch', span, pierHeight: pierH, depth: 1.1 }, 0, base, gateZ);
		for (const side of [-1, 1])
			stackColliders(side * (span / 2 + 0.45), base, gateZ, 0.75, pierH + 1);
		for (let i = 0; i < 9; i++) {
			const a = Math.PI * (i / 8);
			collide(
				Math.cos(a) * (span / 2 + 0.45),
				base + pierH + Math.sin(a) * (span / 2 + 0.45),
				gateZ,
				0.6
			);
		}
		grow(span / 2 + 1.4, base, gateZ + 0.5, [0.6, 1]);
		grow(-span / 2 - 1.4, base, gateZ - 0.5, [0.6, 1]);
		plan.features.push({ x: 0, z: gateZ, radius: 3.5 });
		footprint(0, gateZ, 3.5);
	}

	// ---------------------------------------------------------------- the avenue
	{
		const z0 = 0;
		const z1 = -25;
		const mid = (z0 + z1) / 2;
		add({ type: 'paving', width: 5, depth: z0 - z1, missing: 0.45 }, 0, ground(0, mid) + 0.02, mid);
		footprint(0, mid, 3);
		footprint(0, -5, 3);
		footprint(0, -20, 3);
		for (let z = -2; z >= -22; z -= 5) {
			for (const side of [-1, 1]) ruinedColumn(side * 4.2, z, 0.42, 5.4, 0.45);
		}
		plan.features.push({ x: 0, z: -12, radius: 5 });
	}

	// ---------------------------------------------------------------- the temple
	{
		const cx = 0;
		const cz = -38;
		const halfW = 6.5;
		const halfD = 11;
		const count = 3;
		const rise = 0.36;
		const tread = 0.55;
		// Seat the platform on the slope: top at the highest ground under it, foundation below.
		let hi = -Infinity;
		let lo = Infinity;
		for (let x = -halfW; x <= halfW; x += halfW / 2) {
			for (let z = -halfD; z <= halfD; z += halfD / 2) {
				const g = ground(wx(cx + x), cz + z);
				hi = Math.max(hi, g);
				lo = Math.min(lo, g);
			}
		}
		const stepBase = hi + 0.2 - count * rise;
		const foundation = stepBase - lo + 0.4;
		add({ type: 'block', w: halfW * 2, h: foundation, d: halfD * 2 }, cx, lo - 0.4, cz);
		add(
			{ type: 'steps', width: halfW * 2, depth: halfD * 2, count, rise, tread },
			cx,
			stepBase,
			cz
		);
		const top = stepBase + count * rise;
		plan.platforms.push({
			kind: 'rect',
			x: wx(cx),
			z: cz,
			halfW: halfW - tread * (count - 1),
			halfD: halfD - tread * (count - 1),
			rotY: 0,
			top
		});
		plan.platforms.push({
			kind: 'rect',
			x: wx(cx),
			z: cz,
			halfW,
			halfD,
			rotY: 0,
			top: stepBase + rise
		});
		footprint(cx, cz, halfD + 1);
		plan.features.push({ x: wx(cx), z: cz, radius: halfD });

		// Peristyle: 5 columns across the ends, 8 along the sides.
		const radius = 0.55;
		const height = 6.4;
		const innerW = halfW - count * tread - 0.6;
		const innerD = halfD - count * tread - 0.6;
		const ring: [number, number][] = [];
		for (let i = 0; i < 5; i++) {
			const x = -innerW + (i / 4) * innerW * 2;
			ring.push([x, -innerD], [x, innerD]);
		}
		for (let i = 1; i < 7; i++) {
			const z = -innerD + (i / 7) * innerD * 2;
			ring.push([-innerW, z], [innerW, z]);
		}
		const standing = new Set<string>();
		for (const [x, z] of ring) {
			const r = rand();
			if (r < 0.5) {
				add({ type: 'column', radius, height, breakAt: 1 }, cx + x, top, cz + z);
				stackColliders(cx + x, top, cz + z, radius * 1.15, height + radius);
				standing.add(`${x},${z}`);
			} else if (r < 0.82) {
				const breakAt = between(0.2, 0.7);
				add({ type: 'column', radius, height, breakAt }, cx + x, top, cz + z);
				stackColliders(cx + x, top, cz + z, radius * 1.15, height * breakAt);
			}
			grow(cx + x + 0.9, top, cz + z + 0.3, [0.4, 0.8]);
		}
		// Architraves still spanning neighbouring intact columns on the long sides.
		for (const sx of [-innerW, innerW]) {
			for (let i = 0; i < 7; i++) {
				const za = -innerD + (i / 7) * innerD * 2;
				const zb = -innerD + ((i + 1) / 7) * innerD * 2;
				if (standing.has(`${sx},${za}`) && standing.has(`${sx},${zb}`) && rand() < 0.7) {
					const y = top + height + radius * 1.35;
					add({ type: 'beam', length: zb - za + 1.2 }, cx + sx, y, cz + (za + zb) / 2, Math.PI / 2);
				}
			}
		}
		// The cella: inner walls, the front one with a doorway, heavily ruined.
		const cw = innerW - 2.2;
		const cd = innerD - 2.6;
		const wh = 3.2;
		add(
			{ type: 'wall', length: cd * 2, height: wh, thickness: 0.7, ruin: between(0.4, 0.8) },
			cx - cw,
			top,
			cz,
			Math.PI / 2
		);
		add(
			{ type: 'wall', length: cd * 2, height: wh, thickness: 0.7, ruin: between(0.4, 0.8) },
			cx + cw,
			top,
			cz,
			Math.PI / 2
		);
		add(
			{ type: 'wall', length: cw * 2, height: wh, thickness: 0.7, ruin: between(0.5, 0.9) },
			cx,
			top,
			cz - cd
		);
		for (const side of [-1, 1]) {
			add(
				{ type: 'wall', length: cw - 1.1, height: wh, thickness: 0.7, ruin: 0.7 },
				cx + (side * (cw + 1.1)) / 2,
				top,
				cz + cd
			);
		}
		for (let z = -cd; z <= cd; z += 0.9)
			for (const sx of [-cw, cw]) collide(cx + sx, top + 0.7, cz + z, 0.65);
		for (let x = -cw; x <= cw; x += 0.9) collide(cx + x, top + 0.7, cz - cd, 0.65);
		for (let i = 0; i < 6; i++)
			grow(cx + between(-cw + 1, cw - 1), top, cz + between(-cd + 1, cd - 1), [0.5, 1]);
		// The fallen pediment and beams in front of the steps.
		add(
			{ type: 'pediment', width: halfW * 1.6, height: 2, depth: 0.8 },
			cx + between(-2, 2),
			ground(wx(cx), cz + halfD + 3) + 0.2,
			cz + halfD + 3.2,
			between(-0.3, 0.3),
			-1.35
		);
		collide(cx, ground(wx(cx), cz + halfD + 3) + 0.6, cz + halfD + 3.2, 1.6);
		for (let i = 0; i < 3; i++) {
			const x = cx + between(-halfW, halfW);
			const z = cz + halfD + between(1.5, 5);
			const y = ground(wx(x), z);
			add(
				{ type: 'beam', length: between(2.5, 3.5) },
				x,
				y - 0.05,
				z,
				rand() * Math.PI,
				0,
				between(-0.1, 0.1)
			);
			collide(x, y + 0.3, z, 0.9);
			grow(x + 1.3, y, z + 0.5, [0.4, 0.7]);
		}
	}

	// ---------------------------------------------------------------- the plaza
	{
		const px = 21;
		const pz = -7;
		const size = 14;
		add(
			{ type: 'paving', width: size, depth: size, missing: 0.48 },
			px,
			ground(wx(px), pz) + 0.02,
			pz
		);
		const fy = ground(wx(px), pz);
		add({ type: 'fountain', radius: 2.2 }, px, fy - 0.05, pz);
		for (let a = 0; a < 12; a++)
			collide(
				px + Math.cos((a / 12) * Math.PI * 2) * 2.1,
				fy + 0.4,
				pz + Math.sin((a / 12) * Math.PI * 2) * 2.1,
				0.45
			);
		collide(px, fy + 0.9, pz, 0.5);
		// Stoa remnants on two sides.
		for (let i = 0; i < 4; i++) {
			ruinedColumn(px - size / 2 + 1 + i * 4, pz - size / 2 - 0.5, 0.38, 4.6, 0.4);
			ruinedColumn(px + size / 2 + 0.5, pz - size / 2 + 1 + i * 4, 0.38, 4.6, 0.4);
		}
		for (let i = 0; i < 7; i++) {
			const x = px + between(-size / 2, size / 2);
			const z = pz + between(-size / 2, size / 2);
			if (Math.hypot(x - px, z - pz) < 3) continue;
			const y = ground(wx(x), z);
			const lying = rand() < 0.6;
			add(
				{ type: 'amphora', height: between(0.8, 1.1) },
				x,
				y + (lying ? 0.18 : -0.05),
				z,
				rand() * Math.PI * 2,
				0,
				lying ? Math.PI / 2 - 0.15 : 0
			);
		}
		footprint(px, pz, size / 2 + 1);
		plan.features.push({ x: wx(px), z: pz, radius: size / 2 });
	}

	// ---------------------------------------------------------------- the amphitheatre
	{
		const ax = -27;
		const az = -12;
		const inner = 5;
		const rows = 7;
		const base = ground(wx(ax), az) - 0.15;
		// The seating (built on the model's −z side) turns to sit on the far side from the
		// avenue, so the stage opens toward it; mirrored with the city.
		const rotY = mirror > 0 ? Math.PI / 2 : -Math.PI / 2;
		plan.ruins.push({
			spec: { type: 'amphitheatre', innerRadius: inner, rows, ruin: between(0.15, 0.35) },
			x: wx(ax),
			y: base,
			z: az,
			rotY,
			key: key++
		});
		plan.platforms.push({
			kind: 'seats',
			x: wx(ax),
			z: az,
			rotY,
			inner,
			rows,
			base,
			spread: Math.PI * 0.9
		});
		for (let i = 0; i < 8; i++) {
			const a = Math.PI + between(-1.2, 1.2);
			const r = i % 2 ? inner - 0.9 : inner + rows * 0.95 + 1.2;
			const x = ax + Math.cos(a) * r;
			const z = az + Math.sin(a) * r;
			grow(x, ground(wx(x), z), z, [0.4, 0.8]);
		}
		footprint(ax - 3, az, inner + rows);
		plan.features.push({ x: wx(ax), z: az, radius: inner + rows * 0.95 });
	}

	// ---------------------------------------------------------------- house foundations
	const district = (x0: number, z0: number, cols: number, rowsN: number) => {
		for (let i = 0; i < cols; i++) {
			for (let j = 0; j < rowsN; j++) {
				if (rand() < 0.2) continue;
				const w = between(5, 7.5);
				const d = between(4.5, 6.5);
				const hx = x0 + i * 9 + between(-0.8, 0.8);
				const hz = z0 + j * 8.5 + between(-0.8, 0.8);
				if (Math.hypot(wx(hx) - 0, hz - 14) < 10) continue; // keep the entry open
				const h = between(1.2, 2.8);
				const walls: [number, number, number, number][] = [
					[hx, hz - d / 2, w, 0],
					[hx, hz + d / 2, w, 0],
					[hx - w / 2, hz, d, Math.PI / 2],
					[hx + w / 2, hz, d, Math.PI / 2]
				];
				walls.forEach(([x, z, len, rot], k) => {
					// A doorway: one wall is split in two.
					const parts =
						k === j % 4
							? [
									[-len / 4 - 0.4, len / 2 - 1],
									[len / 4 + 0.4, len / 2 - 1]
								]
							: [[0, len]];
					for (const [off, l] of parts) {
						const cx = x + (rot ? 0 : off);
						const cz = z + (rot ? off : 0);
						add(
							{ type: 'wall', length: l, height: h, thickness: 0.55, ruin: between(0.3, 0.8) },
							cx,
							ground(wx(cx), cz) - 0.1,
							cz,
							rot
						);
						for (let t = -l / 2; t <= l / 2; t += 0.85) {
							const sx = cx + (rot ? 0 : t);
							const sz = cz + (rot ? t : 0);
							collide(sx, ground(wx(sx), sz) + 0.5, sz, 0.55);
						}
						if (rand() < 0.6)
							grow(
								cx + (rot ? 0.9 : l * 0.3),
								ground(wx(cx), cz),
								cz + (rot ? l * 0.3 : 0.9),
								[0.5, 1]
							);
					}
				});
				if (rand() < 0.5) fallenBlock(hx + between(-1.5, 1.5), hz + between(-1.5, 1.5), 0.8);
				footprint(hx, hz, Math.max(w, d) / 2 + 0.5);
				plan.features.push({ x: wx(hx), z: hz, radius: Math.max(w, d) / 2 });
			}
		}
	};
	district(14, 12, 3, 3);
	district(-44, 8, 3, 3);

	// ---------------------------------------------------------------- rubble heaps (octopus dens)
	const heapSpots: [number, number][] = [
		[-9, -30],
		[9, -27],
		[-11, -45],
		[11, -48],
		[8, 6],
		[-8, -6],
		[31, -18],
		[12, -17],
		[-16, -26],
		[-36, -26],
		[36, 2],
		[-18, 4],
		[25, 24],
		[-30, 30]
	];
	heapSpots.forEach(([hx, hz], i) => {
		const x = hx + between(-2, 2);
		const z = hz + between(-2, 2);
		const n = 4 + Math.floor(rand() * 4);
		for (let k = 0; k < n; k++) {
			const a = rand() * Math.PI * 2;
			const d = rand() * 1.4;
			if (rand() < 0.3) {
				const y = ground(wx(x), z);
				add(
					{ type: 'drum', radius: 0.45, length: between(0.9, 1.4) },
					x + Math.cos(a) * d,
					y - 0.05,
					z + Math.sin(a) * d,
					rand() * Math.PI
				);
			} else fallenBlock(x + Math.cos(a) * d, z + Math.sin(a) * d, between(0.8, 1.2));
		}
		collide(x, ground(wx(x), z) + 0.6, z, 1.6);
		for (const a of [0.4, 2.3, 4.4]) {
			const gx = x + Math.cos(a) * 2.3;
			const gz = z + Math.sin(a) * 2.3;
			grow(gx, ground(wx(gx), gz), gz, [0.5, 0.9]);
		}
		plan.dens.push({ x: wx(x), z, radius: 1.8, tone: i % 4 });
		footprint(x, z, 2.2);
	});

	// ---------------------------------------------------------------- the ancient wreck
	// A merchant ship that went down off the city with its cargo of wine and oil: the
	// classic Mediterranean wreck site, a mound of amphorae around a ship's bones.
	{
		const sites: [number, number][] = [
			[-40, -38],
			[40, -34],
			[-40, 24],
			[38, 34]
		];
		const start = Math.floor(rand() * sites.length);
		for (let s = 0; s < sites.length; s++) {
			const [sx, sz] = sites[(start + s) % sites.length];
			if (plan.footprints.some((f) => Math.hypot(wx(sx) - f.x, sz - f.z) < f.radius + 7)) continue;
			const length = 11;
			const beam = 2.2;
			const rotY = rand() * Math.PI;
			const y = ground(wx(sx), sz) - 0.25;
			add({ type: 'ribs', length, beam }, sx, y, sz, rotY, 0, between(-0.12, 0.12));
			for (let t = -length / 2; t <= length / 2; t += 1.6) {
				collide(sx + Math.sin(rotY) * t, y + 0.6, sz + Math.cos(rotY) * t, 1);
			}
			for (let k = 0; k < 28; k++) {
				const a = rand() * Math.PI * 2;
				const r = Math.sqrt(rand()) * 4.5;
				const ax = sx + Math.cos(a) * r * 0.6 + Math.sin(rotY) * between(-length / 3, length / 3);
				const az = sz + Math.sin(a) * r * 0.6 + Math.cos(rotY) * between(-length / 3, length / 3);
				const ay = ground(wx(ax), az);
				const standing = rand() < 0.2;
				add(
					{ type: 'amphora', height: between(0.75, 1.05) },
					ax,
					ay + (standing ? -0.15 : 0.12 + rand() * 0.25),
					az,
					rand() * Math.PI * 2,
					between(-0.2, 0.2),
					standing ? 0 : Math.PI / 2 - between(0, 0.3)
				);
				if (rand() < 0.25) grow(ax + 0.7, ay, az + 0.3, [0.3, 0.55]);
			}
			footprint(sx, sz, length / 2 + 2);
			plan.features.push({ x: wx(sx), z: sz, radius: length / 2 });
			break;
		}
	}

	// ---------------------------------------------------------------- scattered fragments
	for (let i = 0; i < 26; i++) {
		const x = between(-50, 50);
		const z = between(-50, 40);
		if (Math.hypot(wx(x), z - 14) < 9) continue;
		if (plan.footprints.some((f) => Math.hypot(wx(x) - f.x, z - f.z) < f.radius + 1)) continue;
		const pick = rand();
		if (pick < 0.45) fallenBlock(x, z, between(0.7, 1.1));
		else if (pick < 0.75) {
			const y = ground(wx(x), z);
			add(
				{ type: 'drum', radius: between(0.35, 0.5), length: between(0.8, 1.6) },
				x,
				y - 0.05,
				z,
				rand() * Math.PI
			);
			collide(x, y + 0.4, z, 0.6);
		} else {
			const y = ground(wx(x), z);
			add(
				{ type: 'amphora', height: between(0.7, 1) },
				x,
				y + 0.15,
				z,
				rand() * Math.PI * 2,
				0,
				Math.PI / 2 - 0.2
			);
		}
		footprint(x, z, 1);
	}

	return plan;
}

/**
 * Height of the city's walkable surfaces at (x, z), or -Infinity where there are none:
 * the temple platform and the amphitheatre seats. The diver stands on these like sand.
 */
export function platformHeight(plan: CityPlan, x: number, z: number): number {
	let h = -Infinity;
	for (const p of plan.platforms) {
		if (p.kind === 'rect') {
			if (Math.abs(x - p.x) <= p.halfW && Math.abs(z - p.z) <= p.halfD) h = Math.max(h, p.top);
		} else {
			const dx = x - p.x;
			const dz = z - p.z;
			// The seats sit around the model's −z direction, turned by rotY.
			const seats = Math.atan2(-Math.cos(p.rotY), -Math.sin(p.rotY));
			let a = Math.atan2(dz, dx) - seats;
			a = Math.atan2(Math.sin(a), Math.cos(a));
			const r = Math.hypot(dx, dz);
			if (Math.abs(a) <= p.spread / 2 && r >= p.inner && r < p.inner + p.rows * 0.95) {
				const row = Math.floor((r - p.inner) / 0.95);
				h = Math.max(h, p.base + (row + 1) * 0.42);
			}
		}
	}
	return h;
}
