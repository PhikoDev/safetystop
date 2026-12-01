<script lang="ts">
	import { Canvas } from '@threlte/core';
	import UnderwaterScene from '#lib/scene/UnderwaterScene.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// Retina phones would otherwise render 3x pixels; 1.75 keeps it crisp but cheap.
	const dpr = Math.min(window.devicePixelRatio, 1.75);
</script>

<svelte:head>
	<title>Safety Stop · Dive</title>
</svelte:head>

<main class="stage">
	<Canvas {dpr}>
		<UnderwaterScene seed={data.seed} />
	</Canvas>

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
	}
	.seed {
		position: absolute;
		left: 1rem;
		bottom: 0.75rem;
		margin: 0;
		font:
			500 0.75rem/1 ui-monospace,
			monospace;
		color: rgb(255 255 255 / 0.6);
		pointer-events: none;
	}
</style>
