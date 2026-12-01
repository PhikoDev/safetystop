/**
 * The dive model: a pure state machine stepped once per depth sample.
 * This file implements spec/RULES.md § Dive model line by line. The C# server replays
 * the same steps over a submitted dive log, so keep the operation order identical.
 */
import { RULES, SAMPLE_MS } from './constants';

export type AscentLevel = 'ok' | 'caution' | 'violation';
export type EndReason = 'surfaced' | 'outOfAir';

export interface DiveState {
	readonly tMs: number;
	readonly depthCm: number;
	readonly recentDepthsCm: readonly number[];
	readonly airBar: number;
	readonly maxDepthCm: number;
	readonly ascentRate: number;
	readonly ascentLevel: AscentLevel;
	readonly ascentViolations: number;
	readonly stopRequired: boolean;
	readonly stopElapsedMs: number;
	readonly stopCompleted: boolean;
	readonly endReason: EndReason | null;
}

export function createDive(firstDepthCm: number, initialAirBar = RULES.air.startBar): DiveState {
	assertDepth(firstDepthCm);
	return {
		tMs: 0,
		depthCm: firstDepthCm,
		recentDepthsCm: [firstDepthCm],
		airBar: initialAirBar,
		maxDepthCm: firstDepthCm,
		ascentRate: 0,
		ascentLevel: 'ok',
		ascentViolations: 0,
		stopRequired: false,
		stopElapsedMs: 0,
		stopCompleted: false,
		endReason: null
	};
}

/** Ambient pressure in bar at a depth in metres. */
export function pressureAt(depthM: number): number {
	return RULES.pressure.surfaceBar + RULES.pressure.barPerMetre * depthM;
}

/** Air drawn from the cylinder per game minute at a given depth (for HUD estimates). */
export function airUsePerMinute(depthM: number): number {
	return (RULES.air.sacLitresPerMinute / RULES.air.cylinderLitres) * pressureAt(depthM);
}

export function step(s: DiveState, depthCm: number): DiveState {
	if (s.endReason !== null) throw new Error('Cannot step a dive that has ended');
	assertDepth(depthCm);
	const dt = SAMPLE_MS;
	const { ascent, safetyStop, air, surface } = RULES;

	// 1. Time
	const tMs = s.tMs + dt;

	// 2. Air (trapezoid over the interval)
	const meanDepthM = (s.depthCm + depthCm) / 200;
	const pressureBar = pressureAt(meanDepthM);
	const usedBar = (air.sacLitresPerMinute / air.cylinderLitres) * pressureBar * (dt / 60000);
	let airBar = s.airBar - usedBar;

	// 3. Depth bookkeeping
	const recentDepthsCm = [...s.recentDepthsCm, depthCm].slice(-(ascent.windowSamples + 1));
	const maxDepthCm = Math.max(s.maxDepthCm, depthCm);

	// 4. Ascent rate over the window, m per game minute, positive = up
	const n = recentDepthsCm.length - 1;
	const ascentRate =
		n === 0 ? 0 : (recentDepthsCm[0] - recentDepthsCm[n]) / 100 / ((n * dt) / 60000);
	const ascentLevel: AscentLevel =
		ascentRate > ascent.violationMetresPerMinute
			? 'violation'
			: ascentRate > ascent.cautionMetresPerMinute
				? 'caution'
				: 'ok';
	const ascentViolations =
		s.ascentViolations + (ascentLevel === 'violation' && s.ascentLevel !== 'violation' ? 1 : 0);

	// 5. Safety stop
	const stopRequired = s.stopRequired || maxDepthCm >= safetyStop.requiredAfterMaxDepthCm;
	let { stopElapsedMs, stopCompleted } = s;
	if (
		stopRequired &&
		!stopCompleted &&
		depthCm >= safetyStop.minDepthCm &&
		depthCm <= safetyStop.maxDepthCm
	) {
		stopElapsedMs += dt;
		if (stopElapsedMs >= safetyStop.requiredGameMs) stopCompleted = true;
	}

	// 6. End
	let endReason: EndReason | null = null;
	if (airBar <= 0) {
		airBar = 0;
		endReason = 'outOfAir';
	} else if (depthCm <= surface.surfacedAtDepthCm) {
		endReason = 'surfaced';
	}

	return {
		tMs,
		depthCm,
		recentDepthsCm,
		airBar,
		maxDepthCm,
		ascentRate,
		ascentLevel,
		ascentViolations,
		stopRequired,
		stopElapsedMs,
		stopCompleted,
		endReason
	};
}

export function stopSkipped(s: DiveState): boolean {
	return s.endReason === 'surfaced' && s.stopRequired && !s.stopCompleted;
}

/** Whether the diver is currently inside the safety-stop depth band. */
export function inStopBand(depthCm: number): boolean {
	return depthCm >= RULES.safetyStop.minDepthCm && depthCm <= RULES.safetyStop.maxDepthCm;
}

function assertDepth(depthCm: number) {
	if (!Number.isInteger(depthCm) || depthCm < 0) {
		throw new RangeError(`Depth must be a non-negative integer in cm, got ${depthCm}`);
	}
}
