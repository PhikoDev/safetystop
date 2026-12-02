<script lang="ts">
	import { asset, resolve } from '$app/paths';
	import { page } from '$app/state';
	import { fetchLeaderboard, type LeaderboardEntry } from '#lib/api/client.ts';
	import { todaysChallenge } from '#lib/sim/daily.ts';
	import { SPECIES } from '#lib/sim/species.ts';

	const REPO = 'https://github.com/PhikoDev/safetystop';
	const PORTFOLIO = 'https://phiko.dev';

	const today = todaysChallenge();
	let board = $state<LeaderboardEntry[] | null>(null);
	let boardFailed = $state(false);

	$effect(() => {
		void fetchLeaderboard({ challenge: today.date }, 5).then((b) => {
			if (b) board = b.entries;
			else boardFailed = true;
		});
	});

	const steps = [
		{
			title: 'Explore the sunken city',
			text: `A temple on the high ground, a colonnaded avenue, an amphitheatre, shipwrecks and Neptune-grass meadows, home to ${SPECIES.length} species.`
		},
		{
			title: 'Photograph its wildlife',
			text: 'Rare animals score more, and so do close, centred shots. Rush a shy octopus and it hides; charge a school and it scatters.'
		},
		{
			title: 'Dive like a diver',
			text: 'Air runs faster the deeper you go. Your dive computer warns above 9 m/min, and fast ascents cost points.'
		},
		{
			title: 'Stop, then find the boat',
			text: 'Three minutes at 5 metres before you surface. The eagle ray might pass by. Then follow the anchor line up to the boat.'
		}
	];

	const gallery = [
		{
			src: 'media/temple.webp',
			alt: 'A ruined Greek temple on a stepped platform, its columns half standing'
		},
		{ src: 'media/octopus.webp', alt: 'A day octopus and a grouper beside fallen masonry' },
		{ src: 'media/boat.webp', alt: 'The dive boat seen from below, its anchor line leading down' },
		{ src: 'media/wreck.webp', alt: 'The ribs of an ancient ship among its scattered amphorae' }
	] as const;

	const highlights = [
		{
			title: 'One rule set, three implementations',
			text: 'Air, ascent rates, the safety stop, spawns and scoring are specified once. The game (TypeScript) and the server (C#) implement them independently, and a Python reference generates the shared test fixtures, so they agree down to the last bit.'
		},
		{
			title: 'Scores the server can trust',
			text: 'Your dive is submitted as a compact log of depths and photos. The ASP.NET Core API replays the whole dive and rejects anything impossible, from teleporting to a manta photographed outside the minutes it was there.'
		},
		{
			title: 'A city built in code',
			text: 'Columns, walls, arches and the amphitheatre are modelled procedurally, and each reef seed decides how the city decayed. One shared reef per day makes the daily challenge fair.'
		},
		{
			title: 'Real-time 3D on any device',
			text: 'Three.js with Threlte and SvelteKit: a physically based water surface, caustics, ambient occlusion and colour grading, with an adaptive quality governor and touch controls for phones.'
		}
	];
</script>

<svelte:head>
	<title>Safety Stop · an underwater photo safari</title>
	<meta
		name="description"
		content="Dive a sunken Greek city in your browser: photograph its wildlife, watch your air, make your safety stop and find the boat."
	/>
	<meta property="og:title" content="Safety Stop" />
	<meta property="og:description" content="Shoot the reef. Watch your air. Don't skip the stop." />
	<!-- Share previews need an absolute image URL. -->
	<meta property="og:image" content={new URL(asset('media/hero.webp'), page.url.href).href} />
	<meta name="twitter:card" content="summary_large_image" />
</svelte:head>

<header class="hero" style:--hero="url({asset('media/hero.webp')})">
	<nav>
		<a class="brand" href={resolve('/')}>
			<img src={asset('favicon-32.png')} alt="" width="24" height="24" />
			Safety Stop
		</a>
		<div class="links">
			<a href={REPO} rel="noopener">GitHub</a>
			<a href={PORTFOLIO}>phiko.dev</a>
		</div>
	</nav>
	<div class="intro">
		<p class="eyebrow">An underwater photo safari</p>
		<h1>Safety Stop</h1>
		<p class="tagline">Shoot the reef. Watch your air. Don't skip the stop.</p>
		<p class="lede">
			Dive a sunken Greek city in your browser. Photograph its wildlife, manage your air like a real
			diver, make your safety stop, and find your way back to the boat.
		</p>
		<div class="actions">
			<a class="button primary" href="{resolve('/play')}?challenge=today">Dive today's reef</a>
			<a class="button" href={resolve('/play')}>Random reef</a>
		</div>
		<p class="note">Free · desktop and mobile · a new shared reef every day at 00:00 UTC</p>
	</div>
