/**
 * Typed client for the Safety Stop API. The game never needs it to play; it's only used
 * to log a finished dive and show the leaderboard, so every call degrades to an
 * "offline" result instead of throwing.
 */
import { PUBLIC_API_URL } from '$app/env/public';
import type { DiveLog } from '#lib/sim/divelog.ts';

const API_URL = (
	PUBLIC_API_URL ||
	(import.meta.env.DEV ? 'http://localhost:5080' : 'https://api.safetystop.phiko.dev')
).replace(/\/$/, '');

export interface ScoreDetails {
	photoTotal: number;
	ascentPenalty: number;
	stopAdjustment: number;
	logbookBonus: number;
	outOfAirPenalty: number;
}

export interface DiveAccepted {
	id: string;
	score: number;
	breakdown: ScoreDetails;
	rank: number;
	divers: number;
}

export interface ValidationError {
	code: string;
	at?: number;
}

export interface LeaderboardEntry {
	rank: number;
	handle: string;
	score: number;
	seed: number;
	diveId: string;
	createdAt: string;
}

export interface Leaderboard {
	seed: number | null;
	challenge: string | null;
	entries: LeaderboardEntry[];
}

export type SubmitResult =
	| { kind: 'accepted'; dive: DiveAccepted }
	| { kind: 'rejected'; errors: ValidationError[] }
	| { kind: 'offline'; status?: number };

export async function submitDive(
	log: DiveLog,
	fetchFn: typeof fetch = fetch
): Promise<SubmitResult> {
	try {
		const res = await fetchFn(`${API_URL}/dives`, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(log)
		});
		if (res.status === 201) return { kind: 'accepted', dive: (await res.json()) as DiveAccepted };
		if (res.status === 422) {
			const problem = (await res.json()) as { errors?: ValidationError[] };
			return { kind: 'rejected', errors: problem.errors ?? [] };
		}
		return { kind: 'offline', status: res.status };
	} catch {
		return { kind: 'offline' };
	}
}

/** A reef's board, a daily challenge's board (`challenge` wins), or the global one. */
export async function fetchLeaderboard(
	scope: { seed?: number; challenge?: string | null },
	limit = 10,
	fetchFn: typeof fetch = fetch
): Promise<Leaderboard | null> {
	const query = new URLSearchParams({ limit: String(limit) });
	if (scope.challenge) query.set('challenge', scope.challenge);
	else if (scope.seed !== undefined) query.set('seed', String(scope.seed));
	try {
		const res = await fetchFn(`${API_URL}/leaderboard?${query}`);
		return res.ok ? ((await res.json()) as Leaderboard) : null;
	} catch {
		return null;
	}
}
