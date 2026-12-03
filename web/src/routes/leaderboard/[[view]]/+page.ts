import { error } from '@sveltejs/kit';
import { seedForDate, todaysChallenge } from '#lib/sim/daily.ts';
import type { PageLoad } from './$types';

/**
 * The leaderboard: `/leaderboard` is today's reef, `/leaderboard/2026-12-02` an earlier
 * day's, `/leaderboard/all` the all-time board. The scores themselves are fetched in the
 * browser, so the page renders instantly even while the API wakes up.
 */
export const load: PageLoad = ({ params }) => {
	const today = todaysChallenge().date;
	const view = params.view ?? today;
	if (view === 'all') return { scope: 'all' as const, day: today, today };
	if (seedForDate(view) === null || view > today) error(404, 'No such day');
	return { scope: 'day' as const, day: view, today };
};
