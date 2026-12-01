<script lang="ts">
	import { resolve } from '$app/paths';
	import type { DiveSession } from '#lib/game/session.svelte.ts';
	import { stopSkipped } from '#lib/sim/dive.ts';
	import { formatClock } from './format.ts';

	interface Props {
		session: DiveSession;
	}

	let { session }: Props = $props();

	const dive = $derived(session.dive);
	const stopResult = $derived(
		!dive.stopRequired
			? 'Not required'
			: dive.stopCompleted
				? 'Completed ✓'
				: stopSkipped(dive)
					? 'Skipped'
					: 'Incomplete'
	);
</script>

{#if session.status === 'ready'}
	<!-- pointer-events: none → the click lands on the canvas, which takes the pointer lock. -->
	<div class="screen passthrough">
		<h1>Safety Stop</h1>
		<p class="cta">Click to dive</p>
		<dl class="controls">
			<dt>Mouse</dt>
			<dd>look</dd>
			<dt>W A S D</dt>
			<dd>swim (you swim where you look)</dd>
			<dt>Shift</dt>
			<dd>kick harder</dd>
			<dt>Space / C</dt>
			<dd>gentle up / down</dd>
			<dt>Esc</dt>
			<dd>pause</dd>
		</dl>
		<p class="hint">Watch your air. Ascend slower than 9 m/min. Don't skip the stop.</p>
	</div>
{:else if session.status === 'paused'}
	<div class="screen passthrough">
		<h2>Paused</h2>
		<p class="cta">Click to resume</p>
	</div>
{:else if session.status === 'ended'}
	<div class="screen">
		<h2>{dive.endReason === 'outOfAir' ? 'Out of air' : 'Back on the boat'}</h2>
		<dl class="summary">
			<dt>Dive time</dt>
			<dd>{formatClock(dive.tMs)}</dd>
			<dt>Max depth</dt>
			<dd>{(dive.maxDepthCm / 100).toFixed(1)} m</dd>
			<dt>Air left</dt>
			<dd>{Math.round(dive.airBar)} bar</dd>
			<dt>Fast ascents</dt>
			<dd class:bad={dive.ascentViolations > 0}>{dive.ascentViolations}</dd>
			<dt>Safety stop</dt>
			<dd class:bad={stopResult === 'Skipped'}>{stopResult}</dd>
		</dl>
		<div class="actions">
			<a href={resolve('/play')} data-sveltekit-reload>New reef</a>
			<a href="{resolve('/play')}?seed={session.seed}" data-sveltekit-reload class="secondary">
				Same reef again
			</a>
		</div>
	</div>
{/if}

<style>
	.screen {
		position: absolute;
		inset: 0;
		display: grid;
		place-content: center;
		justify-items: center;
		gap: 0.75rem;
		padding: 1.5rem;
		text-align: center;
		color: #e6fbff;
		font-family: system-ui, sans-serif;
		background: radial-gradient(ellipse at center, rgb(4 20 28 / 0.35), rgb(4 20 28 / 0.8));
	}
	.passthrough {
		pointer-events: none;
	}
	h1,
	h2 {
		margin: 0;
		letter-spacing: -0.02em;
	}
	h1 {
		font-size: clamp(2.2rem, 7vw, 4rem);
	}
	h2 {
		font-size: clamp(1.8rem, 5vw, 2.6rem);
	}
	.cta {
		margin: 0;
		padding: 0.6rem 1.4rem;
		border-radius: 999px;
		background: #e6fbff;
		color: #0e5a73;
		font-weight: 600;
		animation: pulse 2s ease-in-out infinite;
	}
	.hint {
		margin: 0;
		max-width: 28rem;
		opacity: 0.75;
		font-size: 0.9rem;
	}
	dl {
		display: grid;
		grid-template-columns: auto auto;
		gap: 0.3rem 1rem;
		margin: 0.5rem 0;
		text-align: left;
	}
	dt {
		opacity: 0.7;
	}
	dd {
		margin: 0;
	}
	.controls dt {
		font-family: ui-monospace, Menlo, monospace;
		font-size: 0.85rem;
		text-align: right;
	}
	.summary {
		font-size: 1.05rem;
		font-variant-numeric: tabular-nums;
	}
	.summary .bad {
		color: #f87171;
	}
	.actions {
		display: flex;
		gap: 0.75rem;
		flex-wrap: wrap;
		justify-content: center;
	}
	.actions a {
		padding: 0.7rem 1.4rem;
		border-radius: 999px;
		background: #e6fbff;
		color: #0e5a73;
		font-weight: 600;
		text-decoration: none;
	}
	.actions a.secondary {
		background: transparent;
		color: #e6fbff;
		border: 1px solid rgb(230 251 255 / 0.5);
	}
	@keyframes pulse {
		50% {
			scale: 1.04;
		}
	}
</style>
