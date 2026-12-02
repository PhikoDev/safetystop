<script lang="ts">
	import type { DiveSession } from '#lib/game/session.svelte.ts';
	import { RULES } from '#lib/sim/constants.ts';
	import { airLevel, formatClock } from './format.ts';

	interface Props {
		session: DiveSession;
	}

	let { session }: Props = $props();

	const { minDepthCm, maxDepthCm, requiredGameMs } = RULES.safetyStop;
	const dive = $derived(session.dive);
	const liveCm = $derived(session.liveDepthM * 100);
	const inBand = $derived(liveCm >= minDepthCm && liveCm <= maxDepthCm);

	type Stop =
		| { kind: 'counting'; remainingMs: number; progress: number }
		| { kind: 'hint'; text: string }
		| { kind: 'done' }
		| null;

	const stop = $derived.by((): Stop => {
		if (!dive.stopRequired || session.status === 'ended') return null;
		if (dive.stopCompleted) return liveCm < 800 ? { kind: 'done' } : null;
		if (inBand) {
			// The model counts whole samples; add the partial one so the clock runs smoothly.
			const partial = session.displayTimeMs - dive.tMs;
			const elapsed = Math.min(requiredGameMs, dive.stopElapsedMs + partial);
			return {
				kind: 'counting',
				remainingMs: requiredGameMs - elapsed,
				progress: elapsed / requiredGameMs
			};
		}
		if (liveCm < minDepthCm) return { kind: 'hint', text: 'Too shallow: drop back to 5 m' };
		if (liveCm < 1000) return { kind: 'hint', text: 'Safety stop: hold at 5 m' };
		return null;
	});

	const warning = $derived.by(() => {
		if (session.status !== 'diving') return null;
		if (session.sharkClose) return { level: 'violation', text: 'Shark! Back off' };
		if (dive.ascentLevel === 'violation') return { level: 'violation', text: 'Slow down!' };
		const air = airLevel(dive.airBar);
		if (air === 'critical') return { level: 'violation', text: 'Air critical: surface now' };
		if (dive.ascentLevel === 'caution') return { level: 'caution', text: 'Ascending fast' };
		if (air === 'reserve') return { level: 'caution', text: 'Reserve: start your ascent' };
		return null;
	});

	const RING = 2 * Math.PI * 26;
</script>

<div class="alerts">
	{#if stop?.kind === 'counting'}
		<div class="stop" role="timer" aria-label="Safety stop countdown">
			<svg viewBox="0 0 60 60" aria-hidden="true">
				<circle cx="30" cy="30" r="26" class="track" />
				<circle
					cx="30"
					cy="30"
					r="26"
					class="progress"
					stroke-dasharray={RING}
					stroke-dashoffset={RING * (1 - stop.progress)}
				/>
			</svg>
			<div>
				<span class="label">Safety stop</span>
				<span class="clock">{formatClock(stop.remainingMs + 999)}</span>
			</div>
		</div>
	{:else if stop?.kind === 'hint'}
		<div class="pill">{stop.text}</div>
	{:else if stop?.kind === 'done'}
		<div class="pill done">✓ Safety stop complete. Surface slowly.</div>
	{/if}

	{#if warning}
		{#key warning.text}
			<div class="warning" data-level={warning.level} role="alert">{warning.text}</div>
		{/key}
	{/if}
</div>

<style>
	.alerts {
		position: absolute;
		top: max(1rem, env(safe-area-inset-top));
		left: 50%;
		translate: -50% 0;
		display: grid;
		justify-items: center;
		gap: 0.6rem;
		color: #e6fbff;
		font-family: system-ui, sans-serif;
		pointer-events: none;
		user-select: none;
	}
	.stop {
		display: flex;
		align-items: center;
		gap: 0.8rem;
		padding: 0.6rem 1.1rem 0.6rem 0.7rem;
		border-radius: 999px;
		background: rgb(4 20 28 / 0.55);
		backdrop-filter: blur(6px);
		/* Slow "breathing" pulse: the calm beat of the stop. */
		animation: breathe 4.5s ease-in-out infinite;
	}
	.stop div {
		display: grid;
	}
	svg {
		width: 3rem;
		height: 3rem;
		rotate: -90deg;
	}
	circle {
		fill: none;
		stroke-width: 5;
	}
	.track {
		stroke: rgb(255 255 255 / 0.15);
	}
	.progress {
		stroke: #5eead4;
		stroke-linecap: round;
	}
	.label {
		font-size: 0.65rem;
		letter-spacing: 0.14em;
		text-transform: uppercase;
		opacity: 0.7;
	}
	.clock {
		font:
			600 1.6rem/1.1 ui-monospace,
			Menlo,
			monospace;
		font-variant-numeric: tabular-nums;
	}
	.pill {
		padding: 0.45rem 0.9rem;
		border-radius: 999px;
		background: rgb(4 20 28 / 0.55);
		font-size: 0.85rem;
	}
	.pill.done {
		color: #5eead4;
	}
	.warning {
		padding: 0.5rem 1.1rem;
		border-radius: 8px;
		font-weight: 700;
		letter-spacing: 0.04em;
		text-transform: uppercase;
		animation: pop 0.25s ease-out;
	}
	.warning[data-level='caution'] {
		background: rgb(251 191 36 / 0.9);
		color: #1c1405;
	}
	.warning[data-level='violation'] {
		background: rgb(248 113 113 / 0.95);
		color: #200606;
		animation:
			pop 0.25s ease-out,
			flash 0.6s steps(2) infinite 0.25s;
	}
	@keyframes breathe {
		50% {
			box-shadow: 0 0 0 6px rgb(94 234 212 / 0.12);
		}
	}
	@keyframes pop {
		from {
			scale: 0.85;
			opacity: 0;
		}
	}
	@keyframes flash {
		50% {
			opacity: 0.55;
		}
	}
</style>
