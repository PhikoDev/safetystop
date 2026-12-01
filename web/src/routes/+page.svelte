<script lang="ts">
	import { resolve } from '$app/paths';
</script>

<svelte:head>
	<title>Safety Stop — an underwater photo safari</title>
	<meta name="description" content="Shoot the reef. Watch your air. Don't skip the stop." />
</svelte:head>

<main>
	<h1>Safety Stop</h1>
	<p class="tagline">Shoot the reef. Watch your air. Don't skip the stop.</p>
	<a class="dive" href={resolve('/play')}>Start dive</a>
</main>

<style>
	main {
		min-height: 100dvh;
		display: grid;
		place-content: center;
		gap: 1rem;
		text-align: center;
		color: #e6fbff;
		background: radial-gradient(ellipse at top, #2a9bb8 0%, #0e5a73 45%, #062a38 100%);
		font-family: system-ui, sans-serif;
	}
	h1 {
		margin: 0;
		font-size: clamp(2.5rem, 8vw, 5rem);
		letter-spacing: -0.03em;
	}
	.tagline {
		margin: 0;
		opacity: 0.8;
	}
	.dive {
		justify-self: center;
		margin-top: 1rem;
		padding: 0.8rem 1.6rem;
		border-radius: 999px;
		background: #e6fbff;
		color: #0e5a73;
		font-weight: 600;
		text-decoration: none;
	}
</style>
