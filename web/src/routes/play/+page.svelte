<script lang="ts">
	import { Canvas } from '@threlte/core';
	import UnderwaterScene from '#lib/scene/UnderwaterScene.svelte';
	import DiveComputer from '#lib/hud/DiveComputer.svelte';
	import Alerts from '#lib/hud/Alerts.svelte';
	import Overlay from '#lib/hud/Overlay.svelte';
	import Viewfinder from '#lib/hud/Viewfinder.svelte';
	import PhotoCard from '#lib/hud/PhotoCard.svelte';
	import QuizCard from '#lib/hud/QuizCard.svelte';
	import ScoreBadge from '#lib/hud/ScoreBadge.svelte';
	import TouchControls from '#lib/hud/TouchControls.svelte';
	import Sound from '#lib/audio/Sound.svelte';
	import { listenToParent, postToParent } from '#lib/embed/bridge.ts';
	import { DiveSession } from '#lib/game/session.svelte.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// One session per page load; "dive again" links do a full reload with a seed.
	// svelte-ignore state_referenced_locally
	const session = new DiveSession(data.seed, data.challenge);
	// Dev-only handle for debugging and scripted browser checks; stripped from prod builds.
	if (import.meta.env.DEV) Object.assign(window, { __dive: session });

	// Embedded (iframe): report readiness and results to the parent page; it may pause us.
	$effect(() => {
		if (!data.embed) return;
		const { seed, challenge } = session;
		postToParent({ type: 'safetystop:ready', seed, challenge });
		return listenToParent(() => session.pause());
	});
	$effect(() => {
		if (data.embed && session.status === 'ended') {
			const { seed, challenge } = session;
			postToParent({ type: 'safetystop:ended', score: session.score.total, seed, challenge });
		}
	});

	/** Phones and tablets get on-screen controls instead of mouse and keyboard. */
	const touch = window.matchMedia('(pointer: coarse)').matches;

	// Retina phones would otherwise render 3x pixels; 1.75 keeps it crisp but cheap.
	// Phones start lower; AdaptiveQuality steps down further if frames get slow.
	const dpr = Math.min(window.devicePixelRatio, touch ? 1.4 : 1.75);
</script>

<svelte:head>
	<title>Safety Stop · Dive</title>
</svelte:head>

<main class="stage">
	<Canvas {dpr}>
		<UnderwaterScene {session} />
	</Canvas>

	{#if session.status === 'diving'}
		<Viewfinder {session} />
		{#if touch}
			<TouchControls {session} />
		{/if}
	{/if}

	{#if session.status !== 'ready'}
		<DiveComputer {session} />
		<Alerts {session} />
		<ScoreBadge {session} />
		<PhotoCard {session} />
		<QuizCard {session} {touch} />
	{/if}

	<Overlay {session} {touch} />
	<Sound {session} />

	{#if !data.embed}
		<p class="seed">
			{data.challenge ? `daily challenge · ${data.challenge}` : `reef #${data.seed}`}
		</p>
	{/if}
</main>

<style>
	.stage {
		position: fixed;
		inset: 0;
		background: #0e5a73;
		touch-action: none;
		overflow: hidden;
	}
	@media (pointer: coarse) {
		.seed {
			display: none;
		}
	}
	.seed {
		position: absolute;
		right: 1rem;
		bottom: 0.75rem;
		margin: 0;
		font:
			500 0.75rem/1 ui-monospace,
			monospace;
		color: rgb(255 255 255 / 0.5);
		pointer-events: none;
	}
</style>
