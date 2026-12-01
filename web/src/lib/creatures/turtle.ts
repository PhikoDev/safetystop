import { Vector3 } from 'three';
import { floorY } from '#lib/sim/terrain.ts';
import type { CreatureState } from '#lib/sim/scoring.ts';
import { approachSpeed, steer, type Creature, type WorldContext } from './types';

const CRUISE = 0.55;
const FLEE_SPEED = 2.2;
const FLEE_RADIUS = 3;
const FLEE_TRIGGER_SPEED = 1.4;
const FLEE_SECONDS = 6;

/**
 * Drifts along a lazy figure-eight above the reef. Unbothered by divers unless one
 * rushes it at close range, then it powers away with a few strong flipper strokes.
 */
export class Turtle implements Creature {
	readonly kind = 'turtle';
	state: CreatureState = 'calm';
	present = true;
	readonly position: Vector3;
	readonly velocity = new Vector3();
	readonly heading = new Vector3(0, 0, 1);
	#pathT: number;
	#fleeTimer = 0;
	readonly #target = new Vector3();
	readonly #desired = new Vector3();
	readonly #subjects: Vector3[];

	constructor(
		readonly id: string,
		readonly speciesId: string,
		readonly seed: number,
		readonly home: Vector3,
		phase: number
	) {
		this.#pathT = phase;
		this.position = home.clone();
		this.#subjects = [this.position];
	}

	update(dt: number, ctx: WorldContext) {
		const close = ctx.diverPosition.distanceTo(this.position) < FLEE_RADIUS;
		if (
			close &&
			approachSpeed(ctx.diverPosition, ctx.diverVelocity, this.position) > FLEE_TRIGGER_SPEED
		) {
			this.#fleeTimer = FLEE_SECONDS;
		}
		this.#fleeTimer = Math.max(0, this.#fleeTimer - dt);
		this.state = this.#fleeTimer > 0 ? 'fleeing' : 'calm';

		if (this.state === 'fleeing') {
			this.#desired
				.subVectors(this.position, ctx.diverPosition)
				.normalize()
				.multiplyScalar(FLEE_SPEED);
			steer(this.velocity, this.#desired, 2, FLEE_SPEED, dt);
		} else {
			// Lemniscate of Gerono around home; the target leads the turtle along it.
			this.#pathT += dt * 0.035;
			const s = this.#pathT;
			this.#target.set(
				this.home.x + Math.sin(s) * 16,
				this.home.y + Math.sin(s * 0.7) * 1.2,
				this.home.z + Math.sin(s) * Math.cos(s) * 12
			);
			this.#desired.subVectors(this.#target, this.position);
			if (this.#desired.lengthSq() > 1e-6) this.#desired.setLength(CRUISE);
			steer(this.velocity, this.#desired, 0.6, CRUISE, dt);
		}

		this.position.addScaledVector(this.velocity, dt);
		const floor = floorY(this.seed, this.position.x, this.position.z) + 1.5;
		this.position.y = Math.min(-1.5, Math.max(floor, this.position.y));
		if (this.velocity.lengthSq() > 1e-4) {
			this.heading.lerp(this.#desired.copy(this.velocity).normalize(), Math.min(1, dt * 2));
		}
	}

	subjects() {
		return this.#subjects;
	}
}
