/**
 * Photo and dive scoring (spec/RULES.md § Photo scoring, § Dive score).
 * Integer-only arithmetic, so the C# server reproduces every point exactly.
 */
import { RULES } from './constants';
import type { DiveState } from './dive';
import { species } from './species';

export type CreatureState = 'calm' | 'fleeing' | 'hidden';

export interface PhotoEvent {
	/** Game-ms since dive start. */
	tMs: number;
	instanceId: string;
	speciesId: string;
	distanceCm: number;
	/** round(1000 × max(|ndcX|, |ndcY|)); 0 = dead centre, 1000 = frame edge. */
	centerOffsetPermille: number;
	state: CreatureState;
}

export interface PhotoGrade {
	points: number;
	distancePct: number;
	framingPct: number;
}

export function gradePhoto(e: PhotoEvent): PhotoGrade {
	const ph = RULES.photo;
	if (e.state !== 'calm') return { points: 0, distancePct: 0, framingPct: 0 };

	const d = e.distanceCm;
	const distancePct =
		d < ph.tooCloseCm
			? ph.tooClosePct
			: d <= ph.idealMaxCm
				? 100
				: d <= ph.maxCm
					? 100 -
						Math.trunc(((d - ph.idealMaxCm) * (100 - ph.farMinPct)) / (ph.maxCm - ph.idealMaxCm))
					: 0;

	const o = e.centerOffsetPermille;
	const framingPct =
		o <= ph.centeredPermille
			? 100
			: o <= ph.goodFramingPermille
				? ph.goodFramingPct
				: ph.poorFramingPct;

	const points = Math.trunc((species(e.speciesId).points * distancePct * framingPct) / 10000);
	return { points, distancePct, framingPct };
}

export type DiveOutcome = Pick<
	DiveState,
	'endReason' | 'ascentViolations' | 'stopRequired' | 'stopCompleted'
>;

export interface ScoreBreakdown {
	photos: { points: number; accepted: boolean }[];
	photoTotal: number;
	ascentPenalty: number;
	stopAdjustment: number;
	outOfAirPenalty: number;
	total: number;
}

export function scoreDive(photos: readonly PhotoEvent[], dive: DiveOutcome): ScoreBreakdown {
	const sc = RULES.score;
	const perPhoto: ScoreBreakdown['photos'] = [];
	const best = new Map<string, number>();
	let lastAcceptedT: number | null = null;

	for (const e of photos) {
		const accepted = lastAcceptedT === null || e.tMs - lastAcceptedT >= RULES.photo.recycleGameMs;
		const { points } = gradePhoto(e);
		perPhoto.push({ points, accepted });
		if (accepted) {
			lastAcceptedT = e.tMs;
			best.set(e.instanceId, Math.max(best.get(e.instanceId) ?? 0, points));
		}
	}

	const photoTotal = [...best.values()].reduce((a, b) => a + b, 0);
	const ascentPenalty = sc.ascentViolationPenalty * dive.ascentViolations;
	const stopAdjustment =
		dive.endReason === 'surfaced' && dive.stopCompleted
			? sc.stopCompletedBonus
			: dive.endReason === 'surfaced' && dive.stopRequired
				? -sc.stopSkippedPenalty
				: 0;
	const subtotal = Math.max(0, photoTotal - ascentPenalty + stopAdjustment);
	const total =
		dive.endReason === 'outOfAir' ? Math.trunc(subtotal / sc.outOfAirDivisor) : subtotal;

	return {
		photos: perPhoto,
		photoTotal,
		ascentPenalty,
		stopAdjustment,
		outOfAirPenalty: subtotal - total,
		total
	};
}
