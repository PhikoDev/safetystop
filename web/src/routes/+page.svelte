<script lang="ts">
	import { untrack } from 'svelte';
	import { asset, resolve } from '$app/paths';
	import { page } from '$app/state';
	import { todaysChallenge } from '#lib/sim/daily.ts';
	import { SPECIES, species } from '#lib/sim/species.ts';
	import Ocean from '#lib/landing/Ocean.svelte';
	import DepthRail from '#lib/landing/DepthRail.svelte';
	import {
		Tracked,
		clamp,
		ease,
		lerp,
		range,
		reveal,
		viewport
	} from '#lib/landing/scroll.svelte.ts';

	const REPO = 'https://github.com/PhikoDev/safetystop';
	const PORTFOLIO = 'https://phiko.dev';

	// ---------------------------------------------------------------- scroll set-up
	$effect(() => viewport.start());

	const hero = new Tracked();
	const city = new Tracked();
	const photo = new Tracked();
	const air = new Tracked();
	const stop = new Tracked();
	const boat = new Tracked();
	const logbook = new Tracked();

	/**
	 * The reader's dive: depth marks pinned to points on the page, interpolated by where
	 * the middle of the viewport is. Down to 18 m through the city, up to the 5 m stop
	 * (held for the whole chapter), then to the surface and the boat.
	 */
	const depth = $derived.by(() => {
		const probe = viewport.y + viewport.h / 2;
		const marks: [number, number][] = [
			[hero.top + hero.height * 0.35, 0],
			[city.top + city.height * 0.45, 12],
			[photo.top + photo.height * 0.5, 16],
			[air.top + air.height * 0.4, 18],
			[stop.top + viewport.h * 0.5, 5],
			[stop.top + stop.height - viewport.h * 0.5, 5],
			[boat.top + boat.height * 0.55, 0.4],
			[logbook.top, 0]
		];
		if (probe <= marks[0][0]) return 0;
		for (let i = 1; i < marks.length; i++) {
			const [y0, d0] = marks[i - 1];
			const [y1, d1] = marks[i];
			if (probe <= y1) return lerp(d0, d1, ease(clamp((probe - y0) / Math.max(1, y1 - y0))));
		}
		return 0;
	});
	let previous = 0;
	let trend = $state(0);
	let settle: ReturnType<typeof setTimeout> | undefined;
	$effect(() => {
		const d = depth;
		// Smoothed direction of travel; read the old value untracked so this effect only
		// re-runs when the depth changes, not when it writes the trend itself.
		trend = untrack(() => trend) * 0.7 + (d - previous) * 0.3;
		previous = d;
		// When the reader stops scrolling (or the depth holds, as at the stop): level.
		clearTimeout(settle);
		settle = setTimeout(() => (trend = 0), 250);
	});

	// ---------------------------------------------------------------- chapter values
	const heroP = $derived(hero.progress);
	const cityP = $derived(city.progress);
	const photoP = $derived(photo.progress);
	const airP = $derived(air.progress);
	const stopP = $derived(stop.progress);
	const boatP = $derived(boat.progress);

	/** Fade-and-rise style for a line that appears between two progress points. */
	const appear = (p: number, from: number, to: number) => {
		const t = ease(range(p, from, to));
		return `opacity: ${t}; transform: translateY(${(1 - t) * 24}px)`;
	};

	// The photo chapter: brackets close in, the strobe fires, the card slides in.
	const octopus = species('day-octopus');
	const bracketInset = $derived(lerp(4, 24, ease(range(photoP, 0.08, 0.45))));
	const locked = $derived(photoP > 0.45);
	const flash = $derived(Math.max(0, 1 - Math.abs(photoP - 0.53) / 0.04));
	const cardIn = $derived(ease(range(photoP, 0.58, 0.76)));
	const scoreIn = $derived(range(photoP, 0.55, 0.65));

	// Air: draining with depth, then a too-fast ascent and the alarm.
	const airBar = $derived(Math.round(lerp(200, 72, ease(range(airP, 0.05, 0.55)))));
	const ascent = $derived(range(airP, 0.55, 0.78));
	const alarm = $derived(airP > 0.66 && airP < 0.86);
	const RING = 2 * Math.PI * 54;

	// The safety stop: three minutes, scrolled.
	const stopLeft = $derived(Math.round(180 * (1 - range(stopP, 0.08, 0.88))));
	const stopDone = $derived(stopP >= 0.88);
	const ray = $derived(range(stopP, 0.28, 0.78));

	// A whitetip reef shark patrols past at 18 m, right to left, while the air drains.
	const reefShark = species('whitetip-reef-shark');
	const shark = $derived(range(airP, 0.04, 0.6));

	const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

	// ---------------------------------------------------------------- logbook
	const today = todaysChallenge();

	const highlights = [
		{
			title: 'One rule set, three implementations',
			text: 'Air, ascent rates, the safety stop, spawns and scoring are specified once. The game (TypeScript) and the server (C#) implement them independently; a Python reference generates the shared fixtures, so they agree to the bit.'
		},
		{
			title: 'Scores the server can trust',
			text: 'A dive is submitted as a compact log of depths and photos. The ASP.NET Core API replays it and rejects anything impossible, from teleporting to a manta photographed outside the minutes it was there.'
		},
		{
			title: 'A city built in code',
			text: 'Columns, walls, arches and the amphitheatre are modelled procedurally; each reef seed decides how the city decayed. One shared reef a day makes the challenge fair.'
		},
		{
			title: 'Real-time 3D on any device',
			text: 'Three.js with Threlte and SvelteKit: a physically based water surface, caustics, ambient occlusion and grading, an adaptive quality governor and touch controls.'
		}
	];

	const title = 'Safety Stop'.split('');
	const MANTA =
		'M32 19 C29.6 19 27.9 20.2 26.8 21.9 C21 24.8 13.4 28.6 6.5 34.6 C14.8 34.4 22.4 35.6 27.6 39.4 C29 40.6 30.2 42 30.9 43.6 L31.4 57 L32.6 57 L33.1 43.6 C33.8 42 35 40.6 36.4 39.4 C41.6 35.6 49.2 34.4 57.5 34.6 C50.6 28.6 43 24.8 37.2 21.9 C36.1 20.2 34.4 19 32 19 Z';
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

