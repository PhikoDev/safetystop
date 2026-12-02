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
	<div class="actions">
		<a class="dive" href="{resolve('/play')}?challenge=today">Today's reef</a>
		<a class="dive secondary" href={resolve('/play')}>Random reef</a>
	</div>
	<p class="hint">Everyone dives the same reef each day. New reef at 00:00 UTC.</p>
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
	.actions {
		display: flex;
		gap: 0.75rem;
		justify-content: center;
		flex-wrap: wrap;
		margin-top: 1rem;
	}
	.hint {
		margin: 0;
		font-size: 0.85rem;
		opacity: 0.65;
	}
	.dive.secondary {
		background: transparent;
		color: #e6fbff;
		border: 1px solid rgb(230 251 255 / 0.5);
	}
	.dive {
		padding: 0.8rem 1.6rem;
		border-radius: 999px;
		background: #e6fbff;
		color: #0e5a73;
		font-weight: 600;
		text-decoration: none;
	}
</style>
