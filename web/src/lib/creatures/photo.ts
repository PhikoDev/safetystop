import { Vector3, type Camera } from 'three';
import { RULES } from '#lib/sim/constants.ts';
import { gradePhoto, type CreatureState, type PhotoGrade } from '#lib/sim/scoring.ts';
import type { Creature } from './types';

/** Beyond this the subject is lost in the blue (and the server rejects the photo). */
export const MAX_SHOT_DISTANCE_M = RULES.validation.maxSubjectDistanceCm / 100;

export interface ShotCandidate {
	creature: Creature;
	distanceCm: number;
	centerOffsetPermille: number;
	state: CreatureState;
	grade: PhotoGrade;
}

const ndc = new Vector3();
const inCamera = new Vector3();

/**
 * Picks the subject a photo taken right now would be credited to: among every visible
 * animal in frame and in range, the one that scores best (ties → the most centred).
 * Each school counts as one subject, credited via its best-placed fish.
 */
export function evaluateShot(camera: Camera, creatures: readonly Creature[]): ShotCandidate | null {
	let best: ShotCandidate | null = null;
	// The diver moved the camera this frame; refresh matrixWorld(Inverse) before projecting.
	camera.updateMatrixWorld();

	for (const creature of creatures) {
		if (!creature.present) continue;
		for (const subject of creature.subjects()) {
			// Behind the lens? (camera looks down its local -Z)
			inCamera.copy(subject).applyMatrix4(camera.matrixWorldInverse);
			if (inCamera.z >= 0) continue;

			const distanceM = subject.distanceTo(camera.position);
			if (distanceM > MAX_SHOT_DISTANCE_M) continue;

			ndc.copy(subject).project(camera);
			const edge = Math.max(Math.abs(ndc.x), Math.abs(ndc.y));
			if (edge > 1) continue;

			const candidate: ShotCandidate = {
				creature,
				distanceCm: Math.round(distanceM * 100),
				centerOffsetPermille: Math.round(edge * 1000),
				state: creature.state,
				grade: { points: 0, distancePct: 0, framingPct: 0 }
			};
			candidate.grade = gradePhoto({
				tMs: 0,
				instanceId: creature.id,
				speciesId: creature.speciesId,
				distanceCm: candidate.distanceCm,
				centerOffsetPermille: candidate.centerOffsetPermille,
				state: candidate.state
			});
			if (
				!best ||
				candidate.grade.points > best.grade.points ||
				(candidate.grade.points === best.grade.points &&
					candidate.centerOffsetPermille < best.centerOffsetPermille)
			) {
				best = candidate;
			}
		}
	}
	return best;
}
