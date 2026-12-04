/**
 * The dive profile: the dive replayed sample by sample (the same `step` the score uses),
 * plus short lessons tied to moments in it, the way a real dive computer's logbook shows
 * a dive afterwards. Presentation only: nothing here changes a score.
 */
import { RULES, SAMPLE_MS } from './constants';
import { createDive, pressureAt, step, type AscentLevel, type DiveState } from './dive';

export interface ProfilePoint {
	tMs: number;
	depthM: number;
	airBar: number;
	/** Ascent rate in m per game minute, positive = up. */
	rate: number;
	level: AscentLevel;
	/** Whether the safety-stop timer ran during this sample. */
	stopping: boolean;
}

export interface AscentEpisode {
	startMs: number;
	endMs: number;
	level: Exclude<AscentLevel, 'ok'>;
	peakRate: number;
	/** Depth where the rate peaked. */
	depthM: number;
	peakMs: number;
}

export type LessonTone = 'good' | 'warning' | 'critical' | 'info';

export interface Lesson {
	id: string;
	tone: LessonTone;
	title: string;
	body: string;
	/** The moment it refers to, pinned on the chart. */
	tMs?: number;
}

export interface DiveProfile {
	points: ProfilePoint[];
	episodes: AscentEpisode[];
	/** Spans when the stop timer ran. */
	stops: { startMs: number; endMs: number }[];
	deepest: { tMs: number; depthM: number };
	final: DiveState;
	lessons: Lesson[];
}

const { ascent, safetyStop, air } = RULES;
const m = (cm: number) => cm / 100;
const round1 = (n: number) => Math.round(n * 10) / 10;

export function diveProfile(samplesCm: readonly number[]): DiveProfile | null {
	if (samplesCm.length < 2) return null;
	let s = createDive(samplesCm[0]);
	const points: ProfilePoint[] = [
		{ tMs: 0, depthM: m(s.depthCm), airBar: s.airBar, rate: 0, level: 'ok', stopping: false }
	];
	for (const depthCm of samplesCm.slice(1)) {
		const prevStop = s.stopElapsedMs;
		s = step(s, depthCm);
		points.push({
			tMs: s.tMs,
			depthM: m(depthCm),
			airBar: s.airBar,
			rate: s.ascentRate,
			level: s.ascentLevel,
			stopping: s.stopElapsedMs > prevStop
		});
		if (s.endReason) break;
	}

	// Runs of caution/violation samples; a run is a violation if any sample in it was.
	const episodes: AscentEpisode[] = [];
	let run: AscentEpisode | null = null;
	for (const p of points) {
		if (p.level === 'ok') {
			run = null;
			continue;
		}
		if (!run) {
			run = {
				startMs: p.tMs - SAMPLE_MS,
				endMs: p.tMs,
				level: p.level,
				peakRate: p.rate,
				depthM: p.depthM,
				peakMs: p.tMs
			};
			episodes.push(run);
		}
		run.endMs = p.tMs;
		if (p.level === 'violation') run.level = 'violation';
		if (p.rate > run.peakRate) {
			run.peakRate = p.rate;
			run.depthM = p.depthM;
			run.peakMs = p.tMs;
		}
	}

	const stops: { startMs: number; endMs: number }[] = [];
	for (const p of points) {
		const last = stops.at(-1);
		if (!p.stopping) continue;
		if (last && last.endMs === p.tMs - SAMPLE_MS) last.endMs = p.tMs;
		else stops.push({ startMs: p.tMs - SAMPLE_MS, endMs: p.tMs });
	}

	const deepestPoint = points.reduce((a, b) => (b.depthM > a.depthM ? b : a));
	const deepest = { tMs: deepestPoint.tMs, depthM: deepestPoint.depthM };
	return {
		points,
		episodes,
		stops,
		deepest,
		final: s,
		lessons: lessons(points, episodes, deepest, s)
	};
}

