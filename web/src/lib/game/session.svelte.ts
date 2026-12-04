import { Vector3 } from 'three';
import { createDive, inStopBand, step, type DiveState } from '#lib/sim/dive.ts';
import { GAME_MS_PER_REAL_MS, RULES, SAMPLE_MS } from '#lib/sim/constants.ts';
import { gradePhoto, scoreDive, type PhotoEvent, type PhotoGrade } from '#lib/sim/scoring.ts';
import { reefSpecies } from '#lib/sim/spawns.ts';
import { isCorrect, type QuizAnswer } from '#lib/sim/quiz.ts';

export type SessionStatus = 'ready' | 'diving' | 'paused' | 'ended';

/**
 * Longest frame we simulate, for game time *and* movement: a backgrounded tab must not
 * fast-forward the dive, and a frame hitch must not teleport the diver further than the
 * server's per-sample limit (RULES.md § Dive-log validation).
 */
export const MAX_FRAME_REAL_S = 0.1;

/** Every dive starts here; the server checks the first sample. */
export const START_DEPTH_M = RULES.validation.startDepthCm / 100;

export interface Shot {
	/** null = nothing in frame: uses the strobe, but isn't part of the dive log. */
	event: PhotoEvent | null;
	grade: PhotoGrade;
	/** Game-ms when the shutter fired. */
	tMs: number;
	/** Small JPEG data URL for the photo card and end-of-dive gallery. */
	thumbnail: string;
}

/** What the viewfinder would credit right now (drives the reticle's focus state). */
export interface Focus {
	speciesId: string;
	points: number;
	state: PhotoEvent['state'];
}

/**
 * Bridges the per-frame world (variable dt, float depth) and the dive model
 * (fixed samples, integer cm). Owns the dive log (depth samples + photo events)
 * that Phase 4 submits to the API.
 *
 * Reactive fields use Svelte 5 runes in a class, so the HUD (outside the Threlte
 * canvas) and the scene (inside it) share one instance without a store.
 */
export class DiveSession {
	status = $state<SessionStatus>('ready');
	/** Models and reef geometry loaded; the dive can't start before (invisible animals). */
	assetsReady = $state(false);
	/** Model state; replaced wholesale on every sample, hence `$state.raw`. */
	dive = $state.raw<DiveState>(createDive(Math.round(START_DEPTH_M * 100)));
	/** Continuous depth for display; the model only sees sampled, rounded values. */
	liveDepthM = $state(START_DEPTH_M);
	/** Game-ms including the partial sample in progress, for a smooth clock. */
	displayTimeMs = $state(0);

