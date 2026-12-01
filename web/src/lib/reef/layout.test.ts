import { describe, expect, it } from 'vitest';
import { floorY } from '#lib/sim/terrain.ts';
import { generateReef, obstacles, reefLayout } from './layout';

describe('reef layout', () => {
	const seed = 20261201;
	const reef = generateReef(seed);

	it('is a pure function of the seed', () => {
		expect(generateReef(seed)).toEqual(reef);
		expect(generateReef(seed + 1).props).not.toEqual(reef.props);
		expect(reefLayout(seed)).toBe(reefLayout(seed)); // memoized
	});

	it('fills the reef', () => {
		expect(reef.props.length).toBeGreaterThan(400);
		expect(reef.ambient.length).toBeGreaterThan(15);
		expect(reef.colliders.length).toBeGreaterThan(20);
	});

	it('keeps the entry point clear', () => {
		for (const c of reef.colliders) {
			expect(Math.hypot(c.x - 0, c.z - 14) - c.radius).toBeGreaterThan(3);
		}
	});

	it('roots every prop in the sand', () => {
		for (const p of reef.props.filter((p) => !p.stretch)) {
			const floor = floorY(seed, p.x, p.z);
			expect(p.y).toBeLessThanOrEqual(floor);
			expect(p.y).toBeGreaterThan(floor - 0.2);
		}
	});

	it('includes the scenery rocks in the obstacle list', () => {
		expect(obstacles(seed).length).toBe(40 + reef.colliders.length);
	});
});
