<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';

	/**
	 * The error page (mostly 404s): the browser window is a tank of water. Move the window
	 * and the water sloshes the other way, as it would in a real tank; click or tap it to
	 * make a splash. The status code floats on the surface as foam blocks, among other
	 * flotsam, with the reef's animals swimming underneath (#lib/notfound/tank.ts).
	 */
	const status = $derived(page.status);
	const lost = $derived(status === 404);

	let canvas = $state<HTMLCanvasElement>();
	let touch = $state(false);

	let grab = $state(false);

	$effect(() => {
		if (!canvas) return;
		touch = matchMedia('(pointer: coarse)').matches;
		const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
		let stop: (() => void) | undefined;
		let cancelled = false;
		// three.js only loads on this page when something actually went wrong.
		import('#lib/notfound/tank.ts')
			.then(({ startTank }) => {
				if (!cancelled && canvas)
					stop = startTank(canvas, String(status), { calm, onHover: (over) => (grab = over) });
			})
			.catch(() => {
				// No WebGL: the page still works, just without the water.
			});
		return () => {
			cancelled = true;
			stop?.();
		};
	});
</script>

<svelte:head>
	<title>{lost ? 'Lost at sea' : 'Something went under'} · Safety Stop</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<main>
	<canvas bind:this={canvas} class:grab aria-hidden="true"></canvas>
	<section>
		<p class="eyebrow">Error {status}</p>
		<h1>{lost ? 'This page sank.' : 'Something went under.'}</h1>
		<p class="lede">
			{#if lost}
				Nothing down here but bubbles. The page you were looking for doesn't exist, or it drifted
				off with the current.
			{:else}
				{page.error?.message ?? 'An unexpected error.'} Surface and try again.
			{/if}
		</p>
		<nav>
			<a class="primary" href={resolve('/')}>Back to the surface</a>
			<a href={resolve('/play')}>Go diving</a>
			<a href={resolve('/guide')}>Field guide</a>
		</nav>
		<p class="hint">
			{touch
				? 'Tap the water, or the things floating in it.'
				: 'Move this browser window around, or click the water and the things floating in it.'}
		</p>
	</section>
</main>

<style>
	:global(body) {
		margin: 0;
		overflow: hidden;
	}
	main {
		position: fixed;
		inset: 0;
		background:
			radial-gradient(120% 70% at 50% 0%, rgb(14 90 115 / 0.5), transparent 70%),
			linear-gradient(180deg, #06293a, #041c28);
		color: #e6fbff;
		font-family:
			system-ui,
			-apple-system,
			'Segoe UI',
			sans-serif;
		-webkit-font-smoothing: antialiased;
	}
	canvas {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		touch-action: manipulation;
	}
	canvas.grab {
		cursor: pointer;
	}
	section {
		position: relative;
		max-width: 36rem;
		margin: 0 auto;
		padding: max(7vh, 2rem) 1.5rem 0;
		text-align: center;
		pointer-events: none;
	}
	.eyebrow {
		margin: 0 0 0.4rem;
		color: #8fe9dc;
		font-size: 0.75rem;
		font-weight: 700;
		letter-spacing: 0.14em;
		text-transform: uppercase;
	}
	h1 {
		margin: 0;
		font-size: clamp(1.8rem, 5vw, 2.8rem);
		line-height: 1.1;
		letter-spacing: -0.02em;
	}
	.lede {
		margin: 0.7rem auto 0;
		max-width: 30rem;
		color: rgb(230 251 255 / 0.75);
		line-height: 1.5;
	}
	nav {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 0.5rem;
		margin-top: 1.2rem;
	}
	a {
		pointer-events: auto;
		padding: 0.55rem 1rem;
		border: 1px solid rgb(143 233 220 / 0.35);
		border-radius: 999px;
		color: #e6fbff;
		font-size: 0.9rem;
		font-weight: 600;
		text-decoration: none;
		background: rgb(4 28 40 / 0.4);
	}
	a:hover {
		background: rgb(143 233 220 / 0.14);
	}
	a.primary {
		border-color: #5eead4;
		background: #5eead4;
		color: #042a33;
	}
	a.primary:hover {
		background: #8fe9dc;
	}
	a:focus-visible {
		outline: 2px solid #fcd34d;
		outline-offset: 2px;
	}
	.hint {
		margin: 1rem 0 0;
		color: rgb(230 251 255 / 0.45);
		font-size: 0.78rem;
	}
</style>
