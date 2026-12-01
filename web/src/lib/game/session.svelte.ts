import { createDive, step, type DiveState } from '#lib/sim/dive.ts';
import { GAME_MS_PER_REAL_MS, SAMPLE_MS } from '#lib/sim/constants.ts';

export type SessionStatus = 'ready' | 'diving' | 'paused' | 'ended';

/** Longest frame we simulate; a backgrounded tab must not fast-forward the dive. */
const MAX_FRAME_REAL_S = 0.1;

export const START_DEPTH_M = 3;

/**
 * Bridges the per-frame world (variable dt, float depth) and the dive model
 * (fixed samples, integer cm). Owns the dive log that Phase 4 submits to the API.
 *
 * Reactive fields use Svelte 5 runes in a class, so the HUD (outside the Threlte
 * canvas) and the scene (inside it) share one instance without a store.
 */
export class DiveSession {
	status = $state<SessionStatus>('ready');
	/** Model state; replaced wholesale on every sample, hence `$state.raw`. */
	dive = $state.raw<DiveState>(createDive(Math.round(START_DEPTH_M * 100)));
	/** Continuous depth for display; the model only sees sampled, rounded values. */
	liveDepthM = $state(START_DEPTH_M);
	/** Game-ms including the partial sample in progress, for a smooth clock. */
	displayTimeMs = $state(0);

	readonly seed: number;
	/** Every depth sample in cm, starting at t = 0. The dive log's backbone. */
	readonly samplesCm: number[];
	#accumulatorMs = 0;

	constructor(seed: number) {
		this.seed = seed;
		this.samplesCm = [this.dive.depthCm];
	}

	start() {
		if (this.status === 'ready' || this.status === 'paused') this.status = 'diving';
	}

	pause() {
		if (this.status === 'diving') this.status = 'paused';
	}

	/** Called every frame by the diver controller. */
	update(realDeltaS: number, depthM: number) {
		if (this.status !== 'diving') return;
		this.liveDepthM = depthM;
		this.#accumulatorMs += Math.min(realDeltaS, MAX_FRAME_REAL_S) * 1000 * GAME_MS_PER_REAL_MS;

		while (this.#accumulatorMs >= SAMPLE_MS) {
			this.#accumulatorMs -= SAMPLE_MS;
			const depthCm = Math.max(0, Math.round(depthM * 100));
			this.samplesCm.push(depthCm);
			this.dive = step(this.dive, depthCm);
			if (this.dive.endReason) {
				this.status = 'ended';
				this.#accumulatorMs = 0;
				break;
			}
		}
		this.displayTimeMs = this.dive.tMs + this.#accumulatorMs;
	}
}
