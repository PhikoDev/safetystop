import { Vector3 } from 'three';
import { RULES } from '#lib/sim/constants.ts';
import type { CreatureState } from '#lib/sim/scoring.ts';
import { approachSpeed, type Creature, type CreatureKind, type WorldContext } from './types';

const FLEE_RADIUS = 4.5;
const FLEE_TRIGGER_SPEED = 1.8;
const FLEE_SECONDS = 4;

/**
 * The shark doesn't flee. Inside `SHARK_WARN_M` it eases away from the diver (so it never
 * swims into someone holding still) and the HUD warns; a diver who chases it inside
 * `SHARK_BITE_M` gets bitten, which ends the dive. The ideal photo range (4 m) is right at
 * the edge of the warning zone: the best shot means getting close without crowding it.
 */
export const SHARK_WARN_M = 4;
export const SHARK_BITE_M = 1.6;

export type SharkThreat = 'none' | 'warning' | 'bite';

export function sharkThreat(distanceM: number): SharkThreat {
	return distanceM < SHARK_BITE_M ? 'bite' : distanceM < SHARK_WARN_M ? 'warning' : 'none';
}

interface Pass {
	from: Vector3;
	to: Vector3;
	startMs: number;
	durationMs: number;
}

/**
 * Rays glide past on a straight, gently undulating line that is planned relative to
 * the diver when the pass begins, so the player actually gets to see them. A fast
 * approach makes them bank away (fleeing photos don't count).
 *
 * Manta and shark: appear during the seed's spawn windows (game time).
 * Eagle ray: one pass once the safety-stop timer reaches the bonus threshold.
 */
export class Ray implements Creature {
	state: CreatureState = 'calm';
	present = false;
	readonly position = new Vector3();
	readonly heading = new Vector3(0, 0, 1);
	/** Sideways escape offset that builds up while fleeing. */
	readonly #veer = new Vector3();
	#pass: Pass | null = null;
	#done = new Set<number>();
	#fleeTimer = 0;
	readonly #subjects: Vector3[] = [this.position];
	readonly #tmp = new Vector3();

	constructor(
		readonly id: string,
		readonly speciesId: string,
		readonly kind: Extract<CreatureKind, 'manta' | 'eagleRay' | 'shark'>,
		readonly windows: readonly [number, number][],
		readonly rand: () => number,
		/** Seabed height at (x, z): the shark swims low and must stay above it. */
		readonly floorAt: (x: number, z: number) => number = () => -Infinity
	) {}

	update(dt: number, ctx: WorldContext) {
		if (!this.#pass) this.#maybeStartPass(ctx);
		const pass = this.#pass;
		if (!pass) {
			this.present = false;
			this.distanceToDiver = Infinity;
			return;
		}

		const p = (ctx.gameMs - pass.startMs) / pass.durationMs;
		if (p >= 1) {
			this.#pass = null;
			this.present = false;
			this.#veer.set(0, 0, 0);
			this.distanceToDiver = Infinity;
			return;
		}
		this.present = true;

		this.heading.subVectors(pass.to, pass.from).normalize();
		this.position.lerpVectors(pass.from, pass.to, p);
		this.position.y += Math.sin(p * Math.PI * 3) * 0.6;

		if (this.kind === 'shark') {
			this.#keepDistance(dt, ctx);
			return;
		}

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
			this.#tmp.subVectors(this.position, ctx.diverPosition).setY(0.5).normalize();
			this.#veer.addScaledVector(this.#tmp, dt * 2.5);
		}
		this.position.add(this.#veer);
		this.position.y = Math.min(-1.5, this.position.y);
	}

	/** Distance from the diver right now (Infinity while the shark isn't around). */
	distanceToDiver = Infinity;

	/** Shark: ease away from a diver inside the warning zone, never into them. */
	#keepDistance(dt: number, ctx: WorldContext) {
		this.position.add(this.#veer);
		const d = ctx.diverPosition.distanceTo(this.position);
		if (d < SHARK_WARN_M) {
			// Swerve sideways (perpendicular to its course), harder the closer the diver is;
			// pushing straight back would just stall it in front of them.
			this.#tmp.subVectors(this.position, ctx.diverPosition).setY(0);
			this.#tmp.addScaledVector(this.heading, -this.#tmp.dot(this.heading));
			if (this.#tmp.lengthSq() < 1e-4) this.#tmp.set(-this.heading.z, 0, this.heading.x);
			this.#veer.addScaledVector(this.#tmp.normalize(), dt * 5 * (1 - d / SHARK_WARN_M));
		}
		const floor = this.floorAt(this.position.x, this.position.z) + 1.2;
		this.position.y = Math.max(floor, Math.min(-3, this.position.y));
		this.distanceToDiver = ctx.diverPosition.distanceTo(this.position);
	}

	#maybeStartPass(ctx: WorldContext) {
		if (this.kind === 'manta' || this.kind === 'shark') {
			const i = this.windows.findIndex(([s, e]) => ctx.gameMs >= s && ctx.gameMs < e);
			if (i < 0 || this.#done.has(i)) return;
			this.#done.add(i);
			const [start, end] = this.windows[i];
			// The shark patrols a little closer than the manta and well below the diver.
			if (this.kind === 'shark') this.#plan(ctx, start, end - start, 24, 6, -3);
			else this.#plan(ctx, start, end - start, 32, 8, 0);
		} else {
			if (this.#done.size > 0 || !ctx.stopActive) return;
			if (ctx.stopElapsedMs < RULES.spawns.bonusAfterStopElapsedMs) return;
			this.#done.add(0);
			// ~20 real seconds at 1:6; passes below the diver at the stop. The server allows
			// eagle-ray photos for exactly this long (RULES.md § Dive-log validation).
			this.#plan(ctx, ctx.gameMs, RULES.spawns.eagleRayPassMs, 16, 6, -1.8);
		}
	}

	/** Straight pass from one side of the diver to the other, offset sideways. */
	#plan(
		ctx: WorldContext,
		startMs: number,
		durationMs: number,
		half: number,
		side: number,
		dy: number
	) {
		const angle = this.rand() * Math.PI * 2;
		const dir = new Vector3(Math.cos(angle), 0, Math.sin(angle));
		const lateral = new Vector3(-dir.z, 0, dir.x).multiplyScalar(
			side * (this.rand() < 0.5 ? -1 : 1)
		);
		const base = ctx.diverPosition.clone().add(lateral);
		// Sharks keep to deeper water than the rays.
		base.y = Math.min(this.kind === 'shark' ? -4 : -2, ctx.diverPosition.y + dy);
		this.#pass = {
			from: base.clone().addScaledVector(dir, -half),
			to: base.clone().addScaledVector(dir, half),
			startMs,
			durationMs
		};
	}

	subjects() {
		return this.#subjects;
	}
}
