/**
 * Daily challenge seed (spec/RULES.md § Daily challenge): everyone diving on the same
 * UTC day gets the same reef.
 */
import { RULES } from './constants';
import { mulberry32Uint } from './prng';

export function dailySeed(year: number, month: number, day: number): number {
	return mulberry32Uint(((year * 10000 + month * 100 + day) ^ RULES.daily.seedXor) >>> 0)();
}

/** Today's challenge in UTC, as `YYYY-MM-DD` plus its seed. */
export function todaysChallenge(now = new Date()): { date: string; seed: number } {
	const y = now.getUTCFullYear();
	const m = now.getUTCMonth() + 1;
	const d = now.getUTCDate();
	const date = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
	return { date, seed: dailySeed(y, m, d) };
}

/** Parses `YYYY-MM-DD` into its seed, or null if it isn't a real date. */
export function seedForDate(date: string): number | null {
	const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
	if (!m) return null;
	const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
	const check = new Date(Date.UTC(y, mo - 1, d));
	if (check.getUTCFullYear() !== y || check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d)
		return null;
	return dailySeed(y, mo, d);
}
