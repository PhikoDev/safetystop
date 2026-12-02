import { Vector3 } from 'three';
import type { CreatureState } from '#lib/sim/scoring.ts';

/** What creatures know about the world each frame. */
export interface WorldContext {
	diverPosition: Vector3;
	diverVelocity: Vector3;
	/** Game-ms since dive start (spawn windows are in game time). */
	gameMs: number;
	/** Diver is inside the stop band with a required, unfinished stop. */
	stopActive: boolean;
	stopElapsedMs: number;
	/** Real seconds since the page started, for animation phases. */
	time: number;
}

export type CreatureKind =
	'school' | 'turtle' | 'octopus' | 'manta' | 'eagleRay' | 'shark' | 'resident';

export interface Creature {
	readonly id: string;
	readonly speciesId: string;
	readonly kind: CreatureKind;
	state: CreatureState;
	/** False while off-stage: manta outside its window, eagle ray outside the stop. */
	present: boolean;
	update(dt: number, ctx: WorldContext): void;
	/** World positions a photo can target: one per animal, every fish in a school. */
	subjects(): readonly Vector3[];
}

const toCreature = new Vector3();

/**
 * Speed at which the diver closes in on a point (m/s, negative = moving away). This is
 * what shy animals react to: a fast approach, not mere proximity.
 */
export function approachSpeed(diverPos: Vector3, diverVel: Vector3, target: Vector3): number {
	toCreature.subVectors(target, diverPos);
	const len = toCreature.length();
	return len < 1e-6 ? diverVel.length() : diverVel.dot(toCreature) / len;
}

/** Steering helper: move velocity toward `desired` at `accel` m/s², capped at `maxSpeed`. */
export function steer(
	velocity: Vector3,
	desired: Vector3,
	accel: number,
	maxSpeed: number,
	dt: number
) {
	velocity.lerp(desired, Math.min(1, accel * dt));
	if (velocity.lengthSq() > maxSpeed * maxSpeed) velocity.setLength(maxSpeed);
}
