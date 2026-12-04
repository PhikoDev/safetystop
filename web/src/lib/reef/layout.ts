/**
 * Reef dressing around the sunken city: corals growing on the ruins, a few natural reef
 * outcrops at the edges, plants on the sand, and homes for the reef's regular animals.
 * A pure function of the seed, so a shared reef looks the same for everyone. Scenery
 * only: not part of the server contract, and it never touches the spawn-table PRNG stream.
 */
import { Color, Vector3 } from 'three';
import { mulberry32 } from '#lib/sim/prng.ts';
import { floorY, generateRocks } from '#lib/sim/terrain.ts';
import { cityPlan, platformHeight, type CityPlan, type Sphere } from '#lib/city/plan.ts';
import { STONE } from '#lib/city/pieces.ts';
import type { ResidentKind, ResidentSpot } from '#lib/creatures/resident.ts';
import { ROCK_TONES, rockColliders, surface, type RockShape } from './rocks.ts';

export type { Sphere } from '#lib/city/plan.ts';

export type PropKind =
	| 'barrel-sponge'
	| 'brain-coral-head'
	| 'lettuce-coral'
	| 'table-coral'
	| 'staghorn-coral'
	| 'pillar-coral'
	| 'tube-sponge'
	| 'soft-coral-tree'
	| 'sea-fan'
	| 'sea-whip'
	| 'seagrass-tuft'
	| 'broad-algae-frond'
	| 'rubble-scatter-decal'
	| 'wreck-fishing-boat'
	| 'anchor'
	| 'cargo-crate';

interface PropSpec {
	/** 0 = rigid; up to 1 = sways freely with the surge (applied in the vertex shader). */
	sway: number;
	/** Takes a colour from the palette (sponges, fans and soft corals come in many colours). */
	colourful?: boolean;
}

export const PROPS: Record<PropKind, PropSpec> = {
	'barrel-sponge': { sway: 0, colourful: true },
	'brain-coral-head': { sway: 0 },
	'lettuce-coral': { sway: 0 },
	'table-coral': { sway: 0 },
	'staghorn-coral': { sway: 0 },
	'pillar-coral': { sway: 0 },
	'tube-sponge': { sway: 0, colourful: true },
	'soft-coral-tree': { sway: 0.15, colourful: true },
	'sea-fan': { sway: 0.25, colourful: true },
	'sea-whip': { sway: 0.5, colourful: true },
	'seagrass-tuft': { sway: 1 },
	'broad-algae-frond': { sway: 0.8 },
	'rubble-scatter-decal': { sway: 0 },
	'wreck-fishing-boat': { sway: 0 },
	anchor: { sway: 0 },
	'cargo-crate': { sway: 0 }
};

/**
 * The reef's palette as hues (0..1): coral pink, amber, violet, teal and rust. Colourful
 * pieces snap to one of these, so the reef reads as designed rather than random.
 */
const PALETTE_HUES = [0.975, 0.09, 0.77, 0.47, 0.03, 0.975, 0.09];

export interface PropPlacement {
	kind: PropKind;
	x: number;
	y: number;
	z: number;
	rotY: number;
	scale: number;
	/** Colour treatment: [palette hue or −1 to keep the model's, saturation ×, lightness +]. */
	hsl: [number, number, number];
	/** Heel (roll about the model's length) for things that settled at an angle, like wrecks. */
	tilt?: number;
}

/** The dive boat, moored on the surface, and its anchor on the seabed below. */
export interface Mooring {
	x: number;
	z: number;
	/** Bow direction (radians, like rotY). */
	heading: number;
	anchor: { x: number; y: number; z: number };
}

/** One clump of Neptune grass (Posidonia oceanica): position, turn and size. */
export interface GrassClump {
	x: number;
	y: number;
	z: number;
	rotY: number;
	scale: number;
}

/** One giant-kelp plant: holdfast position, turn, and scale (1 ≈ 10 m tall). */
export type KelpPlant = GrassClump;

