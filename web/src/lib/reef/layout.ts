/**
 * Reef dressing: rocks and coral mounds, the corals growing on them, plants on the
 * sand, and homes for the reef's regular animals. A pure function of the seed, so a shared
 * reef looks the same for everyone. Scenery only: not part of the server contract, and
 * it never touches the spawn-table PRNG stream.
 */
import { Color, Vector3 } from 'three';
import { mulberry32 } from '#lib/sim/prng.ts';
import { floorY, generateRocks } from '#lib/sim/terrain.ts';
import type { ResidentKind, ResidentSpot } from '#lib/creatures/resident.ts';
import { ROCK_TONES, rockColliders, surface, type RockShape } from './rocks.ts';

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
	| 'reef-swim-through-arch';

export type AmbientKind =
	'butterflyfish' | 'grouper' | 'barracuda' | 'moray' | 'crab' | 'clam' | 'anemone';

interface PropSpec {
	/** 0 = rigid; up to 1 = sways freely with the surge (applied in the vertex shader). */
	sway: number;
	/** Hue can wander far from the model's own (sponges, fans and soft corals come in many colours). */
	colourful?: boolean;
	/** Collision spheres in model space (metres at scale 1, y up from the base). */
	colliders?: { x: number; y: number; z: number; r: number }[];
}

export const PROPS: Record<PropKind, PropSpec> = {
	'barrel-sponge': { sway: 0, colourful: true, colliders: [{ x: 0, y: 0.6, z: 0, r: 0.6 }] },
	'reef-swim-through-arch': {
		sway: 0,
		// Two legs and the lintel; the gap in between is the swim-through.
		colliders: [
			{ x: -1.55, y: 0.8, z: 0, r: 0.75 },
			{ x: 1.55, y: 0.8, z: 0, r: 0.75 },
			{ x: -1.3, y: 2.4, z: 0, r: 0.6 },
			{ x: 1.3, y: 2.4, z: 0, r: 0.6 },
			{ x: 0, y: 3.25, z: 0, r: 0.55 }
		]
	},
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
	'rubble-scatter-decal': { sway: 0 }
};

export interface PropPlacement {
	kind: PropKind;
	x: number;
	y: number;
	z: number;
	rotY: number;
	scale: number;
	/** Colour variation applied to the model's vertex colours: hue shift, saturation and lightness offsets. */
	hsl: [number, number, number];
}

export interface Sphere {
	x: number;
	y: number;
	z: number;
	radius: number;
}

