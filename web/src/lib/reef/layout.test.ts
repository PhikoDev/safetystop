import { describe, expect, it } from 'vitest';
import { floorY, generateRocks } from '#lib/sim/terrain.ts';
import { generateReef, obstacles, reefLayout } from './layout';

describe('reef layout', () => {
	const seed = 20261201;
	const reef = generateReef(seed);

	it('is a pure function of the seed', () => {
		expect(generateReef(seed)).toEqual(reef);
		expect(generateReef(seed + 1).props).not.toEqual(reef.props);
		expect(reefLayout(seed)).toBe(reefLayout(seed)); // memoized
	});

	it('fills the reef: every scenery rock plus coral mounds, overgrown', () => {
		expect(reef.rocks.length).toBeGreaterThan(generateRocks(seed).length + 15);
		expect(reef.props.length).toBeGreaterThan(500);
		for (const homes of Object.values(reef.residents))
			expect(homes.length).toBeGreaterThanOrEqual(4);
	});

	it('keeps the entry point clear', () => {
		for (const c of reef.colliders) {
			expect(Math.hypot(c.x - 0, c.z - 14) - c.radius).toBeGreaterThan(2);
		}
	});

	it('never buries a prop: everything sits on the sand or on a rock', () => {
		for (const p of reef.props) {
			expect(p.y).toBeGreaterThan(floorY(seed, p.x, p.z) - 0.25);
		}
	});

	it('gives every rock collision, and the diver and camera use the same list', () => {
		expect(reef.colliders.length).toBeGreaterThanOrEqual(reef.rocks.length);
		expect(obstacles(seed)).toEqual(reef.colliders);
	});
});
