import { seedForDate, todaysChallenge } from '#lib/sim/daily.ts';
import type { PageLoad } from './$types';

// WebGL only exists in the browser; skip SSR for the game route.
export const ssr = false;

/**
 * `?challenge=today` (or a date) → that day's shared reef; `?seed=` → a specific reef
 * (shareable); neither → a random one. `?embed=1` hides chrome for iframes.
 */
export const load: PageLoad = ({ url }) => {
	const embed = url.searchParams.get('embed') === '1';
	const challenge = url.searchParams.get('challenge');
	if (challenge) {
		const date = challenge === 'today' ? todaysChallenge().date : challenge;
		const seed = seedForDate(date);
		if (seed !== null) return { seed, challenge: date, embed };
	}
	const raw = Number(url.searchParams.get('seed'));
	return {
		seed: Number.isInteger(raw) && raw > 0 ? raw >>> 0 : (Math.random() * 2 ** 32) >>> 0,
		challenge: null,
		embed
	};
};
