import { describe, expect, it } from 'vitest';
import { floorY } from '#lib/sim/terrain.ts';
import { KELP_HEIGHT, generateReef, groundAt, obstacles, reefLayout } from './layout';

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

	it('keeps the entry point clear (apart from the boat, up at the surface)', () => {
		for (const c of reef.colliders.filter((c) => c.y < -2)) {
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

	it('grows kelp stands that stay below the surface', () => {
		expect(reef.kelp.length).toBeGreaterThan(40);
		for (const k of reef.kelp) expect(k.y + k.scale * KELP_HEIGHT).toBeLessThan(-3);
	});

	it('moors the dive boat where the dive starts, its anchor on the seabed', () => {
		const { mooring } = reef;
		expect(Math.hypot(mooring.x - 0, mooring.z - 14)).toBeLessThan(6);
		expect(mooring.anchor.y).toBeLessThan(-10);
	});

	it('never puts a plant or coral inside something solid', () => {
		const sandPlants = reef.props.filter((p) =>
			['seagrass-tuft', 'broad-algae-frond', 'rubble-scatter-decal'].includes(p.kind)
		);
		// Plants growing *on* a rock sit above the sand; only those on the sand are checked.
		const onSand = (p: { x: number; y: number; z: number }) => p.y < floorY(seed, p.x, p.z) + 0.15;
		// Only obstacles that reach down to the sand matter for things growing on it.
		const grounded = reef.colliders.filter((c) => c.y - c.radius <= floorY(seed, c.x, c.z) + 0.5);
		// Collect clashes and assert once: an expect() per pair (hundreds of thousands)
		// is what made this test slow.
		const clashes: string[] = [];
		for (const p of [...sandPlants, ...reef.grass, ...reef.kelp].filter(onSand)) {
			for (const c of grounded) {
				if (Math.hypot(p.x - c.x, p.z - c.z) <= c.radius)
					clashes.push(
						`(${p.x.toFixed(1)}, ${p.z.toFixed(1)}) inside r=${c.radius} at (${c.x}, ${c.z})`
					);
			}
		}
		expect(clashes).toEqual([]);
	});

	it('grows Neptune-grass meadows', () => {
		expect(reef.grass.length).toBeGreaterThan(400);
	});
});