<Ocean {depth} />
<DepthRail {depth} {trend} />

<nav class="top">
	<a class="brand" href={resolve('/')}>
		<img src={asset('favicon-32.png')} alt="" width="24" height="24" />
		Safety Stop
	</a>
	<div class="links">
		<a href={REPO} rel="noopener">GitHub</a>
		<a href={PORTFOLIO}>phiko.dev</a>
		<a href={resolve('/guide')}>Field guide</a>
		<a href={resolve('/leaderboard/[[view]]', {})}>Leaderboard</a>
		<a class="pill" href={resolve('/play')}>Dive</a>
	</div>
</nav>

<!-- 1 · The surface -------------------------------------------------------------- -->
<header class="hero" bind:this={hero.el}>
	<div class="surface" aria-hidden="true">
		<div class="waves"></div>
		<!-- The dive boat as a diver sees it: only the hull below the waterline, pressed into
		     the surface, mirrored faintly in its underside (total internal reflection), its
		     shadow cut out of the light, and the anchor line running down from the bow. -->
		<svg class="boat" viewBox="0 0 240 120" style:translate="0 {heroP * -40}px">
			<defs>
				<linearGradient id="hull" x1="0" y1="40" x2="0" y2="62" gradientUnits="userSpaceOnUse">
					<stop offset="0" stop-color="#1f5566" />
					<stop offset="0.35" stop-color="#123c4b" />
					<stop offset="1" stop-color="#082430" />
				</linearGradient>
				<linearGradient id="shade" x1="0" y1="60" x2="0" y2="300" gradientUnits="userSpaceOnUse">
					<stop offset="0" stop-color="#05202b" stop-opacity="0.38" />
					<stop offset="1" stop-color="#05202b" stop-opacity="0" />
				</linearGradient>
				<filter id="shade-soft" x="-40%" y="-10%" width="180%" height="120%">
					<feGaussianBlur stdDeviation="9" />
				</filter>
				<linearGradient id="mirror" x1="0" y1="40" x2="0" y2="24" gradientUnits="userSpaceOnUse">
					<stop offset="0" stop-color="white" stop-opacity="0.2" />
					<stop offset="1" stop-color="white" stop-opacity="0" />
				</linearGradient>
				<mask id="mirror-fade">
					<rect x="0" y="0" width="240" height="40" fill="url(#mirror)" />
				</mask>
				<linearGradient id="rope" x1="0" y1="44" x2="0" y2="760" gradientUnits="userSpaceOnUse">
					<stop offset="0" stop-color="rgb(216 201 143 / 0.75)" />
					<stop offset="1" stop-color="rgb(216 201 143 / 0)" />
				</linearGradient>
				<filter id="water-soft" x="-5%" y="-20%" width="110%" height="140%">
					<feGaussianBlur stdDeviation="0.45" />
				</filter>
				<g id="hull-shape">
					<!-- Transom at the stern (left), a long keel, the bow rising to the waterline. -->
					<path d="M16 40 L226 40 C219 50 205 60 180 64 Q124 70 62 67 Q30 65 19 56 Z" />
				</g>
			</defs>
			<!-- Shadow: a column of darker water below the hull, along the slant of the rays. -->
			<path d="M30 62 L180 64 L120 300 L-30 300 Z" fill="url(#shade)" filter="url(#shade-soft)" />
			<g filter="url(#water-soft)">
				<g mask="url(#mirror-fade)">
					<use href="#hull-shape" fill="#0f3a49" transform="matrix(1 0 0 -0.55 0 62)" />
				</g>
				<use href="#hull-shape" fill="url(#hull)" />
				<!-- The surface where it meets the hull: a bright seam between boat and reflection. -->
				<path d="M8 40 L232 40" stroke="#e6fbff" stroke-opacity="0.55" stroke-width="0.9" />
				<!-- Boot stripe catching the light at the waterline, and the keel. -->
				<path d="M18 41.6 L221 41.6" stroke="#5fa9ba" stroke-opacity="0.35" stroke-width="1" />
				<path d="M46 66.4 Q120 70.4 180 64.2" stroke="#041a23" stroke-width="1.8" fill="none" />
				<!-- Chine: where the flat bottom meets the topsides, catching a little light. -->
				<path
					d="M24 50 Q110 55 214 46"
					stroke="#2c6c7e"
					stroke-opacity="0.45"
					stroke-width="0.8"
					fill="none"
				/>
				<!-- Rudder and propeller under the stern. -->
				<path d="M26 58 L33 59.5 L32 75 L25 73.5 Z" fill="#0a2b37" />
				<path d="M34 65 L50 66" stroke="#0a2b37" stroke-width="1.5" />
				<ellipse cx="38" cy="65.5" rx="1.4" ry="4.6" fill="#0d3240" />
				<!-- Swim ladder hanging off the stern. -->
				<g stroke="#2a6274" stroke-width="0.9" stroke-linecap="round">
					<path d="M9 38 L9 76 M15 38 L15 76" />
					<path d="M9 48 L15 48 M9 56 L15 56 M9 64 L15 64 M9 72 L15 72" />
				</g>
			</g>
			<!-- The anchor line, leaving the bow at a slight angle. -->
			<path d="M216 47 L248 760" stroke="url(#rope)" stroke-width="1.1" fill="none" />
		</svg>
	</div>
	<div
		class="intro"
		style="transform: translateY({heroP * 120}px); opacity: {1 - range(heroP, 0.1, 0.6)}"
	>
		<p class="eyebrow">An underwater photo safari</p>
		<h1 aria-label="Safety Stop">
			{#each title as ch, i (i)}
				<span style:animation-delay="{0.15 + i * 0.045}s">{ch === ' ' ? ' ' : ch}</span>
			{/each}
		</h1>
		<p class="tagline">Shoot the reef. Watch your air. Don't skip the stop.</p>
		<div class="actions">
			<a class="button primary" href={resolve('/play')}>Dive today's reef</a>
		</div>
	</div>
	<div class="interlude" aria-hidden="true" style={appear(heroP, 0.55, 0.8)}>
		<svg class="school" viewBox="0 0 400 120" style:translate="{lerp(60, -60, heroP)}vw 0">
			{#each [[20, 40, 1], [70, 22, 0.8], [110, 60, 0.9], [160, 34, 0.7], [210, 72, 0.85], [250, 18, 0.75], [300, 50, 0.95], [350, 30, 0.7]] as [x, y, k], i (i)}
				<path
					transform="translate({x} {y}) scale({k})"
					d="M0 10 C10 0 30 0 40 10 C30 20 10 20 0 10 Z M40 10 L52 2 L50 10 L52 18 Z"
				/>
			{/each}
		</svg>
		<p>The light fades. Somewhere below, the city.</p>
	</div>
	<div class="descend" style:opacity={1 - range(heroP, 0, 0.2)} aria-hidden="true">
		<span>Scroll to descend</span>
		<span class="chevron">⌄</span>
	</div>
	<div class="bubbles" aria-hidden="true">
		{#each Array.from({ length: 12 }, (_, i) => i) as i (i)}
			<span
				style:left="{8 + ((i * 37) % 84)}%"
				style:animation-delay="{-(i * 1.3)}s"
				style:--s="{6 + (i % 4) * 4}px"
			></span>
		{/each}
	</div>
</header>

<!-- 2 · The city ----------------------------------------------------------------- -->
<section class="chapter" bind:this={city.el}>
	<div class="pin">
		<div
			class="frame"
			style="opacity: {lerp(0.15, 1, ease(range(cityP, 0, 0.45)))}; transform: scale({lerp(
				1.22,
				1,
				ease(range(cityP, 0, 0.6))
			)})"
		>
			<img src={asset('media/temple.webp')} alt="A ruined Greek temple on a stepped platform" />
			<img
				src={asset('media/wreck.webp')}
				alt="The ribs of an ancient ship among scattered amphorae"
				style:opacity={range(cityP, 0.66, 0.8)}
			/>
			<div class="haze" style:opacity={1 - range(cityP, 0, 0.5)}></div>
		</div>
		<div class="copy">
			<p class="kicker" style={appear(cityP, 0.04, 0.14)}>12 metres</p>
			<h2 style={appear(cityP, 0.1, 0.22)}>A city the sea took back.</h2>
			<p style={appear(cityP, 0.3, 0.42)}>
				A temple on the high ground, a colonnaded avenue, an amphitheatre and the houses around
				them, overgrown with coral and home to {SPECIES.length} species.
			</p>
			<p class="aside" style={appear(cityP, 0.7, 0.82)}>
				…and the ships that never made it home, their amphorae still scattered in the sand.
			</p>
		</div>
	</div>
