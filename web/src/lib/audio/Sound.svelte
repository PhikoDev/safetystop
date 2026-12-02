<script lang="ts">
	import { untrack } from 'svelte';
	import type { DiveSession } from '#lib/game/session.svelte.ts';
	import { Soundscape } from './soundscape.ts';

	interface Props {
		session: DiveSession;
	}

	let { session }: Props = $props();

	const KEY = 'safetystop.muted';
	let muted = $state(readMuted());
	let sound = $state.raw<Soundscape | null>(null);

	function readMuted() {
		try {
			return localStorage.getItem(KEY) === '1';
		} catch {
			return false;
		}
	}

	/** Audio may only start from a user gesture: the first click, tap or key press. */
	function unlock() {
		if (!sound) {
			sound = new Soundscape();
			sound.setMuted(muted);
		}
		void sound.resume();
	}

	function toggle() {
		muted = !muted;
		sound?.setMuted(muted);
		try {
			localStorage.setItem(KEY, muted ? '1' : '0');
		} catch {
			// storage blocked: the setting lasts for this page
		}
	}

	function onKey(e: KeyboardEvent) {
		unlock();
		if (e.code === 'KeyM' && !e.repeat) toggle();
	}

	$effect(() => () => sound?.dispose());

	// Deriveds settle to a primitive, so the effects below fire only when the value
	// actually changes, not on every sample or frame that recomputes it.
	const diving = $derived(session.status === 'diving');
	const stopActive = $derived(diving && session.stopActive);
	const ascentLevel = $derived(diving ? session.dive.ascentLevel : 'ok');
	$effect(() => sound?.setDiving(diving));
	$effect(() => sound?.setStopActive(stopActive));
	$effect(() => sound?.setAscentLevel(ascentLevel));

	let stopStarted = false;
	let stopDone = false;
	$effect(() => {
		const { stopElapsedMs, stopCompleted } = session.dive;
		const s = untrack(() => sound);
		if (!s) return;
		if (stopElapsedMs > 0 && !stopStarted) {
			stopStarted = true;
			s.chime('stopStart');
		}
		if (stopCompleted && !stopDone) {
			stopDone = true;
			s.chime('stopDone');
		}
	});

	let shotsHeard = 0;
	$effect(() => {
		const n = session.shots.length;
		if (n > shotsHeard) untrack(() => sound)?.shutter();
		shotsHeard = n;
	});
</script>

<svelte:window onpointerdown={unlock} onkeydown={onKey} />

<button
	type="button"
	class="mute"
	aria-label={muted ? 'Unmute sound' : 'Mute sound'}
	title="Sound (M)"
	onclick={toggle}
>
	{muted ? '🔇' : '🔊'}
</button>

<style>
	.mute {
		position: absolute;
		top: max(5rem, calc(env(safe-area-inset-top) + 4.25rem));
		right: max(1rem, env(safe-area-inset-right));
		width: 2.4rem;
		height: 2.4rem;
		border-radius: 50%;
		border: 1px solid rgb(255 255 255 / 0.12);
		background: rgb(4 20 28 / 0.55);
		font-size: 1rem;
		cursor: pointer;
	}
</style>
