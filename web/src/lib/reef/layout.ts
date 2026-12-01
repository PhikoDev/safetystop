/**
 * Reef dressing: where corals, sponges, plants and ambient (non-scoring) animals sit.
 * A pure function of the seed, so a shared reef looks the same for everyone. This is
 * scenery only: not part of the server contract, and it never consumes the spawn-table
 * PRNG stream.
 */
import { Color } from 'three';
import { mulberry32 } from '#lib/sim/prng.ts';
import { floorY, generateRocks, type Rock } from '#lib/sim/terrain.ts';

export type PropKind =
	| 'coral-bommie'
	| 'coral-pinnacle'
	| 'encrusted-reef-boulder'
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
	| 'mushroom-coral'
	| 'seagrass-tuft'
	| 'broad-algae-frond'
	| 'small-reef-rock'
	| 'rubble-scatter-decal'
	| 'starfish'
	| 'sea-urchin'
	| 'reef-swim-through-arch';

export type AmbientKind =
	'butterflyfish' | 'grouper' | 'barracuda' | 'moray' | 'crab' | 'clam' | 'anemone';

/** Collision spheres in model space (metres at scale 1, y up from the base). */
interface ColliderShape {
	x: number;
	y: number;
	z: number;
	r: number;
}

interface PropSpec {
	/** 0 = rigid; up to 1 = sways freely with the surge (applied in the vertex shader). */
	sway: number;
	colliders?: ColliderShape[];
}

export const PROPS: Record<PropKind, PropSpec> = {
	'coral-bommie': { sway: 0, colliders: [{ x: 0, y: 1.2, z: 0, r: 1.4 }] },
	'coral-pinnacle': {
		sway: 0,
		colliders: [
			{ x: 0, y: 0.9, z: 0, r: 0.7 },
			{ x: 0, y: 2.4, z: 0, r: 0.55 },
			{ x: 0, y: 3.6, z: 0, r: 0.45 }
		]
	},
	'encrusted-reef-boulder': { sway: 0, colliders: [{ x: 0, y: 0.6, z: 0, r: 1.25 }] },
	'barrel-sponge': { sway: 0, colliders: [{ x: 0, y: 0.6, z: 0, r: 0.6 }] },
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
	'tube-sponge': { sway: 0 },
	'soft-coral-tree': { sway: 0.15 },
	'sea-fan': { sway: 0.25 },
	'sea-whip': { sway: 0.5 },
	'mushroom-coral': { sway: 0 },
	'seagrass-tuft': { sway: 1 },
	'broad-algae-frond': { sway: 0.8 },
	'small-reef-rock': { sway: 0 },
	'rubble-scatter-decal': { sway: 0 },
	starfish: { sway: 0 },
	'sea-urchin': { sway: 0 }
};

export interface PropPlacement {
	kind: PropKind;
	x: number;
	y: number;
	z: number;
	rotY: number;
	scale: number;
	/** Extra non-uniform scale (the scenery rocks reuse the boulder model this way). */
	stretch?: [number, number, number];
	/** Multiplies the model's vertex colours. */
	tint?: string;
}

/**
 * The scenery rocks (terrain.ts, which also places the octopuses) are drawn with the
 * encrusted-boulder model, tinted per rock. An octopus camouflages to the body colour.
 */
export const ROCK_TINTS = ['#ffffff', '#d4e2dc', '#ecdccb', '#c9d3d6'];
const BOULDER_BODY = '#8f8560';

export function rockCamouflage(colorIndex: number): string {
	const body = new Color(BOULDER_BODY).multiply(new Color(ROCK_TINTS[colorIndex]));
	return `#${body.getHexString()}`;
}

export interface AmbientPlacement {
	kind: AmbientKind;
	x: number;
	y: number;
	z: number;
	rotY: number;
}

export interface Sphere {
	x: number;
	y: number;
	z: number;
	radius: number;
}

export interface ReefLayout {
	props: PropPlacement[];
	ambient: AmbientPlacement[];
	/** Big props the diver bumps into and photos can't see through (rocks not included). */
	colliders: Sphere[];
}

