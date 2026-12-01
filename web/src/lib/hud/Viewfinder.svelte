<script lang="ts">
	import type { DiveSession } from '#lib/game/session.svelte.ts';
	import { RULES } from '#lib/sim/constants.ts';
	import { species } from '#lib/sim/species.ts';

	interface Props {
		session: DiveSession;
	}

	let { session }: Props = $props();

	// The bracket box *is* the "centred" scoring zone: subjects inside it get full framing points.
	const zone = RULES.photo.centeredPermille / 10; // % of the half-frame

	const focus = $derived(session.focus);
	const mode = $derived(
		!focus ? 'idle' : focus.state === 'calm' && focus.points > 0 ? 'locked' : focus.state
	);
	const label = $derived.by(() => {
		if (!focus) return '';
		const s = species(focus.speciesId);
		if (focus.state === 'fleeing') return `${s.name} · fleeing`;
		if (focus.state === 'hidden') return 'Something is hiding…';
		return focus.points > 0 ? `${s.name} · ${focus.points} pts` : `${s.name} · too far`;
	});

	// Re-evaluated whenever the clock ticks, so the strobe dot turns back on by itself.
	const strobeReady = $derived(session.displayTimeMs >= 0 && session.canShoot());
</script>

<div class="viewfinder" data-mode={mode} style:--zone="{zone}%" aria-hidden="true">
	<div class="brackets">
		<span></span><span></span><span></span><span></span>
	</div>
	<div class="dot" class:ready={strobeReady}></div>
	{#if label}<p class="label">{label}</p>{/if}
</div>

<style>
	.viewfinder {
		--color: rgb(230 251 255 / 0.55);
		position: absolute;
		inset: 0;
		pointer-events: none;
	}
	.viewfinder[data-mode='locked'] {
		--color: #5eead4;
	}
	.viewfinder[data-mode='fleeing'] {
		--color: #f87171;
	}
	.viewfinder[data-mode='hidden'] {
		--color: #fbbf24;
	}
	.brackets {
		position: absolute;
		left: calc(50% - var(--zone) / 2);
		right: calc(50% - var(--zone) / 2);
		top: calc(50% - var(--zone) / 2);
		bottom: calc(50% - var(--zone) / 2);
		transition: scale 0.2s ease-out;
	}
	[data-mode='locked'] .brackets {
		scale: 0.94;
	}
	.brackets span {
		position: absolute;
		width: 14px;
		height: 14px;
		border: 2px solid var(--color);
		transition: border-color 0.15s;
	}
	.brackets span:nth-child(1) {
		left: 0;
		top: 0;
		border-right: 0;
		border-bottom: 0;
	}
	.brackets span:nth-child(2) {
		right: 0;
		top: 0;
		border-left: 0;
		border-bottom: 0;
	}
	.brackets span:nth-child(3) {
		left: 0;
		bottom: 0;
		border-right: 0;
		border-top: 0;
	}
	.brackets span:nth-child(4) {
		right: 0;
		bottom: 0;
		border-left: 0;
		border-top: 0;
	}
	.dot {
		position: absolute;
		left: 50%;
		top: 50%;
		width: 6px;
		height: 6px;
		translate: -50% -50%;
		border-radius: 50%;
		background: rgb(230 251 255 / 0.25);
	}
	.dot.ready {
		background: var(--color);
	}
	.label {
		position: absolute;
		left: 50%;
		top: calc(50% + var(--zone) / 2 + 1.25rem);
		translate: -50% 0;
		margin: 0;
		padding: 0.2rem 0.55rem;
		border-radius: 6px;
		background: rgb(4 20 28 / 0.5);
		color: var(--color);
		font:
			600 0.8rem/1.2 system-ui,
			sans-serif;
		white-space: nowrap;
	}
</style>
