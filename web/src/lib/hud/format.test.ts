import { describe, expect, it } from 'vitest';
import { airLevel, formatClock, gasTimeRemainingMin } from './format';

describe('HUD formatting', () => {
	it.each([
		[0, '0:00'],
		[59_999, '0:59'],
		[60_000, '1:00'],
		[3_723_000, '62:03']
	])('formatClock(%i) = %s', (ms, expected) => {
		expect(formatClock(ms)).toBe(expected);
	});

	it('gas time remaining shrinks with depth', () => {
		// 150 bar above reserve; at 10 m we use 10/3 bar/min → 45 min; at 30 m → 22 min
		expect(gasTimeRemainingMin(200, 10)).toBe(45);
		expect(gasTimeRemainingMin(200, 30)).toBe(22);
		expect(gasTimeRemainingMin(40, 10)).toBe(0);
	});

	it('classifies air against the reserve', () => {
		expect(airLevel(120)).toBe('ok');
		expect(airLevel(50)).toBe('reserve');
		expect(airLevel(20)).toBe('critical');
	});
});