</header>

<main>
	<section class="steps" aria-labelledby="how">
		<h2 id="how">How a dive works</h2>
		<ol>
			{#each steps as step, i (step.title)}
				<li>
					<span class="num">{i + 1}</span>
					<h3>{step.title}</h3>
					<p>{step.text}</p>
				</li>
			{/each}
		</ol>
	</section>

	<section class="gallery" aria-label="Screenshots">
		{#each gallery as shot (shot.src)}
			<img src={asset(shot.src)} alt={shot.alt} loading="lazy" width="900" height="506" />
		{/each}
	</section>

	<section class="board" aria-labelledby="board-title">
		<div>
			<h2 id="board-title">Today's reef</h2>
			<p class="sub">Daily challenge · {today.date}</p>
		</div>
		{#if board && board.length}
			<ol>
				{#each board as entry (entry.diveId)}
					<li>
						<span class="rank">{entry.rank}</span>
						<span class="name">{entry.handle}</span>
						<span class="pts">{entry.score}</span>
					</li>
				{/each}
			</ol>
		{:else if board}
			<p class="empty">No one has logged a dive on today's reef yet. Be the first.</p>
		{:else if boardFailed}
			<p class="empty">The leaderboard is resting at the surface right now.</p>
		{:else}
			<p class="empty">Loading the logbook…</p>
		{/if}
		<a class="button primary" href="{resolve('/play')}?challenge=today">Dive it</a>
	</section>

	<section class="about" aria-labelledby="about">
		<h2 id="about">About this project</h2>
		<p class="lede">
			Built by a frontend developer and PADI Divemaster with 500+ dives, as a portfolio piece and a
			way to learn C# and .NET properly. The rules come from real diving; the code is open.
		</p>
		<div class="grid">
			{#each highlights as h (h.title)}
				<article>
					<h3>{h.title}</h3>
					<p>{h.text}</p>
				</article>
			{/each}
		</div>
		<div class="actions">
			<a class="button" href={REPO} rel="noopener">Read the code on GitHub</a>
			<a class="button" href={PORTFOLIO}>More at phiko.dev</a>
		</div>
	</section>
</main>

<footer>
	<span>Safety Stop</span>
	<a href={REPO} rel="noopener">GitHub</a>
	<a href={PORTFOLIO}>phiko.dev</a>
	<a href={asset('models/CREDITS.md')}>3D model credits</a>
</footer>

<style>
	:global(body) {
		margin: 0;
		background: #051f2c;
		color: #e6fbff;
		font-family:
			system-ui,
			-apple-system,
			'Segoe UI',
			sans-serif;
		-webkit-font-smoothing: antialiased;
	}
	a {
		color: inherit;
	}
	h1,
	h2,
	h3 {
		letter-spacing: -0.02em;
		margin: 0;
	}
	p {
		margin: 0;
	}

	/* ---- hero */
	.hero {
		min-height: min(92svh, 860px);
		display: grid;
		grid-template-rows: auto 1fr;
		background:
			linear-gradient(180deg, rgb(5 31 44 / 0.15) 0%, rgb(5 31 44 / 0.55) 55%, #051f2c 100%),
			var(--hero) center / cover no-repeat,
			#0e5a73;
	}
	nav {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 1.25rem clamp(1.25rem, 4vw, 3rem);
	}
	.brand {
		display: inline-flex;
		align-items: center;
		gap: 0.6rem;
		font-weight: 650;
		text-decoration: none;
	}
	.brand img {
		border-radius: 6px;
	}
	.links {
		display: flex;
		gap: 1.25rem;
		font-size: 0.95rem;
	}
	.links a {
		text-decoration: none;
		opacity: 0.85;
	}
	.links a:hover {
		opacity: 1;
		text-decoration: underline;
	}
	.intro {
		align-self: end;
		display: grid;
		gap: 0.9rem;
		max-width: 46rem;
		padding: 0 clamp(1.25rem, 4vw, 3rem) clamp(2.5rem, 7vh, 5rem);
	}
	.eyebrow {
		text-transform: uppercase;
		letter-spacing: 0.14em;
		font-size: 0.78rem;
		color: #8fe9dc;
	}
	h1 {
		font-size: clamp(3rem, 9vw, 6rem);
		line-height: 0.95;
	}
	.tagline {
		font-size: clamp(1.1rem, 2.4vw, 1.45rem);
		font-weight: 550;
	}
	.lede {
		font-size: 1.05rem;
		line-height: 1.55;
		color: rgb(230 251 255 / 0.85);
		max-width: 40rem;
	}
	.note {
		font-size: 0.85rem;
		color: rgb(230 251 255 / 0.6);
	}
	.actions {
		display: flex;
		gap: 0.75rem;
		flex-wrap: wrap;
		margin-top: 0.4rem;
	}
	.button {
		display: inline-block;
		padding: 0.8rem 1.5rem;
		border-radius: 999px;
		border: 1px solid rgb(230 251 255 / 0.45);
		font-weight: 600;
		text-decoration: none;
		transition:
			background 0.15s,
			transform 0.15s;
	}
	.button:hover {
		background: rgb(230 251 255 / 0.1);
		transform: translateY(-1px);
	}
	.board .button {
		text-align: center;
	}
	.button.primary {
		background: #e6fbff;
		border-color: #e6fbff;
		color: #073446;
	}
	.button.primary:hover {
		background: #fff;
	}

	/* ---- sections */
	main {
		display: grid;
		gap: clamp(3.5rem, 8vw, 6rem);
		padding: clamp(2rem, 5vw, 4rem) clamp(1.25rem, 4vw, 3rem) 5rem;
		max-width: 72rem;
		margin: 0 auto;
	}
	h2 {
		font-size: clamp(1.6rem, 3.4vw, 2.2rem);
	}
	.steps ol {
		list-style: none;
		padding: 0;
		margin: 1.5rem 0 0;
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
		gap: 1rem;
	}
	.steps li {
		display: grid;
		gap: 0.5rem;
		padding: 1.25rem;
		border-radius: 16px;
		background: rgb(14 90 115 / 0.28);
		border: 1px solid rgb(143 233 220 / 0.12);
	}
	.num {
		width: 2rem;
		height: 2rem;
		display: grid;
		place-items: center;
		border-radius: 50%;
		background: #8fe9dc;
		color: #073446;
		font-weight: 700;
		font-size: 0.9rem;
	}
	h3 {
		font-size: 1.08rem;
	}
	.steps p,
	.about p:not(.lede) {
		color: rgb(230 251 255 / 0.75);
		line-height: 1.55;
		font-size: 0.95rem;
	}
	.gallery {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr));
		gap: 0.75rem;
	}
	.gallery img {
		width: 100%;
		height: auto;
		aspect-ratio: 16 / 9;
		object-fit: cover;
		border-radius: 14px;
		display: block;
	}

	/* ---- leaderboard */
	.board {
		display: grid;
		grid-template-columns: 1fr minmax(16rem, 26rem) auto;
		align-items: center;
		gap: 1.5rem;
		padding: clamp(1.25rem, 3vw, 2rem);
		border-radius: 20px;
		background: linear-gradient(120deg, rgb(14 90 115 / 0.45), rgb(14 90 115 / 0.15));
		border: 1px solid rgb(143 233 220 / 0.15);
	}
	.sub {
		margin-top: 0.3rem;
		color: rgb(230 251 255 / 0.6);
		font-size: 0.9rem;
	}
	.board ol {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: 0.25rem;
		font-variant-numeric: tabular-nums;
	}
	.board li {
		display: grid;
		grid-template-columns: 1.75rem 1fr auto;
		padding: 0.35rem 0.6rem;
		border-radius: 8px;
		background: rgb(5 31 44 / 0.45);
	}
	.rank {
		opacity: 0.6;
	}
	.name {
		font-family: ui-monospace, Menlo, monospace;
	}
	.pts {
		color: #8fe9dc;
		font-weight: 600;
	}
	.empty {
		color: rgb(230 251 255 / 0.7);
	}
	@media (max-width: 760px) {
		.board {
			grid-template-columns: 1fr;
		}
	}

	/* ---- about */
	.about {
		display: grid;
		gap: 1.25rem;
	}
	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(17rem, 1fr));
		gap: 1rem;
	}
	article {
		display: grid;
		gap: 0.5rem;
		align-content: start;
		padding: 1.25rem;
		border-radius: 16px;
		border: 1px solid rgb(143 233 220 / 0.12);
	}

	footer {
		display: flex;
		gap: 1.5rem;
		flex-wrap: wrap;
		justify-content: center;
		padding: 2rem 1rem 3rem;
		border-top: 1px solid rgb(143 233 220 / 0.1);
		font-size: 0.9rem;
		color: rgb(230 251 255 / 0.6);
	}
	footer a {
		text-decoration: none;
	}
	footer a:hover {
		text-decoration: underline;
	}
</style>
