import { describe, expect, it } from 'vitest';
import { createDive, step, stopSkipped, type DiveState } from './dive';
import { RULES } from './constants';
import { loadFixture } from './test-fixtures';

type Segment = { to: number; samples: number } | { hold: number };
interface DiveCase {
	name: string;
	initialAirBar?: number;
	profile: { start: number; segments: Segment[] };
	expect: Omit<DiveState, 'recentDepthsCm'> & { stopSkipped: boolean };
}

/** Expands a profile per RULES.md § Dive model (integer interpolation, truncating). */
function expandProfile({ start, segments }: DiveCase['profile']): number[] {
	const out = [start];
	let prev = start;
	for (const seg of segments) {
		if ('hold' in seg) {
			for (let i = 0; i < seg.hold; i++) out.push(prev);
		} else {
			for (let i = 1; i <= seg.samples; i++) {
				out.push(prev + Math.trunc(((seg.to - prev) * i) / seg.samples));
			}
			prev = seg.to;
		}
	}
	return out;
}

describe('dive model (spec/fixtures/dive)', () => {
	const { cases } = loadFixture<{ cases: DiveCase[] }>('dive/profiles.json');

	it.each(cases)('$name', ({ profile, initialAirBar, expect: expected }) => {
		const [first, ...rest] = expandProfile(profile);
		const final = rest.reduce(step, createDive(first, initialAirBar));

		const { airBar, stopSkipped: skipped, ...exact } = expected;
		expect(final.airBar).toBeCloseTo(airBar, 9);
		expect(stopSkipped(final)).toBe(skipped);
		expect(final).toMatchObject(exact);
	});
});

describe('dive model invariants', () => {
	it('refuses to step an ended dive', () => {
		const ended = step(createDive(100), 0);
		expect(ended.endReason).toBe('surfaced');
		expect(() => step(ended, 100)).toThrow(/ended/);
	});

	it('rejects non-integer depths', () => {
		expect(() => createDive(12.5)).toThrow(RangeError);
		expect(() => step(createDive(1000), -1)).toThrow(RangeError);
	});

	it('uses air faster at depth (Boyle)', () => {
		const shallow = step(createDive(1000), 1000);
		const deep = step(createDive(3000), 3000);
		const used = (s: DiveState) => RULES.air.startBar - s.airBar;
		// 2 bar ambient vs 4 bar ambient → exactly double the consumption
		expect(used(deep) / used(shallow)).toBeCloseTo(2, 12);
	});
});
