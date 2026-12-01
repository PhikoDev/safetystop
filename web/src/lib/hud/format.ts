import { airUsePerMinute } from '#lib/sim/dive.ts';
import { RULES } from '#lib/sim/constants.ts';

/** Game-ms → "m:ss". */
export function formatClock(ms: number): string {
	const total = Math.max(0, Math.floor(ms / 1000));
	return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

/**
 * Gas time remaining: game minutes until the reserve at the current depth, the way
 * air-integrated dive computers show it. Never negative.
 */
export function gasTimeRemainingMin(airBar: number, depthM: number): number {
	return Math.max(0, Math.floor((airBar - RULES.air.reserveBar) / airUsePerMinute(depthM)));
}

export type AirLevel = 'ok' | 'reserve' | 'critical';

export function airLevel(airBar: number): AirLevel {
	if (airBar <= RULES.air.reserveBar / 2) return 'critical';
	if (airBar <= RULES.air.reserveBar) return 'reserve';
	return 'ok';
}
