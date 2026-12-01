import { AnimationMixer, Group, LoopOnce, type AnimationAction } from 'three';
import { instantiate } from './models.ts';

export interface RigOptions {
	/** Uniform scale from model metres to the size we want. */
	scale?: number;
	/** Extra yaw (radians) if the model doesn't face +Z, the direction `lookAt` points. */
	yaw?: number;
	/** Lifts the model so its centre (not its feet) sits at the parent's origin. */
	lift?: number;
	/** Non-uniform stretch on top of `scale`, e.g. to turn a stingray into an eagle ray. */
	stretch?: [number, number, number];
}

/**
 * An animated model instance: its own skeleton copy, an AnimationMixer, and crossfades
 * between clips. Parent `root` to a group that follows the creature.
 */
export class Rig {
	readonly root = new Group();
	readonly #mixer: AnimationMixer;
	readonly #actions = new Map<string, AnimationAction>();
	#current: AnimationAction | null = null;

	private constructor(model: Awaited<ReturnType<typeof instantiate>>, opts: RigOptions) {
		const { scale = 1, yaw = 0, lift = 0, stretch = [1, 1, 1] } = opts;
		model.root.scale.set(scale * stretch[0], scale * stretch[1], scale * stretch[2]);
		model.root.rotation.y = yaw;
		model.root.position.y = -lift * scale;
		this.root.add(model.root);
		this.#mixer = new AnimationMixer(model.root);
		for (const clip of model.clips) {
			// Quaternius exports "Armature|Swim"; match on the part after the pipe.
			this.#actions.set(clip.name.split('|').pop()!, this.#mixer.clipAction(clip));
		}
	}

	static async load(path: string, opts: RigOptions = {}): Promise<Rig> {
		return new Rig(await instantiate(path), opts);
	}

	get model() {
		return this.root.children[0];
	}

	/** Crossfades to a clip (no-op if already playing); `speed` scales playback. */
	play(name: string, speed = 1, fade = 0.6) {
		const next = this.#actions.get(name) ?? this.#actions.values().next().value;
		if (!next) return;
		next.timeScale = speed;
		if (next === this.#current) return;
		next.reset().play();
		if (this.#current) {
			next.crossFadeFrom(this.#current, fade, false);
		} else {
			// Desynchronise copies of the same animal.
			next.time = Math.random() * next.getClip().duration;
		}
		this.#current = next;
	}

	/** Plays a clip once, then returns to `then`. */
	playOnce(name: string, then: string, speed = 1) {
		const action = this.#actions.get(name);
		if (!action || action === this.#current) return;
		action.reset();
		action.setLoop(LoopOnce, 1);
		action.clampWhenFinished = false;
		action.timeScale = speed;
		action.play();
		if (this.#current) action.crossFadeFrom(this.#current, 0.3, false);
		this.#current = action;
		const done = () => {
			this.#mixer.removeEventListener('finished', done);
			this.#current = null;
			action.fadeOut(0.4);
			this.play(then);
		};
		this.#mixer.addEventListener('finished', done);
	}

	update(dt: number) {
		this.#mixer.update(dt);
	}
}
