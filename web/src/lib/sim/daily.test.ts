import { describe, expect, it } from 'vitest';
import { dailySeed, seedForDate, todaysChallenge } from './daily';
import { loadFixture } from './test-fixtures';

describe('daily challenge (spec/fixtures/daily)', () => {
	const { cases } = loadFixture<{ cases: { date: string; seed: number }[] }>('daily/seeds.json');

	it.each(cases.map((c) => [c.date, c.seed] as const))('%s → %i', (date, seed) => {
		const [y, m, d] = date.split('-').map(Number);
		expect(dailySeed(y, m, d)).toBe(seed);
		expect(seedForDate(date)).toBe(seed);
	});

	it('uses the UTC date', () => {
		// 23:30 on 1 Dec in New York is already 2 Dec in UTC.
		const today = todaysChallenge(new Date('2026-12-02T04:30:00Z'));
		expect(today.date).toBe('2026-12-02');
		expect(today.seed).toBe(seedForDate('2026-12-02'));
	});

	it('rejects dates that do not exist', () => {
		expect(seedForDate('2026-02-30')).toBeNull();
		expect(seedForDate('2026-13-01')).toBeNull();
		expect(seedForDate('tomorrow')).toBeNull();
	});
});