</section>

<!-- 3 · The photograph ----------------------------------------------------------- -->
<section class="chapter" bind:this={photo.el}>
	<div class="pin">
		<div class="viewfinder" style:transform="scale({lerp(0.92, 1, ease(range(photoP, 0, 0.3)))})">
			<img src={asset('media/octopus.webp')} alt="A day octopus beside fallen masonry" />
			<div class="brackets" class:locked style:inset="{bracketInset}% {bracketInset * 1.3}%">
				<span></span><span></span><span></span><span></span>
			</div>
			<p class="focus" style:opacity={range(photoP, 0.38, 0.45)}>
				{octopus.name} · {locked ? `${octopus.points} pts` : 'focusing…'}
			</p>
			<div class="flash" style:opacity={flash}></div>
			<p
				class="score"
				style="opacity: {scoreIn * (1 - range(photoP, 0.82, 0.9))}; transform: translateY({(1 -
					scoreIn) *
					20}px) scale({lerp(0.8, 1, scoreIn)})"
			>
				+{octopus.points}
			</p>
		</div>
		<aside class="card" style="opacity: {cardIn}; transform: translateX({(1 - cardIn) * 110}%)">
			<span class="rarity">{octopus.rarity}</span>
			<h3>{octopus.name}</h3>
			<p class="sci">{octopus.scientificName}</p>
			<p>{octopus.fact}</p>
		</aside>
		<div class="copy narrow">
			<p class="kicker" style={appear(photoP, 0, 0.08)}>16 metres</p>
			<h2 style={appear(photoP, 0.02, 0.14)}>Get close. Centre it. Don't rush.</h2>
			<p style={appear(photoP, 0.18, 0.3)}>
				You get one roll of 36 shots. Every photo is graded on rarity × distance × framing. Charge a
				school and it scatters; rush a shy octopus and it hides. Fleeing animals don't count.
			</p>
		</div>
	</div>
