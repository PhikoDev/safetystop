import { describe, expect, it } from 'vitest';
import { floorY } from '#lib/sim/terrain.ts';
import { cityPlan, platformHeight } from './plan';

describe('city plan', () => {
	it.each([20261201, 42, 7, 4242])(
		'grows coral only on the ground, never on top of ruins (seed %i)',
		(seed) => {
			const plan = cityPlan(seed);
			for (const g of plan.growth) {
				const ground = Math.max(floorY(seed, g.x, g.z), platformHeight(plan, g.x, g.z));
				// At or just below the local ground (sand or the temple floor), within a few cm.
				expect(g.y).toBeLessThanOrEqual(ground + 0.05);
				expect(g.y).toBeGreaterThan(ground - 1.5);
			}
		}
	);

	it('is deterministic per seed', () => {
		expect(cityPlan(99)).toEqual(cityPlan(99));
	});
});