const REEF_XOR = 0x5eef5eef;
/** Keep the entry point open so the first view is the reef, not a sponge. */
const START = { x: 0, z: 14, clear: 7 };
const AREA = 56;

const CENTERPIECES: PropKind[] = [
	'coral-bommie',
	'coral-bommie',
	'coral-pinnacle',
	'encrusted-reef-boulder',
	'barrel-sponge'
];
const CLUSTER_CORALS: PropKind[] = [
	'brain-coral-head',
	'lettuce-coral',
	'table-coral',
	'staghorn-coral',
	'staghorn-coral',
	'pillar-coral',
	'tube-sponge',
	'soft-coral-tree',
	'sea-fan',
	'sea-fan',
	'sea-whip',
	'mushroom-coral',
	'barrel-sponge'
];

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
	const rocks = generateRocks(seed);
	const props: PropPlacement[] = [];
	const ambient: AmbientPlacement[] = [];
	const colliders: Sphere[] = [];
	const between = (a: number, b: number) => a + rand() * (b - a);
	const pick = <T>(list: readonly T[]) => list[Math.floor(rand() * list.length)];

	/** Clear of the entry point and of the scenery rocks (octopuses live beside those). */
	const free = (x: number, z: number, radius: number) =>
		Math.hypot(x - START.x, z - START.z) > START.clear + radius &&
		Math.abs(x) < AREA &&
		Math.abs(z) < AREA &&
		rocks.every((r) => Math.hypot(x - r.position[0], z - r.position[2]) > r.radius + radius + 0.4);

	const place = (
		kind: PropKind,
		x: number,
		z: number,
		scale: number,
		rotY = rand() * Math.PI * 2
	) => {
		const y = floorY(seed, x, z) - 0.05 * scale; // sink the base so it never floats
		props.push({ kind, x, y, z, rotY, scale });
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

	/** Rejection-samples a free spot; `bias` < 0 favours the reef wall (−z). */
	const spot = (radius: number, bias = 0): [number, number] | null => {
		for (let tries = 0; tries < 30; tries++) {
			const x = between(-AREA, AREA);
			const z = bias < 0 && rand() < -bias ? between(-AREA, -15) : between(-AREA, AREA);
			if (free(x, z, radius)) return [x, z];
		}
		return null;
	};

	// 0. The scenery rocks, as boulders. Their collision spheres come from terrain.ts, so
	//    these placements add none. An icosahedron of radius `scale` sat 35 % buried.
	for (const r of rocks) {
		const [sx, sy, sz] = r.scale;
		props.push({
			kind: 'encrusted-reef-boulder',
			x: r.position[0],
			y: r.position[1] - sy * 0.35 - 0.1,
			z: r.position[2],
			rotY: r.rotation[1],
			scale: 1,
			// Slightly inside the collision sphere, so the octopus beside it stays visible.
			stretch: [(1.7 * sx) / 2.66, (1.45 * sy) / 1.62, (1.7 * sz) / 2.43],
			tint: ROCK_TINTS[r.colorIndex]
		});
	}

	// 1. Coral heads: a big centerpiece ringed by smaller corals, denser on the wall.
	const clusters: { x: number; z: number; kind: PropKind; scale: number }[] = [];
	for (let i = 0; i < 26; i++) {
		const at = spot(4, -0.6);
		if (!at) continue;
		const kind = pick(CENTERPIECES);
		const scale = between(0.8, 1.35);
		place(kind, at[0], at[1], scale);
		clusters.push({ x: at[0], z: at[1], kind, scale });
		const ring = 6 + Math.floor(rand() * 6);
		for (let k = 0; k < ring; k++) {
			const a = rand() * Math.PI * 2;
			const d = between(1.8, 5) * scale;
			const x = at[0] + Math.cos(a) * d;
			const z = at[1] + Math.sin(a) * d;
			if (free(x, z, 0.3)) place(pick(CLUSTER_CORALS), x, z, between(0.7, 1.4));
		}
	}

	// 2. Two swim-through arches, facing roughly across the reef.
	for (let i = 0; i < 2; i++) {
		const at = spot(3.5);
		if (at) place('reef-swim-through-arch', at[0], at[1], between(1, 1.25));
	}

	// 3. Seagrass meadows on the open sand.
	for (let m = 0; m < 5; m++) {
		const at = spot(5);
		if (!at) continue;
		for (let k = 0; k < 28; k++) {
			const x = at[0] + (rand() - 0.5) * 9;
			const z = at[1] + (rand() - 0.5) * 9;
			if (free(x, z, 0)) place('seagrass-tuft', x, z, between(1.2, 2.2));
		}
	}

	// 4. Scatter: algae by the rocks, rubble, small rocks, mushrooms, starfish, urchins.
	for (const rock of rocks) {
		const n = Math.floor(rand() * 3);
		for (let k = 0; k < n; k++) algaeBy(rock);
	}
	function algaeBy(rock: Rock) {
		const a = rand() * Math.PI * 2;
		const d = rock.radius + between(0.4, 1.2);
		const x = rock.position[0] + Math.cos(a) * d;
		const z = rock.position[2] + Math.sin(a) * d;
		if (Math.hypot(x - START.x, z - START.z) > START.clear)
			place('broad-algae-frond', x, z, between(1, 1.8));
	}
	const scatter: [PropKind, number, [number, number]][] = [
		['small-reef-rock', 80, [0.8, 2.2]],
		['rubble-scatter-decal', 26, [0.8, 1.4]],
		['mushroom-coral', 36, [1, 1.8]],
		['starfish', 16, [0.8, 1.2]],
		['sea-urchin', 10, [0.25, 0.4]]
	];
	for (const [kind, count, [s0, s1]] of scatter) {
		for (let k = 0; k < count; k++) {
			const at = spot(0.5);
			if (at) place(kind, at[0], at[1], between(s0, s1));
		}
	}

	// 5. Ambient life. It looks alive, but none of it is in the spawn table, so it never scores.
	const near = (c: { x: number; z: number; scale: number }, min: number, max: number) => {
		const a = rand() * Math.PI * 2;
		const d = between(min, max) * c.scale;
		return [c.x + Math.cos(a) * d, c.z + Math.sin(a) * d, a] as const;
	};
	const add = (
		kind: AmbientKind,
		x: number,
		z: number,
		above: number,
		rotY = rand() * Math.PI * 2
	) => ambient.push({ kind, x, y: Math.min(floorY(seed, x, z) + above, -1.5), z, rotY });

	clusters.forEach((c, i) => {
		if (i % 3 === 0) {
			// A pair of butterflyfish circling the coral head.
			const [x, z] = near(c, 2.5, 4);
			add('butterflyfish', x, z, between(1, 2.5));
			add('butterflyfish', x + 0.6, z + 0.4, between(1, 2.5));
		}
		if (c.kind === 'coral-bommie' && i % 2 === 0) {
			const [x, z, a] = near(c, 1.9, 2.2);
			add('grouper', x, z, 0.9, -a + Math.PI / 2);
		}
		if ((c.kind === 'encrusted-reef-boulder' || c.kind === 'coral-bommie') && i % 4 === 1) {
			// Moray peeking out at the base, facing away from the rock.
			const [x, z, a] = near(c, 1.3, 1.5);
			add('moray', x, z, 0, Math.PI / 2 - a);
		}
		if (i % 3 === 1) {
			const [x, z] = near(c, 3, 4.5);
			add('anemone', x, z, 0);
		}
		if (i % 4 === 2) {
			const [x, z] = near(c, 3.5, 5);
			add('clam', x, z, 0);
		}
	});
	for (let k = 0; k < 5; k++) {
		const at = spot(1);
		if (at) add('crab', at[0], at[1], 0);
	}
	for (let k = 0; k < 3; k++) {
		const at = spot(2);
		if (at) add('barracuda', at[0], at[1], between(5, 8));
	}

	return { props, ambient, colliders };
}

/** Rocks and reef colliders as one list, for the diver and line-of-sight checks. */
export function obstacles(seed: number): Sphere[] {
	const rocks = generateRocks(seed).map((r) => ({
		x: r.position[0],
		y: r.position[1],
		z: r.position[2],
		radius: r.radius
	}));
	return [...rocks, ...reefLayout(seed).colliders];
}
