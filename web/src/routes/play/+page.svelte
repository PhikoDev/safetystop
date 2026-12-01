<script lang="ts">
	import { Canvas } from '@threlte/core';
	import UnderwaterScene from '#lib/scene/UnderwaterScene.svelte';
	import DiveComputer from '#lib/hud/DiveComputer.svelte';
	import Alerts from '#lib/hud/Alerts.svelte';
	import Overlay from '#lib/hud/Overlay.svelte';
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
		<div class="reticle" aria-hidden="true"></div>
	{/if}

	{#if session.status !== 'ready'}
		<DiveComputer {session} />
		<Alerts {session} />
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
	.reticle {
		position: absolute;
		left: 50%;
		top: 50%;
		width: 18px;
		height: 18px;
		translate: -50% -50%;
		border: 1.5px solid rgb(230 251 255 / 0.55);
		border-radius: 50%;
		pointer-events: none;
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
