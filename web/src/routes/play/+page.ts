import { seedForDate, todaysChallenge } from '#lib/sim/daily.ts';
import type { PageLoad } from './$types';

// WebGL only exists in the browser; skip SSR for the game route.
export const ssr = false;

/**
 * Every dive is on today's shared reef: the daily challenge, the same for everyone, new
 * at 00:00 UTC. In development, `?seed=` picks any reef (scripted checks, debugging).
 * `?embed=1` hides chrome for iframes.
 */
export const load: PageLoad = ({ url }) => {
	const embed = url.searchParams.get('embed') === '1';
	const raw = Number(url.searchParams.get('seed'));
	if (import.meta.env.DEV && Number.isInteger(raw) && raw > 0) {
		return { seed: raw >>> 0, challenge: null, embed };
	}
	const { date } = todaysChallenge();
	return { seed: seedForDate(date)!, challenge: date, embed };
};
