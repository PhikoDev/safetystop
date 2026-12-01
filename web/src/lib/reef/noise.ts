/** Small deterministic 3D value noise for shaping rocks (CPU side; the GPU has its own). */

function hash3(x: number, y: number, z: number, seed: number): number {
	let h = Math.imul(x, 0x8da6b343) ^ Math.imul(y, 0xd8163841) ^ Math.imul(z, 0xcb1ab31f) ^ seed;
	h = Math.imul(h ^ (h >>> 13), 0x5bd1e995);
	h ^= h >>> 15;
	return (h >>> 0) / 4294967296;
}

const fade = (t: number) => t * t * (3 - 2 * t);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export function noise3(x: number, y: number, z: number, seed = 0): number {
	const xi = Math.floor(x);
	const yi = Math.floor(y);
	const zi = Math.floor(z);
	const u = fade(x - xi);
	const v = fade(y - yi);
	const w = fade(z - zi);
	const c = (dx: number, dy: number, dz: number) => hash3(xi + dx, yi + dy, zi + dz, seed);
	return lerp(
		lerp(lerp(c(0, 0, 0), c(1, 0, 0), u), lerp(c(0, 1, 0), c(1, 1, 0), u), v),
		lerp(lerp(c(0, 0, 1), c(1, 0, 1), u), lerp(c(0, 1, 1), c(1, 1, 1), u), v),
		w
	);
}

/** Fractal noise in [0, 1). */
export function fbm3(x: number, y: number, z: number, seed = 0, octaves = 4): number {
	let sum = 0;
	let amp = 0.5;
	let norm = 0;
	for (let i = 0; i < octaves; i++) {
		sum += amp * noise3(x, y, z, seed + i * 101);
		norm += amp;
		x *= 2.03;
		y *= 2.03;
		z *= 2.03;
		amp *= 0.5;
	}
	return sum / norm;
}
