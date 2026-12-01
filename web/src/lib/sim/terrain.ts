/**
 * Reef terrain as pure functions of the seed, shared by rendering (Seafloor.svelte)
 * and collision (Diver.svelte), so what you see is what you bump into.
 */
import { mulberry32 } from './prng';

export const FLOOR_SIZE = 160;
export const FLOOR_SEGMENTS = 48;
/** Mean floor depth in metres on the flat part of the reef. */
export const FLOOR_DEPTH = 18;
const CELL = FLOOR_SIZE / FLOOR_SEGMENTS;
const HALF = FLOOR_SIZE / 2;

/** Stateless hash of a grid vertex → [0, 1). Lets us sample jitter anywhere, in any order. */
function hash2(ix: number, iz: number, seed: number): number {
	let h = (seed ^ Math.imul(ix, 0x27d4eb2d) ^ Math.imul(iz, 0x165667b1)) >>> 0;
	h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
	h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
	return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

/** Smooth large-scale shape: gentle dunes, and the floor rising toward -z (the reef wall). */
function baseHeight(x: number, z: number): number {
	const dunes = Math.sin(x * 0.08) * 0.6 + Math.cos(z * 0.06) * 0.5;
	const slope = Math.max(0, -z - 20) * 0.12;
	return dunes + slope;
}

function jitter(ix: number, iz: number, seed: number): number {
	return (hash2(ix, iz, seed) - 0.5) * 0.7;
}

/** Height of the vertex at grid index (ix, iz), relative to -FLOOR_DEPTH. */
export function vertexHeight(seed: number, x: number, z: number): number {
	const ix = Math.round((x + HALF) / CELL);
	const iz = Math.round((z + HALF) / CELL);
	return baseHeight(x, z) + jitter(ix, iz, seed);
}

/**
 * World-space y of the floor at any (x, z). Bilinear between grid vertices: within a
 * few cm of the rendered triangles, which the diver's collision margin absorbs.
 */
export function floorY(seed: number, x: number, z: number): number {
	const fx = (x + HALF) / CELL;
	const fz = (z + HALF) / CELL;
	const ix = Math.floor(fx);
	const iz = Math.floor(fz);
	const tx = fx - ix;
	const tz = fz - iz;
	const j =
		jitter(ix, iz, seed) * (1 - tx) * (1 - tz) +
		jitter(ix + 1, iz, seed) * tx * (1 - tz) +
		jitter(ix, iz + 1, seed) * (1 - tx) * tz +
		jitter(ix + 1, iz + 1, seed) * tx * tz;
	return -FLOOR_DEPTH + baseHeight(x, z) + j;
}

export interface Rock {
	position: [number, number, number];
	scale: [number, number, number];
	rotation: [number, number, number];
	colorIndex: number;
	/** Bounding sphere radius for collision. */
	radius: number;
}

export function generateRocks(seed: number, count = 40): Rock[] {
	const rand = mulberry32(seed ^ 0x9e3779b9);
	return Array.from({ length: count }, () => {
		const s = 0.8 + rand() * 3.2;
		const x = (rand() - 0.5) * FLOOR_SIZE * 0.7;
		const z = (rand() - 0.5) * FLOOR_SIZE * 0.7;
		const scale: [number, number, number] = [
			s * (0.8 + rand() * 0.6),
			s * (0.5 + rand() * 0.5),
			s * (0.8 + rand() * 0.6)
		];
		return {
			position: [x, floorY(seed, x, z) + scale[1] * 0.35, z],
			scale,
			rotation: [rand() * Math.PI, rand() * Math.PI, 0],
			colorIndex: Math.floor(rand() * 4),
			radius: Math.max(...scale) * 0.85
		};
	});
}