</section>

<!-- 4 · Air and ascent ----------------------------------------------------------- -->
<section class="chapter" bind:this={air.el}>
	<div class="pin split">
		<svg
			class="shark"
			viewBox="0 0 200 80"
			role="img"
			aria-label="{reefShark.name} swimming past"
			style:left="{lerp(115, -35, shark)}%"
			style:top="{lerp(24, 30, shark) + Math.sin(shark * Math.PI * 2) * 2}%"
			style:opacity={shark > 0 && shark < 1 ? 0.92 : 0}
		>
			<g class="tail">
				<path
					d="M150 34 C160 33 168 35 172 38 L197 9 C193 23 189 33 186 41 L195 66 C185 56 176 49 170 46 C162 47 155 47 150 46 Z"
				/>
				<path class="tip" d="M197 9 C195 15 193 20 191 24 L186 19 Z" />
			</g>
			<path
				d="M3 41 C12 33 30 28 56 27 C64 27 70 27 76 27 L92 6 C95 4 98 6 98 10 L99 28 C120 30 140 32 155 34 L156 46 C140 48 124 50 108 52 L110 62 L98 53 C88 54 78 54 70 54 L54 75 C50 74 49 70 50 66 L52 54 C34 52 16 48 3 41 Z"
			/>
			<path class="tip" d="M92 6 C95 4 98 6 98 10 L98 16 L88 11 Z" />
			<circle class="eye" cx="17" cy="38" r="1.3" />
		</svg>
		<div class="gauges">
			<svg class="ring" viewBox="0 0 128 128" aria-hidden="true">
				<circle cx="64" cy="64" r="54" class="track" />
				<circle
					cx="64"
					cy="64"
					r="54"
					class="fill"
					class:low={airBar < 90}
					stroke-dasharray={RING}
					stroke-dashoffset={RING * (1 - airBar / 200)}
				/>
			</svg>
			<div class="ring-label">
				<span class="big">{airBar}</span>
				<span>bar</span>
			</div>
			<div class="ascent" class:alarm>
				<span class="bar violation" style:--f={clamp(ascent * 3 - 2)}></span>
				<span class="bar caution" style:--f={clamp(ascent * 3 - 1)}></span>
				<span class="bar" style:--f={Math.min(1, ascent * 3)}></span>
				<span class="ascent-label">
					{alarm ? 'SLOW DOWN' : airP > 0.86 ? 'ascent OK' : 'ascent'}
				</span>
			</div>
		</div>
		<div class="copy">
			<p class="kicker" style={appear(airP, 0, 0.08)}>18 metres</p>
			<h2 style={appear(airP, 0.02, 0.14)}>Every breath costs more down here.</h2>
			<p style={appear(airP, 0.16, 0.28)}>
				At 18 metres the water presses with 2.8 bar, so each breath empties nearly three times as
				much of your cylinder as at the surface. Your dive computer counts it down.
			</p>
			<p class="aside" style={appear(airP, 0.3, 0.4)}>
				Keep an eye on the blue: a {reefShark.name.toLowerCase()} patrols the edge of the city. Worth
				{reefShark.points} points, if you can keep up.
			</p>
			<p style={appear(airP, 0.52, 0.62)}>
				Head up too fast and it warns you: faster than 9 m/min is a caution, faster than 18 is a
				violation, and it costs points.
			</p>
		</div>
	</div>
</section>

