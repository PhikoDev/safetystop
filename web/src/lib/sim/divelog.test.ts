import { describe, expect, it } from 'vitest';
import { createDive, step, type DiveState } from './dive';
import { buildDiveLog, REJECTION_MESSAGES, type DiveLog } from './divelog';
import { scoreDive } from './scoring';
import { reefSpecies } from './spawns';
import { loadFixture } from './test-fixtures';

interface ValidationCase {
	name: string;
	log: DiveLog;
	expect: { errors: { code: string; at?: number }[]; total: number | null };
}

const { cases } = loadFixture<{ cases: ValidationCase[] }>('validation/cases.json');
const accepted = cases.filter((c) => c.expect.errors.length === 0);

function replay(samplesCm: number[]): DiveState {
	return samplesCm.slice(1).reduce(step, createDive(samplesCm[0]));
}

describe('dive log (spec/fixtures/validation)', () => {
	// The server only accepts a log if its own replay matches the claims. These are the
	// accepted logs from the Python reference: the TS client must claim exactly the same.
	it.each(accepted.map((c) => [c.name, c] as const))(
		'the client claims what the server computes: %s',
		(_, c) => {
			const dive = replay(c.log.samplesCm);
			const score = scoreDive(c.log.photos, dive, reefSpecies(c.log.seed), c.log.quiz);
			const log = buildDiveLog(
				{
					seed: c.log.seed,
					samplesCm: c.log.samplesCm,
					photos: c.log.photos,
					quiz: c.log.quiz,
					dive,
					score
				},
				c.log.handle
			);

			// Exact equality, airBar included: same IEEE-754 operations in the same order.
			expect(log).toEqual(c.log);
			expect(score.total).toBe(c.expect.total);
		}
	);

	it('has a player-facing message for every rejection code in the fixtures', () => {
		const codes = new Set(cases.flatMap((c) => c.expect.errors.map((e) => e.code)));
		for (const code of codes) expect(REJECTION_MESSAGES).toHaveProperty(code);
	});
});