export interface ReefLayout {
	city: CityPlan;
	mooring: Mooring;
	/** Neptune-grass meadows, as individual clumps (rendered instanced, swaying). */
	grass: GrassClump[];
	/**
	 * Kelp stands, rising from the sand toward the surface. Soft, so not solid: the diver
	 * swims through and photos see past them.
	 */
	kelp: KelpPlant[];
	/** Natural reef outcrops at the edges of the city. */
	rocks: RockShape[];
	props: PropPlacement[];
	/**
	 * Candidate homes for each kind of reef regular, in order. The spawn table decides
	 * how many there are; `{kind}-{i}` lives at `residents[kind][i]`.
	 */
	residents: Record<ResidentKind, ResidentSpot[]>;
	/** Everything solid: the diver bumps into it and photos can't see through it. */
	colliders: Sphere[];
}

const REEF_XOR = 0x5eef5eef;
/** Kelp draws from its own stream, so adding it moved nothing else on the reef. */
const KELP_XOR = 0x6e1b0a57;
/** Kelp plants are ~10 m tall at scale 1; their tops stay this far below the surface. */
export const KELP_HEIGHT = 10;
const KELP_TOP_CLEARANCE = 3.5;
/** Keep the entry point open so the first view is the city gate, not a sponge. */
const START = { x: 0, z: 14, clear: 7 };
const AREA = 56;

/** Small pieces for small rocks and flanks. */
const SMALL_COVER: PropKind[] = [
	'brain-coral-head',
	'lettuce-coral',
	'tube-sponge',
	'soft-coral-tree',
	'broad-algae-frond'
];

/** What grows on ruins and mounds: weighted by repetition. */
const COVER: PropKind[] = [
	'brain-coral-head',
	'brain-coral-head',
	'lettuce-coral',
	'table-coral',
	'staghorn-coral',
	'staghorn-coral',
	'tube-sponge',
	'soft-coral-tree',
	'soft-coral-tree',
	'sea-fan',
	'sea-fan',
	'sea-whip',
	'barrel-sponge',
	'broad-algae-frond'
];

/** The stone a hiding octopus blends into, per den. */
export function rockCamouflage(tone: number): string {
	return `#${new Color(STONE[tone % STONE.length]).multiplyScalar(0.72).getHexString()}`;
}

/** Ground height including the city's platforms (temple, amphitheatre seats). */
export function groundAt(seed: number, x: number, z: number): number {
	return Math.max(floorY(seed, x, z), platformHeight(reefLayout(seed).city, x, z));
}

const cache = new Map<number, ReefLayout>();

/** Memoized: the scene, the diver's collisions and the camera all ask for the same reef. */
export function reefLayout(seed: number): ReefLayout {
	let layout = cache.get(seed);
	if (!layout) {
		layout = generateReef(seed);
		cache.set(seed, layout);
	}
	return layout;
}

