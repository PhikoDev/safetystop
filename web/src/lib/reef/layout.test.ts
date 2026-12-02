import { describe, expect, it } from 'vitest';
import { floorY } from '#lib/sim/terrain.ts';
import { generateReef, groundAt, obstacles, reefLayout } from './layout';

describe('reef layout', () => {
	const seed = 20261201;
	const reef = generateReef(seed);

	it('is a pure function of the seed', () => {
		expect(generateReef(seed)).toEqual(reef);
		expect(generateReef(seed + 1).props).not.toEqual(reef.props);
		expect(reefLayout(seed)).toBe(reefLayout(seed)); // memoized
	});

	it('builds the city and lets the reef grow over it', () => {
		const types = new Set(reef.city.ruins.map((r) => r.spec.type));
		for (const t of ['arch', 'column', 'steps', 'wall', 'amphitheatre', 'paving', 'fountain']) {
			expect(types).toContain(t);
		}
		expect(reef.city.dens.length).toBeGreaterThanOrEqual(8);
		expect(reef.props.length).toBeGreaterThan(300);
		for (const homes of Object.values(reef.residents))
			expect(homes.length).toBeGreaterThanOrEqual(4);
	});

	it('keeps the entry point clear', () => {
		for (const c of reef.colliders) {
			expect(Math.hypot(c.x - 0, c.z - 14) - c.radius).toBeGreaterThan(2);
		}
	});

	it('never buries a prop below the sand (wrecks are half-buried on purpose)', () => {
		for (const p of reef.props.filter((p) => !p.kind.startsWith('wreck-'))) {
			expect(p.y).toBeGreaterThan(floorY(seed, p.x, p.z) - 0.25);
		}
	});

	it('raises the ground on the temple platform', () => {
		const temple = reef.city.platforms.find((p) => p.kind === 'rect')!;
		expect(groundAt(seed, temple.x, temple.z)).toBeGreaterThan(floorY(seed, temple.x, temple.z));
	});

	it('gives the diver and the camera the same obstacles', () => {
		expect(obstacles(seed)).toEqual(reef.colliders);
	});

	it('moors the dive boat a swim away from the entry, its anchor on the seabed', () => {
		const { mooring } = reef;
		const fromStart = Math.hypot(mooring.x - 0, mooring.z - 14);
		expect(fromStart).toBeGreaterThanOrEqual(30);
		expect(fromStart).toBeLessThanOrEqual(46);
		expect(mooring.anchor.y).toBeLessThan(-10);
	});

	it('grows Neptune-grass meadows', () => {
		expect(reef.grass.length).toBeGreaterThan(400);
	});
});
