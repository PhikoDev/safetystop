import { Vector3 } from 'three';
import type { CreatureState } from '#lib/sim/scoring.ts';
import { approachSpeed, type Creature, type WorldContext } from './types';

/** Spawn-table prefixes of the reef's regulars (spec/constants.json spawns.residents). */
export type ResidentKind =
	| 'butterflyfish'
	| 'grouper'
	| 'barracuda'
	| 'moray'
	| 'crab'
	| 'clam'
	| 'anemone'
	| 'seastar'
	| 'urchin'
	| 'jellyfish';

export interface ResidentSpot {
	x: number;
	y: number;
	z: number;
	rotY: number;
}

interface Temper {
	/** How it reacts to a fast approach: swim off, retreat into cover, or not at all. */
	react: 'flee' | 'hide' | 'none';
	/** Approach speed (m/s) that counts as rushing it… */
	trigger: number;
	/** …within this distance (m). */
	radius: number;
	/** How long the reaction lasts after the diver backs off (s). */
	seconds: number;
	/** Height of the photo target above the anchor (m). */
	lift: number;
}

const TEMPERS: Record<ResidentKind, Temper> = {
	butterflyfish: { react: 'flee', trigger: 1.6, radius: 3.5, seconds: 4, lift: 0 },
	grouper: { react: 'flee', trigger: 1.5, radius: 4, seconds: 5, lift: 0 },
	barracuda: { react: 'flee', trigger: 1.8, radius: 5, seconds: 5, lift: 0 },
	moray: { react: 'hide', trigger: 1.0, radius: 3, seconds: 6, lift: 0.5 },
	crab: { react: 'flee', trigger: 1.2, radius: 2.5, seconds: 4, lift: 0.1 },
	clam: { react: 'hide', trigger: 0.8, radius: 2, seconds: 4, lift: 0.25 },
	anemone: { react: 'none', trigger: Infinity, radius: 0, seconds: 0, lift: 0.4 },
	seastar: { react: 'none', trigger: Infinity, radius: 0, seconds: 0, lift: 0.05 },
	urchin: { react: 'none', trigger: Infinity, radius: 0, seconds: 0, lift: 0.2 },
	jellyfish: { react: 'none', trigger: Infinity, radius: 0, seconds: 0, lift: 0 }
};

/**
 * A reef regular from the spawn table: lives at one spot all dive, with a simple
 * character. Fish circle or hover and dart off when charged; morays and clams retreat
 * into cover; the rest just stay put and let you take their picture.
 */
export class Resident implements Creature {
	readonly kind = 'resident';
	state: CreatureState = 'calm';
	present = true;
	readonly position = new Vector3();
	readonly heading = new Vector3(0, 0, 1);
	/** 0..1 how far it has retreated (moray into its hole, clam shut). */
	hideAmount = 0;
	readonly temper: Temper;
	readonly #home: Vector3;
	readonly #escape = new Vector3();
	readonly #subject = new Vector3();
	readonly #subjects = [this.#subject];
	#timer = 0;
	#away = 0;
	#t: number;

	constructor(
		readonly id: string,
		readonly speciesId: string,
		readonly resident: ResidentKind,
		readonly spot: ResidentSpot,
		phase: number
	) {
		this.temper = TEMPERS[resident];
		this.#home = new Vector3(spot.x, spot.y, spot.z);
		this.position.copy(this.#home);
		this.heading.set(Math.sin(spot.rotY), 0, Math.cos(spot.rotY));
		this.#t = phase;
		this.#updateSubject();
	}

	update(dt: number, ctx: WorldContext) {
		this.#t += dt;
		const { react, trigger, radius, seconds } = this.temper;
		const close = ctx.diverPosition.distanceTo(this.position) < radius;
		if (
			react !== 'none' &&
			close &&
			approachSpeed(ctx.diverPosition, ctx.diverVelocity, this.position) > trigger
		) {
			if (this.#timer === 0)
				this.#escape.subVectors(this.position, ctx.diverPosition).setY(0).normalize();
			this.#timer = seconds;
		}
		this.#timer = Math.max(0, this.#timer - dt);
		const reacting = this.#timer > 0;
		this.state = !reacting ? 'calm' : react === 'flee' ? 'fleeing' : 'hidden';
		const target = reacting && react === 'hide' ? 1 : 0;
		this.hideAmount += (target - this.hideAmount) * Math.min(1, (target ? 6 : 0.8) * dt);

		// Fleeing animals dart away from the diver, then drift home once it's calm again.
		const fleeTarget = this.state === 'fleeing' ? 1 : 0;
		this.#away += (fleeTarget - this.#away) * Math.min(1, (fleeTarget ? 2.5 : 0.3) * dt);
		const away = this.#away;
		const t = this.#t;
		const h = this.#home;
		switch (this.resident) {
			case 'butterflyfish': {
				// Slow circles around their coral head.
				const a = t * 0.22 + this.spot.rotY;
				this.position.set(
					h.x + Math.cos(a) * 1.6,
					h.y + Math.sin(t * 0.7) * 0.15,
					h.z + Math.sin(a) * 1.6
				);
				this.heading.set(-Math.sin(a), 0, Math.cos(a));
				break;
			}
			case 'grouper':
			case 'barracuda': {
				// Hanging in the water, slowly turning to look around.
				const yaw = this.spot.rotY + Math.sin(t * 0.15) * 0.6;
				this.position.copy(h);
				this.heading.set(Math.sin(yaw), 0, Math.cos(yaw));
				break;
			}
			case 'crab': {
				// Sideways scuttle back and forth along the sand.
				const s = Math.sin(t * 0.25) * 1.2;
				this.position.set(
					h.x + Math.cos(this.spot.rotY) * s,
					h.y,
					h.z - Math.sin(this.spot.rotY) * s
				);
				break;
			}
			case 'jellyfish': {
				// Pulsing upward, sinking back, drifting with the current.
				this.position.set(
					h.x + Math.sin(t * 0.05) * 2,
					h.y + Math.sin(t * 0.3) * 0.8,
					h.z + Math.cos(t * 0.04) * 2
				);
				break;
			}
			default:
				this.position.copy(h);
		}
		if (away > 0.01) {
			this.position.addScaledVector(this.#escape, away * 4).y += away * 1.2;
			if (this.state === 'fleeing') this.heading.copy(this.#escape);
		}
		this.#updateSubject();
	}

	#updateSubject() {
		this.#subject.copy(this.position).setY(this.position.y + this.temper.lift);
	}

	subjects() {
		return this.#subjects;
	}
}