export interface ReefLayout {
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
/** Keep the entry point open so the first view is the reef, not a sponge. */
const START = { x: 0, z: 14, clear: 7 };
const AREA = 56;

/** What grows on rock: weighted by repetition. */
const COVER: PropKind[] = [
	'brain-coral-head',
	'brain-coral-head',
	'lettuce-coral',
	'lettuce-coral',
	'table-coral',
	'staghorn-coral',
	'staghorn-coral',
	'staghorn-coral',
	'pillar-coral',
	'tube-sponge',
	'tube-sponge',
	'soft-coral-tree',
	'soft-coral-tree',
	'sea-fan',
	'sea-fan',
	'sea-whip',
	'barrel-sponge'
];
/** Small pieces for small rocks. */
const SMALL_COVER: PropKind[] = [
	'brain-coral-head',
	'lettuce-coral',
	'tube-sponge',
	'soft-coral-tree',
	'broad-algae-frond'
];

/** The bare-rock tone of terrain rock `colorIndex`: what a hiding octopus blends into. */
export function rockCamouflage(colorIndex: number): string {
	return `#${new Color(ROCK_TONES[colorIndex % ROCK_TONES.length]).getHexString()}`;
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
	const rocks: RockShape[] = [];
	const props: PropPlacement[] = [];
	const colliders: Sphere[] = [];
	const between = (a: number, b: number) => a + rand() * (b - a);
	const pick = <T>(list: readonly T[]) => list[Math.floor(rand() * list.length)];

	/** Footprints taken so far (rocks and mounds), to keep new ones from overlapping. */
	const taken: { x: number; z: number; r: number }[] = [];
	const free = (x: number, z: number, radius: number) =>
		Math.hypot(x - START.x, z - START.z) > START.clear + radius &&
		Math.abs(x) < AREA &&
		Math.abs(z) < AREA &&
		taken.every((t) => Math.hypot(x - t.x, z - t.z) > t.r + radius + 0.3);

	const colour = (kind: PropKind): [number, number, number] => {
		// Every piece a little different; the colourful kinds sometimes a lot. Overall a
		// touch less saturated than the source models, which read as plastic underwater.
		const big = PROPS[kind].colourful && rand() < 0.4;
		return [big ? rand() : (rand() - 0.5) * 0.08, -0.12 - rand() * 0.12, (rand() - 0.5) * 0.12];
	};

	const place = (kind: PropKind, x: number, y: number, z: number, scale: number) => {
		const rotY = rand() * Math.PI * 2;
		props.push({ kind, x, y, z, rotY, scale, hsl: colour(kind) });
		for (const c of PROPS[kind].colliders ?? []) {
			const cos = Math.cos(rotY);
			const sin = Math.sin(rotY);
			colliders.push({
				x: x + (c.x * cos + c.z * sin) * scale,
				y: y + c.y * scale,
				z: z + (-c.x * sin + c.z * cos) * scale,
				radius: c.r * scale
			});
		}
	};
	/** On the sand, base slightly sunk so it never floats. */
	const plant = (kind: PropKind, x: number, z: number, scale: number) =>
		place(kind, x, floorY(seed, x, z) - 0.05 * scale, z, scale);

	const addRock = (shape: RockShape) => {
		rocks.push(shape);
		colliders.push(...rockColliders(shape));
		taken.push({ x: shape.x, z: shape.z, r: Math.max(shape.sx, shape.sz) * 1.3 });
	};

	/** Plants corals on a rock's upper surface, where the light is. */
	const dir = new Vector3();
	const at = new Vector3();
	const cover = (
		shape: RockShape,
		count: number,
		kinds: readonly PropKind[],
		size: [number, number],
		band: [number, number] = [0.5, 1]
	) => {
		for (let k = 0; k < count; k++) {
			// `band` is the range of the direction's y: [0.5, 1] = tops and gentle shoulders.
			const a = rand() * Math.PI * 2;
			const tilt = Math.acos(between(band[0], band[1]));
			dir.set(Math.sin(tilt) * Math.cos(a), Math.cos(tilt), Math.sin(tilt) * Math.sin(a));
			surface(shape, dir, at);
			const scale = between(size[0], size[1]);
			place(pick(kinds), at.x, at.y - 0.08 * scale, at.z, scale);
		}
	};

	// 1. The scenery rocks from terrain.ts (octopuses live beside them). Sized to stay
	//    inside the old collision radius so an octopus beside one stays visible.
	generateRocks(seed).forEach((r, i) => {
		const [sx, sy, sz] = r.scale;
		const shape: RockShape = {
			x: r.position[0],
			z: r.position[2],
			ground: floorY(seed, r.position[0], r.position[2]),
			sx: sx * 0.6,
			sy: sy * 0.55,
			sz: sz * 0.6,
			rotY: r.rotation[1],
			seed: (seed ^ (i * 0x9e3779b1)) >>> 0,
			tone: r.colorIndex
		};
		addRock(shape);
		const big = Math.max(shape.sx, shape.sz) > 1.2;
		if (big) {
			cover(shape, Math.min(18, Math.round(shape.sx * shape.sz * 2.6)), COVER, [0.55, 1.15]);
			// Smaller growth down the flanks.
			cover(shape, Math.round(shape.sx + shape.sz) * 2, SMALL_COVER, [0.35, 0.7], [0.15, 0.5]);
		} else {
			cover(shape, 1 + Math.floor(rand() * 2), SMALL_COVER, [0.35, 0.6]);
		}
	});

	// 2. Reef patches: groups of overgrown coral mounds (bommies) with sand channels
	//    between them, more of them on the reef wall (−z).
	const mounds: RockShape[] = [];
	for (let patch = 0; patch < 8; patch++) {
		const px = between(-AREA * 0.85, AREA * 0.85);
		const pz = rand() < 0.6 ? between(-AREA * 0.9, -14) : between(-AREA * 0.85, AREA * 0.85);
		const count = 3 + Math.floor(rand() * 3);
		for (let i = 0; i < count; i++) {
			for (let tries = 0; tries < 20; tries++) {
				// The first mound of a patch is the big one; the rest gather round it.
				const sx = i === 0 ? between(2.6, 3.6) : between(1.2, 2.4);
				const sz = sx * between(0.7, 1.2);
				const a = rand() * Math.PI * 2;
				const d = i === 0 ? 0 : between(4, 8);
				const x = px + Math.cos(a) * d;
				const z = pz + Math.sin(a) * d;
				if (!free(x, z, Math.max(sx, sz) * 1.1)) continue;
				const shape: RockShape = {
					x,
					z,
					ground: floorY(seed, x, z),
					sx,
					sy: sx * between(0.45, 0.75),
					sz,
					rotY: rand() * Math.PI * 2,
					seed: (seed ^ ((mounds.length + 100) * 0x85ebca6b)) >>> 0,
					tone: Math.floor(rand() * ROCK_TONES.length)
				};
				addRock(shape);
				mounds.push(shape);
				cover(shape, Math.min(26, Math.round(sx * sz * 2.6)), COVER, [0.75, 1.5]);
				// Pieces spilling onto the sand around the base.
				for (let k = 0; k < 5; k++) {
					const b = rand() * Math.PI * 2;
					const r = Math.max(sx, sz) * between(1.2, 1.6);
					plant(pick(COVER), x + Math.cos(b) * r, z + Math.sin(b) * r, between(0.6, 1.1));
				}
				break;
			}
		}
	}

	// 3. One swim-through arch.
	for (let tries = 0; tries < 30; tries++) {
		const x = between(-AREA * 0.7, AREA * 0.7);
		const z = between(-AREA * 0.7, AREA * 0.4);
		if (!free(x, z, 3.5)) continue;
		plant('reef-swim-through-arch', x, z, between(1, 1.2));
		taken.push({ x, z, r: 3 });
		break;
	}

	// 4. Seagrass meadows on open sand.
	for (let m = 0; m < 6; m++) {
		const cx = between(-AREA, AREA);
		const cz = between(-AREA, AREA);
		if (!free(cx, cz, 4)) continue;
		for (let k = 0; k < 34; k++) {
			const x = cx + (rand() - 0.5) * 10;
			const z = cz + (rand() - 0.5) * 10;
			if (free(x, z, 0)) plant('seagrass-tuft', x, z, between(1.3, 2.4));
		}
	}

	// 5. Scatter on the sand: rubble and algae. (Sea stars and urchins are residents:
	//    every one you see can be photographed.)
	const scatter: [PropKind, number, [number, number]][] = [
		['rubble-scatter-decal', 30, [0.8, 1.4]],
		['broad-algae-frond', 40, [1, 1.8]]
	];
	for (const [kind, count, [s0, s1]] of scatter) {
		for (let k = 0; k < count; k++) {
			const x = between(-AREA, AREA);
			const z = between(-AREA, AREA);
			if (free(x, z, 0.3)) plant(kind, x, z, between(s0, s1));
		}
	}

	// 6. Homes for the reef regulars (spawn-table residents), near the reef patches.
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
	) => residents[kind].push({ x, y: Math.min(floorY(seed, x, z) + above, -1.5), z, rotY });
	const beside = (m: RockShape, extra: number) => {
		const a = rand() * Math.PI * 2;
		const d = Math.max(m.sx, m.sz) * 1.15 + extra;
		return [m.x + Math.cos(a) * d, m.z + Math.sin(a) * d, a] as const;
	};
	const onSand = (): [number, number] => {
		for (let tries = 0; tries < 30; tries++) {
			const x = between(-AREA * 0.8, AREA * 0.8);
			const z = between(-AREA * 0.8, AREA * 0.8);
			if (free(x, z, 0.8)) return [x, z];
		}
		return [between(-20, 20), between(-20, 0)];
	};
	const SPOTS = 6;
	for (let i = 0; i < SPOTS; i++) {
		const m = mounds[i % mounds.length];
		// Butterflyfish come in pairs: two homes per coral head.
		const [bx, bz] = beside(m, 1.5);
		home('butterflyfish', bx, bz, between(1, 2.5));
		home('butterflyfish', bx + 0.6, bz + 0.4, between(1, 2.5));
		const g = mounds[(i * 3 + 1) % mounds.length];
		const [gx, gz, ga] = beside(g, 0.6);
		home('grouper', gx, gz, 0.9, -ga + Math.PI / 2);
		// Moray at the base of a mound, facing out.
		const mo = mounds[(i * 5 + 2) % mounds.length];
		const [mx, mz, ma] = beside(mo, -0.3);
		home('moray', mx, mz, 0, Math.PI / 2 - ma);
		const c = mounds[(i * 7 + 3) % mounds.length];
		const [cx, cz] = beside(c, 2);
		home('clam', cx, cz, 0);
		const an = mounds[(i * 2 + 4) % mounds.length];
		const [ax, az] = beside(an, 1.2);
		home('anemone', ax, az, 0);
		home('crab', ...onSand(), 0);
		home('seastar', ...onSand(), 0);
		const ur = rocks[(i * 11 + 5) % rocks.length];
		const [ux, uz] = beside(ur, 0.5);
		home('urchin', ux, uz, 0);
		home('barracuda', between(-40, 40), between(-40, 30), between(5, 8));
		home('jellyfish', between(-35, 35), between(-35, 25), between(4, 9));
	}

	return { rocks, props, residents, colliders };
}

/** Every collision sphere on the reef, for the diver and line-of-sight checks. */
export function obstacles(seed: number): Sphere[] {
	return reefLayout(seed).colliders;
}