export function generateReef(seed: number): ReefLayout {
	const rand = mulberry32((seed ^ REEF_XOR) >>> 0);
	const city = cityPlan(seed);
	const rocks: RockShape[] = [];
	const props: PropPlacement[] = [];
	const colliders: Sphere[] = [...city.colliders];
	const between = (a: number, b: number) => a + rand() * (b - a);
	const pick = <T>(list: readonly T[]) => list[Math.floor(rand() * list.length)];

	const taken = [...city.footprints.map((f) => ({ x: f.x, z: f.z, r: f.radius }))];
	/** Clear of every solid thing: footprints, and the actual collision shapes. */
	const clear = (x: number, z: number, radius: number) =>
		taken.every((t) => Math.hypot(x - t.x, z - t.z) > t.r + radius + 0.3) &&
		colliders.every((c) => Math.hypot(x - c.x, z - c.z) > c.radius + radius + 0.25);
	const free = (x: number, z: number, radius: number) =>
		Math.hypot(x - START.x, z - START.z) > START.clear + radius &&
		Math.abs(x) < AREA &&
		Math.abs(z) < AREA &&
		clear(x, z, radius);

	const colour = (kind: PropKind): [number, number, number] => [
		PROPS[kind].colourful ? pick(PALETTE_HUES) : -1,
		between(0.62, 0.82),
		between(-0.06, 0.04)
	];
	const place = (kind: PropKind, x: number, y: number, z: number, scale: number) =>
		props.push({ kind, x, y, z, rotY: rand() * Math.PI * 2, scale, hsl: colour(kind) });
	/** On the sand, base slightly sunk so it never floats. */
	const plant = (kind: PropKind, x: number, z: number, scale: number) =>
		place(kind, x, floorY(seed, x, z) - 0.05 * scale, z, scale);

	// 1. Coral on the ruins: one or two pieces per growth spot.
	for (const g of city.growth) {
		const n = rand() < 0.55 ? 2 : 1;
		for (let k = 0; k < n; k++) {
			const scale = between(g.size[0], g.size[1]);
			const dx = k ? between(-0.4, 0.4) : 0;
			const dz = k ? between(-0.4, 0.4) : 0;
			const x = g.x + dx;
			const z = g.z + dz;
			// Never inside a neighbouring ruin (a foot spot can sit close to the next column).
			if (!clear(x, z, k > 0 ? 0.15 * scale : 0.05)) continue;
			// Spots at a ruin's foot were measured at its centre; on a slope, use the local sand.
			const y = Math.max(g.y, floorY(seed, x, z));
			place(pick(COVER), x, y - 0.06 * scale, z, scale);
		}
	}

	// 2. The living reef the city sank into: overgrown coral mounds in patches, and
	//    natural rocks, wherever the ruins leave room.
	const dir = new Vector3();
	const at = new Vector3();
	const addRock = (shape: RockShape) => {
		rocks.push(shape);
		colliders.push(...rockColliders(shape));
		taken.push({ x: shape.x, z: shape.z, r: Math.max(shape.sx, shape.sz) * 1.3 });
	};
	const cover = (
		shape: RockShape,
		count: number,
		kinds: readonly PropKind[],
		size: [number, number],
		band: [number, number] = [0.5, 1]
	) => {
		for (let k = 0; k < count; k++) {
			const a = rand() * Math.PI * 2;
			const tilt = Math.acos(between(band[0], band[1]));
			dir.set(Math.sin(tilt) * Math.cos(a), Math.cos(tilt), Math.sin(tilt) * Math.sin(a));
			surface(shape, dir, at);
			const scale = between(size[0], size[1]);
			place(pick(kinds), at.x, at.y - 0.08 * scale, at.z, scale);
		}
	};
	let rockSeed = 0;
	const mound = (x: number, z: number, sx: number) => {
		const shape: RockShape = {
			x,
			z,
			ground: floorY(seed, x, z),
			sx,
			sy: sx * between(0.45, 0.72),
			sz: sx * between(0.7, 1.2),
			rotY: rand() * Math.PI * 2,
			seed: (seed ^ ((rockSeed++ + 100) * 0x85ebca6b)) >>> 0,
			tone: Math.floor(rand() * ROCK_TONES.length)
		};
		addRock(shape);
		cover(shape, Math.min(26, Math.round(shape.sx * shape.sz * 2.6)), COVER, [0.75, 1.5]);
		cover(shape, Math.round(shape.sx + shape.sz) * 2, SMALL_COVER, [0.35, 0.7], [0.15, 0.5]);
		for (let k = 0; k < 4; k++) {
			const b = rand() * Math.PI * 2;
			const r = Math.max(shape.sx, shape.sz) * between(1.2, 1.6);
			const px = x + Math.cos(b) * r;
			const pz = z + Math.sin(b) * r;
			if (free(px, pz, 0)) plant(pick(COVER), px, pz, between(0.6, 1.1));
		}
	};
	// Reef patches: a big mound with smaller ones gathered round, in the gaps of the city.
	for (let patch = 0, tries = 0; patch < 7 && tries < 200; tries++) {
		const px = between(-AREA * 0.9, AREA * 0.9);
		const pz = between(-AREA * 0.9, AREA * 0.9);
		const big = between(2.4, 3.4);
		if (!free(px, pz, big * 1.3)) continue;
		mound(px, pz, big);
		const count = 2 + Math.floor(rand() * 3);
		for (let i = 0; i < count; i++) {
			for (let t = 0; t < 15; t++) {
				const a = rand() * Math.PI * 2;
				const d = between(4.5, 8);
				const sx = between(1.2, 2.2);
				const x = px + Math.cos(a) * d;
				const z = pz + Math.sin(a) * d;
				if (!free(x, z, sx * 1.2)) continue;
				mound(x, z, sx);
				break;
			}
		}
		patch++;
	}
	// Natural rocks, smaller, scattered where they fit.
	generateRocks(seed).forEach((r, i) => {
		const [sx, sy, sz] = r.scale;
		const x = r.position[0];
		const z = r.position[2];
		const shape: RockShape = {
			x,
			z,
			ground: floorY(seed, x, z),
			sx: sx * 0.5,
			sy: sy * 0.5,
			sz: sz * 0.5,
			rotY: r.rotation[1],
			seed: (seed ^ (i * 0x9e3779b1)) >>> 0,
			tone: r.colorIndex
		};
		if (!free(x, z, Math.max(shape.sx, shape.sz) * 1.3)) return;
		addRock(shape);
		const big = Math.max(shape.sx, shape.sz) > 1.1;
		if (big) cover(shape, Math.min(14, Math.round(shape.sx * shape.sz * 2.4)), COVER, [0.5, 1.05]);
		else cover(shape, 1 + Math.floor(rand() * 2), SMALL_COVER, [0.35, 0.6]);
	});

	// 3a. A modern wreck on the open sand: a fishing boat heeled over, its cargo spilled,
	//     coral taking hold. (The ancient wreck is part of the city plan.)
	const wreck = (kind: 'wreck-fishing-boat', scale: number, halfLength: number, beam: number) => {
		for (let tries = 0; tries < 200; tries++) {
			const x = between(-AREA * 0.9, AREA * 0.9);
			const z = between(-AREA * 0.9, AREA * 0.9);
			if (!free(x, z, halfLength * scale + 0.5)) continue;
			const rotY = rand() * Math.PI * 2;
			const tilt = between(0.25, 0.5) * (rand() < 0.5 ? -1 : 1);
			const y = floorY(seed, x, z) - 0.35 * scale;
			props.push({ kind, x, y, z, rotY, scale, hsl: [-1, 0.6, -0.06], tilt });
			// Hull collision: spheres along the keel.
			for (let t = -halfLength; t <= halfLength; t += beam * 0.6) {
				colliders.push({
					x: x + Math.sin(rotY) * t * scale,
					y: y + beam * 0.8 * scale,
					z: z + Math.cos(rotY) * t * scale,
					radius: beam * 0.75 * scale
				});
				if (rand() < 0.6) {
					const side = (rand() < 0.5 ? -1 : 1) * (beam * scale + between(0.6, 1.4));
					const gx = x + Math.sin(rotY) * t * scale + Math.cos(rotY) * side;
					const gz = z + Math.cos(rotY) * t * scale - Math.sin(rotY) * side;
					// On the sand beside the hull, never hanging off it.
					place(pick(COVER), gx, floorY(seed, gx, gz) - 0.05, gz, between(0.4, 0.8));
				}
			}
			for (let k = 0; k < 4; k++) {
				const a = rand() * Math.PI * 2;
				const d = halfLength * scale + between(1, 4);
				const cx = x + Math.cos(a) * d;
				const cz = z + Math.sin(a) * d;
				if (!free(cx, cz, 0.8)) continue;
				props.push({
					kind: 'cargo-crate',
					x: cx,
					y: floorY(seed, cx, cz) - 0.15,
					z: cz,
					rotY: rand() * Math.PI,
					scale: between(0.8, 1.1),
					hsl: [-1, 0.6, -0.05],
					tilt: between(-0.25, 0.25)
				});
				colliders.push({ x: cx, y: floorY(seed, cx, cz) + 0.4, z: cz, radius: 0.7 });
			}
			taken.push({ x, z, r: halfLength * scale + 1 });
			return;
		}
	};
	wreck('wreck-fishing-boat', 2.3, 2.5, 1);

	// 3b. The dive boat, moored where you go in: you start under it, and come back to it.
	//     Its bow points away from the city, so the anchor line runs down behind you;
	//     follow it up at the end, and do your stop on it.
	const mooring: Mooring = (() => {
		const x = START.x + 2.5;
		const z = START.z + 3.5;
		for (let tries = 0; tries < 40; tries++) {
			const heading = between(-0.9, 0.9) + (tries > 20 ? Math.PI : 0);
			// The anchor lies ahead of the bow, the line angled down to it.
			const ax = x + Math.sin(heading) * 9;
			const az = z + Math.cos(heading) * 9;
			if (Math.abs(ax) > AREA || Math.abs(az) > AREA || !clear(ax, az, 1.5)) continue;
			props.push({
				kind: 'anchor',
				x: ax,
				y: floorY(seed, ax, az) - 0.2,
				z: az,
				rotY: heading,
				scale: 0.9,
				hsl: [-1, 0.6, -0.05],
				tilt: 1.2
			});
			taken.push({ x: ax, z: az, r: 2.5 });
			// The hull, just under the surface: you bump into it, and photos can't see through it.
			for (let t = -4; t <= 4; t += 1.6) {
				colliders.push({
					x: x + Math.sin(heading) * t,
					y: -0.45,
					z: z + Math.cos(heading) * t,
					radius: 1.1
				});
			}
			return { x, z, heading, anchor: { x: ax, y: floorY(seed, ax, az) + 0.4, z: az } };
		}
		return { x, z, heading: 0, anchor: { x, y: floorY(seed, x, z + 9) + 0.4, z: z + 9 } };
	})();

	// 3c. Neptune-grass meadows (Posidonia): the plant of Greek and Mediterranean seabeds.
	const grass: GrassClump[] = [];
	for (let m = 0, tries = 0; m < 9 && tries < 300; tries++) {
		const cx = between(-AREA, AREA);
		const cz = between(-AREA, AREA);
		if (!free(cx, cz, 2)) continue;
		const radius = between(5, 9);
		const count = Math.round(radius * radius * 3.2);
		for (let k = 0; k < count; k++) {
			const a = rand() * Math.PI * 2;
			// Denser in the middle, ragged at the edge.
			const r = radius * Math.sqrt(rand()) * (0.75 + 0.25 * Math.sin(a * 3 + m));
			const x = cx + Math.cos(a) * r;
			const z = cz + Math.sin(a) * r;
			if (!free(x, z, 0)) continue;
			grass.push({
				x,
				y: floorY(seed, x, z) - 0.05,
				z,
				rotY: rand() * Math.PI * 2,
				scale: between(0.7, 1.25)
			});
		}
		m++;
	}

	// 3. Seagrass meadows on open sand, kept off paving and foundations.
	for (let m = 0; m < 7; m++) {
		const cx = between(-AREA, AREA);
		const cz = between(-AREA, AREA);
		if (!free(cx, cz, 3)) continue;
		for (let k = 0; k < 34; k++) {
			const x = cx + (rand() - 0.5) * 10;
			const z = cz + (rand() - 0.5) * 10;
			if (free(x, z, 0)) plant('seagrass-tuft', x, z, between(1.3, 2.4));
		}
	}

	// 4. Scatter on the sand: rubble and algae.
	const scatter: [PropKind, number, [number, number]][] = [
		['rubble-scatter-decal', 22, [0.8, 1.4]],
		['broad-algae-frond', 34, [1, 1.8]]
	];
	for (const [kind, count, [s0, s1]] of scatter) {
		for (let k = 0; k < count; k++) {
			const x = between(-AREA, AREA);
			const z = between(-AREA, AREA);
			if (free(x, z, 0.3)) plant(kind, x, z, between(s0, s1));
		}
	}

	// 5. Homes for the reef regulars (spawn-table residents), around the ruins.
	const residents: Record<ResidentKind, ResidentSpot[]> = {
		butterflyfish: [],
		grouper: [],
		barracuda: [],
		moray: [],
		crab: [],
		clam: [],
		anemone: [],
		seastar: [],
		urchin: [],
		jellyfish: []
	};
	const home = (
		kind: ResidentKind,
		x: number,
		z: number,
		above: number,
		rotY = rand() * Math.PI * 2
	) =>
		// (Not groundAt(): that asks for this very layout, which is still being built.)
		residents[kind].push({
			x,
			y: Math.min(Math.max(floorY(seed, x, z), platformHeight(city, x, z)) + above, -1.5),
			z,
			rotY
		});
	const beside = (f: { x: number; z: number; radius: number }, extra: number) => {
		const a = rand() * Math.PI * 2;
		const d = f.radius + extra;
		return [f.x + Math.cos(a) * d, f.z + Math.sin(a) * d, a] as const;
	};
	const onSand = (): [number, number] => {
		for (let tries = 0; tries < 30; tries++) {
			const x = between(-AREA * 0.8, AREA * 0.8);
			const z = between(-AREA * 0.8, AREA * 0.8);
			if (free(x, z, 0.8)) return [x, z];
		}
		return [between(-20, 20), between(-20, 0)];
	};
	const features = city.features;
	const dens = city.dens.map((d) => ({ x: d.x, z: d.z, radius: d.radius }));
	for (let i = 0; i < 6; i++) {
		const f = features[(i * 3 + 1) % features.length];
		const [bx, bz] = beside(f, 1.5);
		home('butterflyfish', bx, bz, between(1.5, 3));
		home('butterflyfish', bx + 0.6, bz + 0.4, between(1.5, 3));
		const g = dens[(i * 5 + 2) % dens.length];
		const [gx, gz, ga] = beside(g, 0.8);
		home('grouper', gx, gz, 0.9, -ga + Math.PI / 2);
		// Morays peer out of the rubble heaps, facing away from them.
		const mo = dens[(i * 3 + 5) % dens.length];
		const [mx, mz, ma] = beside(mo, -0.4);
		home('moray', mx, mz, 0, Math.PI / 2 - ma);
		const c = features[(i * 7 + 3) % features.length];
		const [cx, cz] = beside(c, 1.5);
		home('clam', cx, cz, 0);
		const an = features[(i * 2 + 4) % features.length];
		const [ax, az] = beside(an, 1);
		home('anemone', ax, az, 0);
		home('crab', ...onSand(), 0);
		home('seastar', ...onSand(), 0);
		const ur = dens[(i * 11 + 7) % dens.length];
		const [ux, uz] = beside(ur, 0.3);
		home('urchin', ux, uz, 0);
		home('barracuda', between(-30, 30), between(-40, 10), between(6, 9));
		home('jellyfish', between(-35, 35), between(-35, 25), between(4, 9));
	}

	// 6. Kelp stands: a few patches out on the sand, away from the entry so the first
	//    view stays open. Every frond reaches up toward the light.
	const krand = mulberry32((seed ^ KELP_XOR) >>> 0);
	const kelp: KelpPlant[] = [];
	for (let f = 0, tries = 0; f < 4 && tries < 200; tries++) {
		const cx = -AREA + krand() * AREA * 2;
		const cz = -AREA + krand() * AREA * 2;
		if (Math.hypot(cx - START.x, cz - START.z) < 22 || !free(cx, cz, 2)) continue;
		const radius = 6 + krand() * 5;
		const count = Math.round(radius * radius * 0.3);
		for (let k = 0; k < count; k++) {
			const a = krand() * Math.PI * 2;
			const r = radius * Math.sqrt(krand());
			const x = cx + Math.cos(a) * r;
			const z = cz + Math.sin(a) * r;
			const rotY = krand() * Math.PI * 2;
			const want = 0.75 + krand() * 0.6;
			if (!free(x, z, 0.5)) continue;
			const y = floorY(seed, x, z) - 0.1;
			// Never up through the surface: shorten plants in shallower sand.
			const scale = Math.min(want, (-y - KELP_TOP_CLEARANCE) / KELP_HEIGHT);
			if (scale > 0.4) kelp.push({ x, y, z, rotY, scale });
		}
		f++;
	}

	return { city, mooring, grass, kelp, rocks, props, residents, colliders };
}

/** Every collision sphere on the reef, for the diver and line-of-sight checks. */
export function obstacles(seed: number): Sphere[] {
	return reefLayout(seed).colliders;
}
