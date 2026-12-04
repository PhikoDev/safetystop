import { describe, expect, it } from 'vitest';
import { SPECIES } from '#lib/sim/species.ts';
import { milestones, rarityProgress, recordPhoto, sanitize, type Guide } from './collection';
import { GUIDE } from './entries';

const photo = (speciesId: string, points: number, distancePct = 80, framingPct = 80) => ({
	speciesId,
	points,
	distancePct,
	framingPct,
	thumbnail: `data:image/jpeg;base64,${speciesId}-${points}`
});

describe('field guide', () => {
	it('has teaching content for every species in the catalog', () => {
		for (const s of SPECIES) {
			const g = GUIDE[s.id];
			expect(g, s.id).toBeDefined();
			for (const text of [g.size, g.range, g.lookFor, g.approach, g.whereToLook])
				expect(text.length, s.id).toBeGreaterThan(5);
		}
		expect(Object.keys(GUIDE).sort()).toEqual(SPECIES.map((s) => s.id).sort());
	});

	it('adds a species on its first photo and keeps the best shot', () => {
		let guide: Guide = {};
		const first = recordPhoto(guide, photo('day-octopus', 40), '2026-12-01');
		expect(first.isNew).toBe(true);
		expect(first.isBest).toBe(true);
		guide = first.guide;

		const worse = recordPhoto(guide, photo('day-octopus', 20), '2026-12-02');
		expect(worse.isNew).toBe(false);
		expect(worse.isBest).toBe(false);
		expect(worse.guide['day-octopus'].best.points).toBe(40);
		expect(worse.guide['day-octopus'].photos).toBe(2);

		const better = recordPhoto(worse.guide, photo('day-octopus', 55), '2026-12-03');
		expect(better.isBest).toBe(true);
		expect(better.guide['day-octopus']).toMatchObject({
			firstSeen: '2026-12-01',
			photos: 3,
			best: { points: 55, date: '2026-12-03' }
		});
		expect(guide['day-octopus'].photos).toBe(1); // the original is untouched
	});

	it('drops malformed or unknown entries from storage', () => {
		const good = recordPhoto({}, photo('giant-clam', 10), '2026-12-01').guide['giant-clam'];
		expect(
			sanitize({ 'giant-clam': good, 'made-up-fish': good, 'giant-moray': { photos: 'x' } })
		).toEqual({ 'giant-clam': good });
		expect(sanitize('nonsense')).toEqual({});
		expect(sanitize(null)).toEqual({});
	});

	it('tracks milestones and progress by rarity', () => {
		let guide: Guide = {};
		const reached = () =>
			milestones(guide)
				.filter((m) => m.reached)
				.map((m) => m.id);
		expect(reached()).toEqual([]);

		guide = recordPhoto(guide, photo('green-sea-turtle', 30), 'd').guide;
		guide = recordPhoto(guide, photo('hawksbill-turtle', 60, 95, 92), 'd').guide;
		expect(reached()).toEqual(['first', 'turtles', 'sharp']);

		for (const s of SPECIES) guide = recordPhoto(guide, photo(s.id, s.points), 'd').guide;
		expect(milestones(guide).every((m) => m.reached)).toBe(true);
		const byRarity = rarityProgress(guide);
		for (const [have, total] of Object.values(byRarity)) expect(have).toBe(total);
		expect(Object.values(byRarity).reduce((n, [, t]) => n + t, 0)).toBe(SPECIES.length);
	});
});