<!-- 5 · The safety stop ---------------------------------------------------------- -->
<section class="chapter stop" bind:this={stop.el}>
	<div class="pin center">
		<svg
			class="eagle"
			viewBox="0 0 64 64"
			aria-hidden="true"
			style:left="{lerp(-20, 120, ray)}%"
			style:top="{lerp(24, 14, ray) + Math.sin(ray * Math.PI * 3) * 3}%"
			style:opacity={ray > 0 && ray < 1 ? 0.9 : 0}
		>
			<path d={MANTA} />
		</svg>
		<div class="stopwatch" class:done={stopDone}>
			<svg viewBox="0 0 128 128" aria-hidden="true">
				<circle cx="64" cy="64" r="54" class="track" />
				<circle
					cx="64"
					cy="64"
					r="54"
					class="fill"
					stroke-dasharray={RING}
					stroke-dashoffset={RING * (stopLeft / 180)}
				/>
			</svg>
			<div class="stop-label">
				<span class="small">safety stop · 5 m</span>
				<span class="big">{stopDone ? '✓' : clock(stopLeft)}</span>
			</div>
		</div>
		<div class="copy centered">
			<h2 style={appear(stopP, 0.02, 0.1)}>Hold here for three minutes.</h2>
			<p
				style="{appear(stopP, 0.12, 0.22)}; opacity: {range(stopP, 0.12, 0.22) *
					(1 - range(stopP, 0.84, 0.88))}"
			>
				The quiet part of every dive. In the game too: the reef goes calm, and if you're lucky,
				something glides past.
			</p>
			<p class="done-line" style={appear(stopP, 0.88, 0.94)}>Stop complete · +50</p>
		</div>
	</div>
</section>

<!-- 6 · Back to the boat --------------------------------------------------------- -->
<section class="chapter short" bind:this={boat.el}>
	<div class="pin">
		<div
			class="frame"
			style="opacity: {lerp(0.3, 1, range(boatP, 0, 0.4))}; transform: scale({lerp(
				1.25,
				1,
				ease(range(boatP, 0, 0.7))
			)})"
		>
			<img
				src={asset('media/boat.webp')}
				alt="The dive boat seen from below, its anchor line leading down"
			/>
		</div>
		<div class="copy">
			<h2 style={appear(boatP, 0.05, 0.2)}>Follow the anchor line up.</h2>
			<p style={appear(boatP, 0.25, 0.4)}>
				Your computer points to the boat. Surface beside it, or the crew comes looking for you.
			</p>
			<p class="done-line" style={appear(boatP, 0.6, 0.75)}>Back on the boat.</p>
		</div>
	</div>
</section>

