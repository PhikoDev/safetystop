import { describe, expect, it } from 'vitest';
import { mulberry32, mulberry32Uint } from './prng';
import { loadFixture } from './test-fixtures';

interface PrngFixture {
	cases: { seed: number; first: number[] }[];
}

describe('mulberry32 (spec/fixtures/prng)', () => {
	const { cases } = loadFixture<PrngFixture>('prng/mulberry32.json');

	it.each(cases)('seed $seed matches the shared fixture', ({ seed, first }) => {
		const next = mulberry32Uint(seed);
		expect(first.map(() => next())).toEqual(first);
	});

	it('returns floats in [0, 1)', () => {
		const next = mulberry32(7);
		for (let i = 0; i < 10_000; i++) {
			const v = next();
			expect(v).toBeGreaterThanOrEqual(0);
			expect(v).toBeLessThan(1);
		}
	});
});
