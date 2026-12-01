import { Vector3 } from 'three';
import type { CreatureState } from '#lib/sim/scoring.ts';
import { approachSpeed, type Creature, type WorldContext } from './types';

/** Rushing in faster than this (m/s) within SHY_RADIUS makes the octopus hide. */
export const OCTOPUS_SHY_SPEED = 1.0;
export const OCTOPUS_SHY_RADIUS = 6;
const HIDE_SECONDS = 8;
/** While the diver hovers this close, the octopus stays hidden. */
const LURK_RADIUS = 2.5;

/**
 * Sits beside a rock. A slow, patient approach keeps it calm; a fast approach makes it
 * flatten into the rock and match its colour, and a hidden octopus scores nothing.
 */
export class Octopus implements Creature {
	readonly kind = 'octopus';
	state: CreatureState = 'calm';
	present = true;
	/** 0 = fully out, 1 = fully hidden; eased for rendering. */
	hideAmount = 0;
	#hideTimer = 0;
	readonly #subjects: Vector3[];

	constructor(
		readonly id: string,
		readonly speciesId: string,
		readonly position: Vector3,
		/** Unit vector pointing from the rock toward the octopus. */
		readonly facing: Vector3,
		readonly rockColor: string
	) {
		this.#subjects = [position.clone().setY(position.y + 0.3)];
	}

	update(dt: number, ctx: WorldContext) {
		const dist = ctx.diverPosition.distanceTo(this.position);
		const rushing =
			approachSpeed(ctx.diverPosition, ctx.diverVelocity, this.position) > OCTOPUS_SHY_SPEED;

		if (dist < OCTOPUS_SHY_RADIUS && rushing) this.#hideTimer = HIDE_SECONDS;
		else if (this.#hideTimer > 0 && dist < LURK_RADIUS) {
			this.#hideTimer = Math.max(this.#hideTimer, 3);
		}
		this.#hideTimer = Math.max(0, this.#hideTimer - dt);
		this.state = this.#hideTimer > 0 ? 'hidden' : 'calm';

		// Hiding is near-instant (a fraction of a second); emerging is slow and cautious.
		const target = this.state === 'hidden' ? 1 : 0;
		const rate = target > this.hideAmount ? 8 : 0.7;
		this.hideAmount += (target - this.hideAmount) * Math.min(1, rate * dt);
	}

	subjects() {
		return this.#subjects;
	}
}