<!-- 7 · The logbook -------------------------------------------------------------- -->
<main class="deck" bind:this={logbook.el}>
	<section class="board" use:reveal>
		<div>
			<p class="kicker">The logbook</p>
			<h2>Today's reef</h2>
			<p class="sub">Daily challenge · {today.date} · the same reef for everyone</p>
		</div>
		<div class="actions">
			<a class="button" href={resolve('/leaderboard/[[view]]', {})}>See the leaderboard</a>
			<a class="button primary" href={resolve('/play')}>Dive it</a>
		</div>
	</section>

	<section class="about">
		<p class="kicker" use:reveal>Behind the dive</p>
		<h2 use:reveal>About this project</h2>
		<p class="lede" use:reveal>
			Built by a frontend developer and PADI Divemaster with 500+ dives, as a portfolio piece and a
			way to learn C# and .NET properly. The rules come from real diving; the code is open.
		</p>
		<div class="grid">
			{#each highlights as h, i (h.title)}
				<article use:reveal style:transition-delay="{i * 90}ms">
					<h3>{h.title}</h3>
					<p>{h.text}</p>
				</article>
			{/each}
		</div>
		<div class="actions" use:reveal>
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
		color: #e6fbff;
		background: #041c28;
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
	h3,
	p {
		margin: 0;
	}
	h2 {
		font-size: clamp(1.8rem, 4.2vw, 3rem);
		letter-spacing: -0.025em;
		line-height: 1.05;
	}

	/* Scroll reveals (the `reveal` action adds .reveal, then .in when visible). */
	:global(.reveal) {
		opacity: 0;
		transform: translateY(28px);
		transition:
			opacity 0.9s cubic-bezier(0.2, 0.8, 0.2, 1),
			transform 0.9s cubic-bezier(0.2, 0.8, 0.2, 1);
	}
	:global(.reveal.in) {
		opacity: 1;
		transform: none;
	}

	/* ---- nav */
	.top {
		position: fixed;
		inset: 0 0 auto;
		z-index: 10;
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 1rem clamp(1.25rem, 4vw, 3rem);
		background: linear-gradient(180deg, rgb(4 28 40 / 0.55), transparent);
	}
	.brand {
		display: inline-flex;
		gap: 0.6rem;
		align-items: center;
		font-weight: 650;
		text-decoration: none;
	}
	.brand img {
		border-radius: 6px;
	}
	.links {
		display: flex;
		gap: 1.2rem;
		align-items: center;
		font-size: 0.92rem;
	}
	.links a {
		text-decoration: none;
		opacity: 0.85;
	}
	.links a:hover {
		opacity: 1;
	}
	.pill {
		padding: 0.35rem 0.9rem;
		border-radius: 999px;
		background: #e6fbff;
		color: #073446;
		font-weight: 600;
		opacity: 1 !important;
	}

	/* ---- buttons */
	.actions {
		display: flex;
		gap: 0.75rem;
		flex-wrap: wrap;
	}
	.button {
		display: inline-block;
		padding: 0.8rem 1.5rem;
		border-radius: 999px;
		border: 1px solid rgb(230 251 255 / 0.45);
		font-weight: 600;
		text-decoration: none;
		text-align: center;
		transition:
			background 0.2s,
			transform 0.2s;
	}
	.button:hover {
		background: rgb(230 251 255 / 0.1);
		transform: translateY(-2px);
	}
	.button.primary {
		background: #e6fbff;
		border-color: #e6fbff;
		color: #073446;
	}

	/* ---- hero */
	.hero {
		position: relative;
		height: 125svh;
		overflow: hidden;
	}
	.surface {
		position: absolute;
		inset: 0 0 auto;
		height: 34vh;
		background: linear-gradient(180deg, #bfeefa 0%, rgb(143 211 234 / 0.5) 60%, transparent 100%);
	}
	.waves {
		position: absolute;
		inset: auto -50% 30% -50%;
		height: 30px;
		background: radial-gradient(
				ellipse 40px 10px at 50% 0,
				rgb(255 255 255 / 0.55),
				transparent 70%
			)
			0 0 / 80px 30px repeat-x;
		animation: waves 6s linear infinite;
		opacity: 0.7;
	}
	@keyframes waves {
		to {
			transform: translateX(80px);
		}
	}
	.boat {
		/* Sized by --w; the waterline (y = 40 of the 240 × 120 viewBox) sits on the
		   surface highlight, which is 30 px above 70 % of the surface band (23.8vh). */
		--w: min(34vw, 360px);
		position: absolute;
		top: calc(23.8vh - 30px - var(--w) * 40 / 240);
		left: 56%;
		width: var(--w);
		overflow: visible;
		transform-origin: 50% 33%;
		animation: bob 5.5s ease-in-out infinite;
	}
	@keyframes bob {
		50% {
			transform: translateY(1.5px) rotate(0.5deg);
		}
	}
	.intro {
		position: sticky;
		top: 0;
		height: 100svh;
		display: grid;
		align-content: center;
		gap: 1rem;
		padding: 0 clamp(1.25rem, 8vw, 7rem);
		max-width: 52rem;
		will-change: transform, opacity;
	}
	.eyebrow,
	.kicker {
		text-transform: uppercase;
		letter-spacing: 0.16em;
		font-size: 0.78rem;
		color: #8fe9dc;
	}
	h1 {
		font-size: clamp(3.4rem, 11vw, 8rem);
		line-height: 0.9;
		letter-spacing: -0.04em;
		display: flex;
		flex-wrap: wrap;
		color: #072f42;
	}
	h1 span {
		display: inline-block;
		animation: rise 0.9s cubic-bezier(0.2, 0.8, 0.2, 1) both;
	}
	@keyframes rise {
		from {
			opacity: 0;
			transform: translateY(0.5em) rotate(4deg);
		}
	}
	.tagline {
		font-size: clamp(1.1rem, 2.4vw, 1.5rem);
		font-weight: 600;
		color: #0b3a4d;
		animation: fade 1s 0.8s both;
	}
	.intro .eyebrow {
		color: #0e5a73;
	}
	.intro .actions {
		animation: fade 1s 1s both;
	}
	.intro .button:not(.primary) {
		border-color: rgb(7 47 66 / 0.5);
		color: #072f42;
	}
	.intro .button.primary {
		background: #072f42;
		border-color: #072f42;
		color: #e6fbff;
	}
	@keyframes fade {
		from {
			opacity: 0;
			transform: translateY(12px);
		}
	}
	.descend {
		position: fixed;
		bottom: 1.6rem;
		left: 50%;
		translate: -50% 0;
		display: grid;
		justify-items: center;
		font-size: 0.8rem;
		letter-spacing: 0.1em;
		text-transform: uppercase;
		pointer-events: none;
	}
	.interlude {
		position: absolute;
		left: 0;
		right: 0;
		bottom: 8%;
		display: grid;
		justify-items: center;
		gap: 1.5rem;
		text-align: center;
	}
	.interlude p {
		font-size: clamp(1.2rem, 2.6vw, 1.7rem);
		font-weight: 550;
		color: rgb(230 251 255 / 0.85);
	}
	.school {
		width: min(60vw, 560px);
		fill: rgb(4 28 40 / 0.55);
	}
	.chevron {
		font-size: 1.4rem;
		animation: nudge 1.6s ease-in-out infinite;
	}
	@keyframes nudge {
		50% {
			transform: translateY(6px);
		}
	}
	.bubbles span {
		position: absolute;
		bottom: -20px;
		width: var(--s);
		height: var(--s);
		border-radius: 50%;
		border: 1px solid rgb(220 248 255 / 0.6);
		animation: bubble 9s linear infinite;
	}
	@keyframes bubble {
		to {
			transform: translate(18px, -140svh);
		}
	}

	/* ---- chapters: tall sections with a pinned panel inside */
	.chapter {
		position: relative;
		height: 260svh;
	}
	.chapter.stop {
		height: 380svh;
	}
	.chapter.short {
		height: 200svh;
	}
	.pin {
		position: sticky;
		top: 0;
		height: 100svh;
		overflow: hidden;
		display: grid;
		align-items: center;
	}
	.frame {
		position: absolute;
		inset: 0;
		will-change: transform, opacity;
	}
	.frame img {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.frame::after {
		content: '';
		position: absolute;
		inset: 0;
		background: linear-gradient(
			90deg,
			rgb(4 28 40 / 0.85) 0%,
			rgb(4 28 40 / 0.3) 55%,
			transparent 100%
		);
	}
	.haze {
		position: absolute;
		inset: 0;
		background: #0e5a73;
	}
	.copy {
		position: relative;
		display: grid;
		gap: 1.1rem;
		max-width: 34rem;
		padding: 0 clamp(1.25rem, 4vw, 3rem) 0 clamp(5.5rem, 12vw, 9rem);
	}
	.copy p {
		font-size: 1.08rem;
		line-height: 1.6;
		color: rgb(230 251 255 / 0.85);
	}
	.copy .aside {
		font-style: italic;
	}
	.copy.narrow {
		max-width: min(30vw, 24rem);
		padding-right: 0;
	}
	.done-line {
		font-weight: 650;
		color: #5eead4 !important;
		font-size: 1.25rem !important;
	}

	/* photo chapter */
	.viewfinder {
		position: absolute;
		left: 50%;
		top: 50%;
		width: min(54vw, 900px);
		aspect-ratio: 16 / 9;
		left: auto;
		right: clamp(1.25rem, 4vw, 3rem);
		translate: 0 -50%;
		border-radius: 18px;
		overflow: hidden;
		box-shadow: 0 30px 80px rgb(0 0 0 / 0.45);
	}
	.viewfinder img {
		width: 100%;
		height: 100%;
		object-fit: cover;
		display: block;
	}
	.brackets {
		position: absolute;
	}
	.brackets span {
		position: absolute;
		width: 26px;
		height: 26px;
		border: 2px solid rgb(255 255 255 / 0.85);
		transition: border-color 0.2s;
	}
	.brackets.locked span {
		border-color: #5eead4;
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
	.focus {
		position: absolute;
		left: 50%;
		bottom: 10%;
		translate: -50% 0;
		padding: 0.3rem 0.8rem;
		border-radius: 999px;
		background: rgb(4 20 28 / 0.7);
		font-size: 0.85rem;
		color: #5eead4;
		white-space: nowrap;
	}
	.flash {
		position: absolute;
		inset: 0;
		background: #fff;
		pointer-events: none;
	}
	.score {
		position: absolute;
		right: 6%;
		top: 8%;
		font:
			800 clamp(2.4rem, 6vw, 4.5rem) / 1 ui-monospace,
			Menlo,
			monospace;
		color: #5eead4;
		text-shadow: 0 4px 30px rgb(0 0 0 / 0.5);
	}
	.card {
		position: absolute;
		right: clamp(2rem, 6vw, 5rem);
		bottom: 6vh;
		width: min(22rem, 80vw);
		display: grid;
		gap: 0.4rem;
		padding: 1.1rem 1.2rem;
		border-radius: 16px;
		background: rgb(4 20 28 / 0.85);
		border: 1px solid rgb(143 233 220 / 0.2);
		backdrop-filter: blur(8px);
		font-size: 0.92rem;
		line-height: 1.5;
	}
	.rarity {
		justify-self: start;
		padding: 0.1rem 0.55rem;
		border-radius: 6px;
		background: #4c3b8f;
		font-size: 0.7rem;
		font-weight: 700;
		letter-spacing: 0.1em;
		text-transform: uppercase;
	}
	.sci {
		font-style: italic;
		opacity: 0.7;
	}

	/* air chapter */
	.split {
		grid-template-columns: minmax(16rem, 1fr) minmax(18rem, 34rem);
		gap: clamp(1.5rem, 5vw, 5rem);
		padding-left: clamp(5.5rem, 12vw, 9rem);
		padding-right: clamp(1.25rem, 4vw, 3rem);
	}
	.split .copy {
		padding: 0;
	}
	.gauges {
		position: relative;
		justify-self: center;
		width: min(34vw, 360px);
		aspect-ratio: 1;
	}
	.ring,
	.stopwatch svg {
		width: 100%;
		height: 100%;
		rotate: -90deg;
	}
	.track {
		fill: none;
		stroke: rgb(230 251 255 / 0.12);
		stroke-width: 7;
	}
	.fill {
		fill: none;
		stroke: #5eead4;
		stroke-width: 7;
		stroke-linecap: round;
		transition: stroke 0.3s;
	}
	.fill.low {
		stroke: #fbbf24;
	}
	.ring-label,
	.stop-label {
		position: absolute;
		inset: 0;
		display: grid;
		place-content: center;
		justify-items: center;
		font-family: ui-monospace, Menlo, monospace;
	}
	.big {
		font-size: clamp(2.4rem, 6vw, 4.2rem);
		font-weight: 700;
		font-variant-numeric: tabular-nums;
		line-height: 1;
	}
	.ascent {
		position: absolute;
		right: -2.4rem;
		bottom: 6%;
		display: grid;
		gap: 4px;
		justify-items: center;
	}
	.bar {
		width: 14px;
		height: 30px;
		border-radius: 3px;
		background: linear-gradient(0deg, #5eead4 calc(var(--f) * 100%), rgb(230 251 255 / 0.12) 0);
	}
	.bar.caution {
		background: linear-gradient(0deg, #fbbf24 calc(var(--f) * 100%), rgb(230 251 255 / 0.12) 0);
	}
	.bar.violation {
		background: linear-gradient(0deg, #f87171 calc(var(--f) * 100%), rgb(230 251 255 / 0.12) 0);
	}
	.ascent-label {
		font:
			600 0.65rem ui-monospace,
			Menlo,
			monospace;
		letter-spacing: 0.08em;
		white-space: nowrap;
	}
	.ascent.alarm .ascent-label {
		color: #f87171;
		animation: blink 0.5s steps(2) infinite;
	}
	@keyframes blink {
		50% {
			opacity: 0.2;
		}
	}

	/* stop chapter */
	.center {
		justify-items: center;
		align-content: center;
		gap: 2rem;
	}
	.stopwatch {
		position: relative;
		width: min(42vw, 320px);
		aspect-ratio: 1;
	}
	.small {
		font-size: 0.72rem;
		letter-spacing: 0.12em;
		text-transform: uppercase;
		opacity: 0.75;
	}
	.copy.centered {
		text-align: center;
		justify-items: center;
		padding: 0 1.25rem;
	}
	.shark {
		position: absolute;
		width: min(36vw, 400px);
		translate: -50% -50%;
		fill: #0a3242;
		filter: drop-shadow(0 18px 26px rgb(0 0 0 / 0.35));
		transition: opacity 0.3s;
		pointer-events: none;
	}
	.shark .tip {
		fill: #dfeef0;
		opacity: 0.85;
	}
	.shark .eye {
		fill: #021118;
	}
	.shark .tail {
		transform-box: view-box;
		transform-origin: 152px 40px;
		animation: beat 1.6s ease-in-out infinite alternate;
	}
	@keyframes beat {
		from {
			transform: skewY(-7deg) scaleX(0.96);
		}
		to {
			transform: skewY(7deg) scaleX(1);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.shark .tail {
			animation: none;
		}
	}
	.eagle {
		position: absolute;
		width: min(30vw, 340px);
		fill: #0b3445;
		translate: -50% -50%;
		rotate: 90deg;
		filter: drop-shadow(0 20px 30px rgb(0 0 0 / 0.35));
		transition: opacity 0.3s;
	}

	/* ---- logbook and about */
	.deck {
		display: grid;
		gap: clamp(4rem, 10vw, 7rem);
		max-width: 72rem;
		margin: 0 auto;
		padding: 6rem clamp(1.25rem, 4vw, 3rem) 5rem clamp(5.5rem, 10vw, 7rem);
	}
	.board {
		display: grid;
		grid-template-columns: 1fr auto;
		align-items: center;
		gap: 1.5rem;
		padding: clamp(1.25rem, 3vw, 2rem);
		border-radius: 20px;
		background: linear-gradient(120deg, rgb(14 90 115 / 0.5), rgb(14 90 115 / 0.15));
		border: 1px solid rgb(143 233 220 / 0.15);
	}
	.board h2 {
		font-size: clamp(1.6rem, 3vw, 2.2rem);
	}
	.sub {
		margin-top: 0.3rem;
		color: rgb(230 251 255 / 0.6);
		font-size: 0.9rem;
	}
	.about {
		display: grid;
		gap: 1.25rem;
	}
	.lede {
		font-size: 1.1rem;
		line-height: 1.6;
		max-width: 42rem;
		color: rgb(230 251 255 / 0.85);
	}
	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr));
		gap: 1rem;
	}
	article {
		display: grid;
		gap: 0.5rem;
		align-content: start;
		padding: 1.25rem;
		border-radius: 16px;
		background: rgb(4 28 40 / 0.45);
		border: 1px solid rgb(143 233 220 / 0.12);
	}
	article h3 {
		font-size: 1.05rem;
	}
	article p {
		color: rgb(230 251 255 / 0.75);
		line-height: 1.55;
		font-size: 0.94rem;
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

	/* ---- small screens */
	@media (max-width: 760px) {
		.links a:not(.pill) {
			display: none;
		}
		.copy,
		.split,
		.deck {
			padding-left: 1.25rem;
		}
		.split {
			grid-template-columns: 1fr;
			align-content: center;
		}
		.gauges {
			width: 52vw;
		}
		.viewfinder {
			width: 92vw;
			left: 4vw;
			right: auto;
			top: 64%;
			translate: 0 -50%;
		}
		/* Full-bleed chapters: text low on the screen over a dark fade, clear of the nav. */
		.pin > .copy:not(.narrow):not(.centered) {
			align-self: end;
			margin-bottom: 9vh;
		}
		.frame::after {
			background: linear-gradient(
				0deg,
				rgb(4 28 40 / 0.92) 0%,
				rgb(4 28 40 / 0.4) 55%,
				transparent 100%
			);
		}
		.copy.narrow {
			max-width: none;
			align-self: start;
			margin-top: 15vh;
			padding-right: 1.25rem;
		}
		.card {
			bottom: 3vh;
		}
		.board {
			grid-template-columns: 1fr;
		}
		.boat {
			--w: 62vw;
			left: 34%;
		}
	}

	/* ---- reduced motion: no ambient loops or reveals; scroll-driven states still follow */
	@media (prefers-reduced-motion: reduce) {
		.waves,
		.boat,
		.chevron,
		.bubbles span,
		h1 span,
		.tagline,
		.intro .actions {
			animation: none;
		}
		:global(.reveal) {
			opacity: 1;
			transform: none;
			transition: none;
		}
	}
</style>