	photos = $state.raw<PhotoEvent[]>([]);
	shots = $state.raw<Shot[]>([]);
	focus = $state.raw<Focus | null>(null);
	/** The reef's logbook: every species here, for the logbook bonus. */
	get reef(): readonly string[] {
		return (this.#reef ??= reefSpecies(this.seed));
	}
	#reef: readonly string[] | undefined;
	/** Safety-stop quiz answers (spec/RULES.md § Safety-stop quiz). */
	quiz = $state.raw<QuizAnswer[]>([]);
	score = $derived(scoreDive(this.photos, this.dive, this.reef, this.quiz));
	/** Species with a photo that scores: the logbook so far. */
	logged = $derived(this.photos.filter((p) => gradePhoto(p).points > 0).map((p) => p.speciesId));
	/** Exposures left on the roll: every shutter press uses one, misses included. */
	shotsLeft = $derived(RULES.photo.maxShots - this.shots.length);
	/** A shark is inside its warning distance (HUD alert). */
	sharkClose = $state(false);
	/**
	 * Bitten by the shark: the dive ends on the spot with no score. Client-only: the
	 * dive log has no positions, so a bitten dive is simply never submitted.
	 */
	bitten = $state(false);

	/**
	 * Diver pose and motion, written by the diver controller every frame and read by
	 * creatures (shyness) and the camera. Deliberately not reactive: 60 Hz writes.
	 */
	readonly diver = {
		position: new Vector3(0, -START_DEPTH_M, 14),
		velocity: new Vector3(),
		yaw: 0,
		pitch: -0.25
	};

	/**
	 * On-screen touch controls, polled by the diver controller like the keyboard.
	 * move: joystick (−1..1, y = forward); trim: −1 sink … +1 rise; careful: slow approach.
	 */
	readonly touch = { moveX: 0, moveY: 0, trim: 0, careful: false };
	/** Shutter presses from outside the canvas (touch button); the camera consumes them. */
	shutterRequests = 0;

	readonly seed: number;
	/** The daily challenge date (YYYY-MM-DD) when this dive is one, else null. */
	readonly challenge: string | null;
	/** Every depth sample in cm, starting at t = 0. The dive log's backbone. */
	readonly samplesCm: number[];
	#accumulatorMs = 0;
	#lastShutterMs = -Infinity;

	constructor(seed: number, challenge: string | null = null) {
		this.seed = seed;
		this.challenge = challenge;
		this.samplesCm = [this.dive.depthCm];
	}

	start() {
		if (!this.assetsReady) return;
		if (this.status === 'ready' || this.status === 'paused') this.status = 'diving';
	}

	pause() {
		if (this.status === 'diving') this.status = 'paused';
	}

	/** The shark bit: the dive is over, nothing is scored or submitted. */
	biteByShark() {
		if (this.status !== 'diving') return;
		this.bitten = true;
		this.sharkClose = false;
		this.status = 'ended';
	}

	/** Game time for events: whole game-ms, monotonic. */
	get gameTimeMs() {
		return Math.floor(this.displayTimeMs);
	}

	/** Safety stop in progress right now (drives the bonus eagle ray). */
	get stopActive() {
		const d = this.dive;
		return d.stopRequired && !d.stopCompleted && inStopBand(Math.round(this.liveDepthM * 100));
	}

	/**
	 * Strobe recycle and the roll of film, both enforced on every shutter press (misses
	 * included): logged photos stay `recycleGameMs` apart and never exceed `maxShots`, as
	 * the server requires.
	 */
	canShoot() {
		return (
			this.status === 'diving' &&
			this.shotsLeft > 0 &&
			this.gameTimeMs - this.#lastShutterMs >= RULES.photo.recycleGameMs
		);
	}

	/**
	 * The quiz is open from the moment the stop timer starts until the stop is complete,
	 * the window the server accepts answers in, while answers are left.
	 */
	get quizOpen() {
		const d = this.dive;
		return (
			this.status === 'diving' &&
			d.stopElapsedMs > 0 &&
			!d.stopCompleted &&
			this.quiz.length < RULES.quiz.maxAnswers
		);
	}

	/** Records an answer; returns whether it was right, or null if it can't be given now. */
	answerQuiz(questionId: string, choice: number): boolean | null {
		if (!this.quizOpen || this.quiz.some((a) => a.questionId === questionId)) return null;
		const answer: QuizAnswer = { tMs: this.gameTimeMs, questionId, choice };
		this.quiz = [...this.quiz, answer];
		return isCorrect(answer);
	}

	/** Fires the shutter; returns the shot, or null if the strobe is still recycling. */
	takePhoto(subject: Omit<PhotoEvent, 'tMs'> | null, thumbnail: string): Shot | null {
		if (!this.canShoot()) return null;
		const tMs = this.gameTimeMs;
		this.#lastShutterMs = tMs;
		const event: PhotoEvent | null = subject && { ...subject, tMs };
		const shot: Shot = {
			event,
			tMs,
			grade: event ? gradePhoto(event) : { points: 0, distancePct: 0, framingPct: 0 },
			thumbnail
		};
		if (event) this.photos = [...this.photos, event];
		this.shots = [...this.shots, shot];
		return shot;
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
