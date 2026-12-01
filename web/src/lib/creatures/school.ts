import { Vector3 } from 'three';
import { floorY } from '#lib/sim/terrain.ts';
import type { CreatureState } from '#lib/sim/scoring.ts';
import { approachSpeed, steer, type Creature, type WorldContext } from './types';

export interface SchoolLook {
	count: number;
	/** Fish length in metres (stylised: real chromis are ~8 cm and would be invisible). */
	size: number;
	/** Body shape: 'deep' (tall, laterally flat) or 'long' (torpedo). */
	model: 'deep' | 'long';
	/** The model's dark and light tones are remapped onto these colours. */
	palette: [dark: string, light: string];
	cruise: number;
}

export const SCHOOL_LOOKS: Record<string, SchoolLook> = {
	'blue-green-chromis': {
		count: 42,
		size: 0.18,
		model: 'deep',
		palette: ['#2f9a8f', '#9ff5e6'],
		cruise: 0.9
	},
	'bluestripe-snapper': {
		count: 30,
		size: 0.34,
		model: 'long',
		palette: ['#2a64d6', '#ffd43a'],
		cruise: 1.0
	},
	'bigeye-trevally': {
		count: 22,
		size: 0.6,
		model: 'deep',
		palette: ['#8d9ba8', '#eef4f7'],
		cruise: 1.3
	}
};

const FLEE_RADIUS = 5;
const PANIC_RADIUS = 1.6;
const FLEE_TRIGGER_SPEED = 2.0;
const FLEE_SECONDS = 5;

interface Fish {
	position: Vector3;
	velocity: Vector3;
	/** Slot in the school formation, relative to the centre. */
	offset: Vector3;
	phase: number;
}

/**
 * A school drifts around a home point; each fish steers toward its slot in a slowly
 * rotating formation. Charging in (fast and close) scatters the whole school.
 */
export class School implements Creature {
	readonly kind = 'school';
	state: CreatureState = 'calm';
	present = true;
	readonly look: SchoolLook;
	readonly fish: Fish[];
	readonly center = new Vector3();
	#fleeTimer = 0;
	#positions: Vector3[];
	readonly #desired = new Vector3();
	readonly #away = new Vector3();

	constructor(
		readonly id: string,
		readonly speciesId: string,
		readonly seed: number,
		readonly home: Vector3,
		rand: () => number
	) {
		this.look = SCHOOL_LOOKS[speciesId];
		const spread = 1.2 + this.look.size * 4;
		this.fish = Array.from({ length: this.look.count }, () => {
			const offset = new Vector3(rand() - 0.5, (rand() - 0.5) * 0.5, rand() - 0.5).multiplyScalar(
				spread * 2
			);
			return {
				position: home.clone().add(offset),
				velocity: new Vector3(),
				offset,
				phase: rand() * Math.PI * 2
			};
		});
		this.#positions = this.fish.map((f) => f.position);
		this.center.copy(home);
	}

	update(dt: number, ctx: WorldContext) {
		const t = ctx.time;
		const w = 0.07;
		this.center.set(
			this.home.x + Math.sin(t * w) * 9,
			this.home.y + Math.sin(t * w * 1.3) * 0.8,
			this.home.z + Math.cos(t * w) * 7
		);

		const dist = ctx.diverPosition.distanceTo(this.center);
		const charging =
			approachSpeed(ctx.diverPosition, ctx.diverVelocity, this.center) > FLEE_TRIGGER_SPEED;
		if ((dist < FLEE_RADIUS && charging) || dist < PANIC_RADIUS) {
			this.#fleeTimer = FLEE_SECONDS;
		}
		this.#fleeTimer = Math.max(0, this.#fleeTimer - dt);
		this.state = this.#fleeTimer > 0 ? 'fleeing' : 'calm';

		const cos = Math.cos(t * 0.15);
		const sin = Math.sin(t * 0.15);
		for (const f of this.fish) {
			if (this.state === 'fleeing') {
				this.#away.subVectors(f.position, ctx.diverPosition).setY(0).normalize();
				this.#desired.copy(this.#away).multiplyScalar(this.look.cruise * 3);
				steer(f.velocity, this.#desired, 3, this.look.cruise * 3, dt);
			} else {
				// Formation slot rotated about the centre, so the school mills around.
				const ox = f.offset.x * cos - f.offset.z * sin;
				const oz = f.offset.x * sin + f.offset.z * cos;
				this.#desired
					.set(this.center.x + ox, this.center.y + f.offset.y, this.center.z + oz)
					.sub(f.position)
					.multiplyScalar(0.8);
				steer(f.velocity, this.#desired, 1.5, this.look.cruise, dt);
			}
			f.position.addScaledVector(f.velocity, dt);
			const floor = floorY(this.seed, f.position.x, f.position.z) + 0.6;
			if (f.position.y < floor) f.position.y = floor;
			if (f.position.y > -1) f.position.y = -1;
		}
	}

	subjects() {
		return this.#positions;
	}
}