function lessons(
	points: ProfilePoint[],
	episodes: AscentEpisode[],
	deepest: { tMs: number; depthM: number },
	final: DiveState
): Lesson[] {
	const out: Lesson[] = [];
	const caution = ascent.cautionMetresPerMinute;
	const violation = ascent.violationMetresPerMinute;
	const stopDepth = `${m(safetyStop.minDepthCm)}–${m(safetyStop.maxDepthCm)} m`;
	const stopMinutes = safetyStop.requiredGameMs / 60000;

	// Pressure and air: why the cylinder emptied faster at depth.
	if (deepest.depthM >= 5) {
		const p = pressureAt(deepest.depthM);
		out.push({
			id: 'pressure',
			tone: 'info',
			title: `Deepest point: ${round1(deepest.depthM)} m, ${round1(p)} bar`,
			body: `Every 10 m of water adds 1 bar of pressure. At ${round1(deepest.depthM)} m each breath has to be ${round1(p)}× denser to fill your lungs, so your cylinder emptied ${round1(p)}× as fast as at the surface.`,
			tMs: deepest.tMs
		});
	}

	// Ascents: the worst few, worst first, then pinned in time order.
	const worst = [...episodes]
		.sort((a, b) =>
			a.level === b.level ? b.peakRate - a.peakRate : a.level === 'violation' ? -1 : 1
		)
		.slice(0, 3);
	for (const e of worst) {
		const rate = Math.round(e.peakRate);
		const at = round1(e.depthM);
		out.push(
			e.level === 'violation'
				? {
						id: `ascent-${e.peakMs}`,
						tone: 'critical',
						title: `Too fast: ${rate} m/min at ${at} m`,
						body: `Nitrogen from your breathing gas dissolves into your body at depth. Rise too fast and the falling pressure lets it form bubbles, like opening a shaken bottle: that's decompression sickness. Above ${violation} m/min the game counts a violation; dive computers ask for ${caution} m/min or slower.`,
						tMs: e.peakMs
					}
				: {
						id: `ascent-${e.peakMs}`,
						tone: 'warning',
						title: `A little quick: ${rate} m/min at ${at} m`,
						body: `Your computer warns above ${caution} m/min, about a metre every 7 seconds. A slow, steady ascent gives your body time to breathe off the extra nitrogen.`,
						tMs: e.peakMs
					}
		);
	}
	if (!episodes.length && final.endReason === 'surfaced' && deepest.depthM >= 5) {
		out.push({
			id: 'ascent-ok',
			tone: 'good',
			title: `Every ascent under ${caution} m/min`,
			body: 'Slow and steady all the way up: exactly what a dive computer wants to see.'
		});
	}

	// The safety stop.
	if (final.stopCompleted) {
		// Pinned where the timer last ran, i.e. where the stop was completed.
		const done = points.findLast((p) => p.stopping)!;
		out.push({
			id: 'stop',
			tone: 'good',
			title: `Safety stop done: ${stopMinutes} minutes at ${stopDepth}`,
			body: 'The biggest change in pressure is in the last 10 m: from 2 bar to 1, it halves. A few calm minutes at 5 m let your body release nitrogen before that last stretch.',
			tMs: done.tMs
		});
	} else if (final.endReason === 'surfaced' && final.stopRequired) {
		out.push({
			id: 'stop',
			tone: 'critical',
			title: 'Safety stop skipped',
			body: `After a dive deeper than ${m(safetyStop.requiredAfterMaxDepthCm)} m, hold ${stopMinutes} minutes at ${stopDepth} on the way up. The last 10 m halve the pressure, so it's where nitrogen comes out fastest.`,
			tMs: final.tMs
		});
	} else if (final.endReason === 'surfaced' && !final.stopRequired) {
		out.push({
			id: 'stop',
			tone: 'info',
			title: 'No safety stop needed',
			body: `You stayed shallower than ${m(safetyStop.requiredAfterMaxDepthCm)} m, so your body took up little nitrogen. Go deeper and the stop becomes part of the dive.`
		});
	}

	// Air: the reserve.
	if (final.endReason === 'outOfAir') {
		out.push({
			id: 'air',
			tone: 'critical',
			title: `Out of air at ${round1(m(final.depthCm))} m`,
			body: `Real divers turn the dive so they surface with at least ${air.reserveBar} bar left: a reserve for a slow ascent, the stop, and anything unexpected. Watch the air line: it falls faster the deeper you are.`,
			tMs: final.tMs
		});
	} else if (final.endReason === 'surfaced') {
		const left = Math.round(final.airBar);
		out.push(
			left < air.reserveBar
				? {
						id: 'air',
						tone: 'warning',
						title: `Surfaced with ${left} bar, below the reserve`,
						body: `Divers plan to be back at the surface with ${air.reserveBar} bar, a reserve for a slow ascent, the stop and the unexpected. Start up earlier next time.`,
						tMs: final.tMs
					}
				: {
						id: 'air',
						tone: 'good',
						title: `Surfaced with ${left} bar`,
						body: `Above the ${air.reserveBar} bar reserve real divers keep for the way up.`
					}
		);
	}

	// Profile shape: deepest part first.
	const share = final.tMs ? deepest.tMs / final.tMs : 0;
	if (deepest.depthM >= 10 && share > 0.66) {
		out.push({
			id: 'shape',
			tone: 'warning',
			title: 'Deepest part late in the dive',
			body: 'Divers plan the deepest part first and work their way shallower. Going deep at the end adds nitrogen just before the ascent.',
			tMs: deepest.tMs
		});
	}

	// Pinned lessons in time order (numbered on the chart), the general ones after.
	const pinned = out.filter((l) => l.tMs !== undefined).sort((a, b) => a.tMs! - b.tMs!);
	return [...pinned, ...out.filter((l) => l.tMs === undefined)];
}
