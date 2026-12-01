<script lang="ts">
	import { Canvas } from '@threlte/core';
	import UnderwaterScene from '#lib/scene/UnderwaterScene.svelte';
	import DiveComputer from '#lib/hud/DiveComputer.svelte';
	import Alerts from '#lib/hud/Alerts.svelte';
	import Overlay from '#lib/hud/Overlay.svelte';
	import Viewfinder from '#lib/hud/Viewfinder.svelte';
	import PhotoCard from '#lib/hud/PhotoCard.svelte';
	import ScoreBadge from '#lib/hud/ScoreBadge.svelte';
	import { DiveSession } from '#lib/game/session.svelte.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// One session per page load; "dive again" links do a full reload with a seed.
	// svelte-ignore state_referenced_locally
	const session = new DiveSession(data.seed);
	// Dev-only handle for debugging and scripted browser checks; stripped from prod builds.
	if (import.meta.env.DEV) Object.assign(window, { __dive: session });

	// Retina phones would otherwise render 3x pixels; 1.75 keeps it crisp but cheap.
	const dpr = Math.min(window.devicePixelRatio, 1.75);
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
	{/if}

	{#if session.status !== 'ready'}
		<DiveComputer {session} />
		<Alerts {session} />
		<ScoreBadge {session} />
		<PhotoCard {session} />
	{/if}

	<Overlay {session} />

	{#if !data.embed}
		<p class="seed">reef #{data.seed}</p>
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
