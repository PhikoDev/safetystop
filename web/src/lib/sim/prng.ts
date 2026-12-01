/**
 * Deterministic PRNG shared with the C# server (see spec/RULES.md § PRNG).
 *
 * mulberry32: 32-bit state, fast, good enough for gameplay. Every operation is
 * done in uint32 arithmetic (`>>> 0`, `Math.imul`) so the C# port using `uint`
 * produces bit-identical output. Fixtures: spec/fixtures/prng/*.json.
 */
export function mulberry32(seed: number): () => number {
	let state = seed >>> 0;
	return () => {
		state = (state + 0x6d2b79f5) >>> 0;
		let t = state;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		// Divide by 2^32 → [0, 1). Exactly representable in a double on both sides.
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

/** Raw uint32 stream; used by fixtures so both languages compare integers, not floats. */
export function mulberry32Uint(seed: number): () => number {
	const next = mulberry32(seed);
	return () => next() * 4294967296;
}
