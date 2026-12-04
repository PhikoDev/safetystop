import { describe, expect, it } from 'vitest';
import { diveProfile } from './profile';
import { createDive, step } from './dive';

/** Depth samples (cm) for a dive: piecewise-linear legs of [toCm, samples]. */
function dive(startCm: number, legs: [number, number][]): number[] {
	const out = [startCm];
	for (const [to, n] of legs) {
		const from = out.at(-1)!;
		for (let i = 1; i <= n; i++) out.push(Math.round(from + ((to - from) * i) / n));
	}
	return out;
}

const ids = (p: NonNullable<ReturnType<typeof diveProfile>>) => p.lessons.map((l) => l.id);

describe('dive profile', () => {
	// Down to 18 m, a while there, slowly up, a 3-minute stop at 5 m, slowly to the surface.
	const textbook = dive(300, [
		[1800, 40],
		[1800, 100],
		[500, 60],
		[500, 62],
		[0, 30]
	]);

	it('replays the dive exactly like the dive model', () => {
		const p = diveProfile(textbook)!;
		let s = createDive(textbook[0]);
		for (const d of textbook.slice(1)) {
			s = step(s, d);
			if (s.endReason) break;
		}
		expect(p.final).toEqual(s);
		expect(p.points.at(-1)!.airBar).toBe(s.airBar);
		expect(p.deepest.depthM).toBe(18);
	});

	it('praises a textbook dive', () => {
		const p = diveProfile(textbook)!;
		expect(p.final.stopCompleted).toBe(true);
		expect(p.episodes).toEqual([]);
		expect(p.stops.length).toBe(1);
		expect(ids(p)).toEqual(['pressure', 'stop', 'ascent-ok', 'air']);
		expect(p.lessons.find((l) => l.id === 'pressure')!.title).toContain('2.8 bar');
		expect(p.lessons.filter((l) => l.tone === 'critical')).toEqual([]);
	});

	it('flags a rocket ascent and a skipped stop', () => {
		// 18 m to the surface in 6 samples (18 game-seconds): about 60 m/min.
		const p = diveProfile(
			dive(300, [
				[1800, 40],
				[1800, 60],
				[0, 6]
			])
		)!;
		expect(p.episodes.length).toBe(1);
		expect(p.episodes[0].level).toBe('violation');
		expect(p.episodes[0].peakRate).toBeGreaterThan(18);
		const tones = Object.fromEntries(p.lessons.map((l) => [l.id, l.tone]));
		expect(tones.stop).toBe('critical');
		expect(Object.values(tones)).toContain('critical');
		// Pinned lessons come in time order.
		const pinned = p.lessons.filter((l) => l.tMs !== undefined).map((l) => l.tMs!);
		expect(pinned).toEqual([...pinned].sort((a, b) => a - b));
	});

	it('tells a shallow dive no stop was needed', () => {
		const p = diveProfile(
			dive(300, [
				[800, 20],
				[800, 40],
				[0, 30]
			])
		)!;
		expect(p.final.stopRequired).toBe(false);
		expect(p.lessons.find((l) => l.id === 'stop')!.tone).toBe('info');
	});

	it('needs at least two samples', () => {
		expect(diveProfile([300])).toBeNull();
	});
});
