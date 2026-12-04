<script lang="ts">
	import { onMount } from 'svelte';
	import { asset, resolve } from '$app/paths';
	import { fetchLeaderboard, type LeaderboardEntry } from '#lib/api/client.ts';
	import { storedHandle } from '#lib/game/handle.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const LIMIT = 50;

	let entries = $state.raw<LeaderboardEntry[] | null>(null);
	let failed = $state(false);
	let me = $state<string | null>(null);
	let attempt = $state(0);

	onMount(() => {
		me = storedHandle(); // localStorage: browser only
	});

	// Refetch whenever the scope or day changes (or on "Try again"); a stale response
	// from an earlier request is dropped.
	$effect(() => {
		const scope = data.scope === 'all' ? {} : { challenge: data.day };
		void attempt;
		entries = null;
		failed = false;
		let current = true;
		void fetchLeaderboard(scope, LIMIT).then((board) => {
			if (!current) return;
			if (board) entries = board.entries;
			else failed = true;
		});
		return () => {
			current = false;
		};
	});

	const DAY_MS = 86_400_000;
	const shiftDay = (day: string, by: number) =>
		new Date(Date.parse(`${day}T00:00:00Z`) + by * DAY_MS).toISOString().slice(0, 10);

	const longDate = (day: string) =>
		new Date(`${day}T00:00:00Z`).toLocaleDateString('en-GB', {
			weekday: 'long',
			day: 'numeric',
			month: 'long',
			year: 'numeric',
			timeZone: 'UTC'
		});
	const shortDate = (iso: string) =>
		new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

	const isToday = $derived(data.day === data.today);
	const nextDay = $derived(shiftDay(data.day, 1));
	const meOnBoard = $derived(!!me && !!entries?.some((e) => e.handle === me));
</script>

<svelte:head>
	<title>Leaderboard · Safety Stop</title>
	<meta
		name="description"
		content="The best verified dives on Safety Stop: today's shared reef and all time."
	/>
</svelte:head>

<nav class="top">
	<a class="brand" href={resolve('/')}>
		<img src={asset('favicon-32.png')} alt="" width="24" height="24" />
		Safety Stop
	</a>
	<div class="links">
		<a href={resolve('/guide')}>Field guide</a>
		<a class="pill" href={resolve('/play')}>Dive</a>
	</div>
</nav>

<main>
	<header>
		<p class="kicker">The logbook</p>
		<h1>Leaderboard</h1>
		<p class="sub">
			Every score is verified: the server replays each dive log before it's listed. Each diver
			appears once, with their best dive.
		</p>
	</header>

	<div class="tabs" role="tablist" aria-label="Leaderboard">
		<a
			role="tab"
			aria-selected={data.scope === 'day'}
			class:active={data.scope === 'day'}
			href={resolve('/leaderboard/[[view]]', { view: isToday ? undefined : data.day })}
		>
			Daily reef
		</a>
		<a
			role="tab"
			aria-selected={data.scope === 'all'}
			class:active={data.scope === 'all'}
			href={resolve('/leaderboard/[[view]]', { view: 'all' })}
		>
			All time
		</a>
	</div>

	{#if data.scope === 'day'}
		<div class="days">
			<a
				class="step"
				href={resolve('/leaderboard/[[view]]', { view: shiftDay(data.day, -1) })}
				aria-label="Previous day"
			>
				‹
			</a>
			<div class="day">
				<b>{isToday ? "Today's reef" : longDate(data.day)}</b>
				<span>{isToday ? longDate(data.day) : 'Daily challenge'} · same reef for everyone</span>
			</div>
			{#if isToday}
				<span class="step disabled" aria-hidden="true">›</span>
			{:else}
				<a
					class="step"
					href={resolve('/leaderboard/[[view]]', {
						view: nextDay === data.today ? undefined : nextDay
					})}
					aria-label="Next day"
				>
					›
				</a>
			{/if}
		</div>
	{:else}
		<div class="days">
			<div class="day">
				<b>All time</b>
				<span>Best dive per diver, on any day's reef</span>
			</div>
		</div>
	{/if}

	<section class="board" aria-live="polite">
		{#if entries && entries.length}
			<ol>
				{#each entries as entry (entry.diveId)}
					<li class:me={entry.handle === me} class:podium={entry.rank <= 3}>
						<span class="rank">{entry.rank}</span>
						<span class="name">
							{entry.handle}
							{#if entry.handle === me}<em>you</em>{/if}
						</span>
						{#if data.scope === 'all'}<span class="when">{shortDate(entry.createdAt)}</span>{/if}
						<span class="pts">{entry.score}</span>
					</li>
				{/each}
			</ol>
		{:else if entries}
			<p class="empty">
				{data.scope === 'all'
					? 'No dives logged yet. Be the first.'
					: isToday
						? "No one has logged a dive on today's reef yet. Be the first."
						: 'No dives were logged on this reef.'}
			</p>
		{:else if failed}
			<p class="empty">
				The leaderboard is resting at the surface right now.
				<button type="button" onclick={() => attempt++}>Try again</button>
			</p>
		{:else}
			<p class="empty">Loading the logbook…</p>
		{/if}
	</section>

	<footer>
		{#if me}
			<p>
				You dive as <b>{me}</b>{#if entries && !meOnBoard}, not on this board yet{/if}. You can
				change your name after a dive.
			</p>
		{/if}
		<a class="button" href={resolve('/play')}>Dive today's reef</a>
	</footer>
</main>

<style>
	:global(body) {
		margin: 0;
		min-height: 100vh;
		color: #e6fbff;
		background:
			radial-gradient(120% 60% at 50% 0%, rgb(14 90 115 / 0.55), transparent 70%),
			linear-gradient(180deg, #06293a, #041c28 60%, #03121a);
		background-attachment: fixed;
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
	p,
	h1 {
		margin: 0;
	}

	.top {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 1rem clamp(1.25rem, 4vw, 3rem);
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
	.links a:not(.pill) {
		opacity: 0.75;
		text-decoration: none;
	}
	.pill {
		padding: 0.35rem 0.9rem;
		border-radius: 999px;
		background: #e6fbff;
		color: #073446;
		font-weight: 600;
		font-size: 0.92rem;
		text-decoration: none;
	}

	main {
		display: grid;
		gap: 1.25rem;
		width: min(40rem, 100% - 2.5rem);
		margin: 0 auto;
		padding: clamp(1.5rem, 5vw, 3rem) 0 4rem;
	}
	.kicker {
		color: #8fe9dc;
		font-size: 0.8rem;
		font-weight: 600;
		letter-spacing: 0.14em;
		text-transform: uppercase;
	}
	h1 {
		margin-top: 0.3rem;
		font-size: clamp(2.2rem, 6vw, 3.4rem);
		letter-spacing: -0.03em;
		line-height: 1.05;
	}
	.sub {
		margin-top: 0.6rem;
		color: rgb(230 251 255 / 0.7);
		line-height: 1.55;
	}

	.tabs {
		display: inline-flex;
		justify-self: start;
		padding: 0.25rem;
		border-radius: 999px;
		background: rgb(4 28 40 / 0.6);
		border: 1px solid rgb(143 233 220 / 0.15);
	}
	.tabs a {
		padding: 0.45rem 1.1rem;
		border-radius: 999px;
		font-size: 0.92rem;
		font-weight: 600;
		text-decoration: none;
		opacity: 0.7;
	}
	.tabs a.active {
		background: #8fe9dc;
		color: #063241;
		opacity: 1;
	}

	.days {
		display: flex;
		align-items: center;
		gap: 0.75rem;
	}
	.day {
		display: grid;
		flex: 1;
		gap: 0.15rem;
	}
	.day b {
		font-size: 1.15rem;
	}
	.day span {
		color: rgb(230 251 255 / 0.6);
		font-size: 0.85rem;
	}
	.step {
		display: grid;
		place-items: center;
		width: 2.2rem;
		height: 2.2rem;
		border-radius: 50%;
		border: 1px solid rgb(143 233 220 / 0.25);
		font-size: 1.3rem;
		line-height: 1;
		text-decoration: none;
	}
	.step:hover {
		background: rgb(143 233 220 / 0.12);
	}
	.step.disabled {
		opacity: 0.25;
	}

	.board {
		padding: clamp(0.75rem, 2.5vw, 1.25rem);
		border-radius: 20px;
		background: linear-gradient(160deg, rgb(14 90 115 / 0.45), rgb(14 90 115 / 0.12));
		border: 1px solid rgb(143 233 220 / 0.15);
	}
	ol {
		display: grid;
		gap: 0.3rem;
		margin: 0;
		padding: 0;
		list-style: none;
		font-variant-numeric: tabular-nums;
	}
	li {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		padding: 0.55rem 0.8rem;
		border-radius: 10px;
		background: rgb(4 28 40 / 0.5);
	}
	li.me {
		background: rgb(94 234 212 / 0.2);
		outline: 1px solid rgb(94 234 212 / 0.5);
	}
	.rank {
		width: 1.8rem;
		opacity: 0.6;
		font-weight: 600;
	}
	.podium .rank {
		opacity: 1;
		color: #fcd34d;
	}
	.name {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		font-family: ui-monospace, Menlo, monospace;
	}
	.name em {
		margin-left: 0.4rem;
		padding: 0.05rem 0.4rem;
		border-radius: 999px;
		background: #5eead4;
		color: #053241;
		font-family: system-ui, sans-serif;
		font-size: 0.7rem;
		font-style: normal;
		font-weight: 700;
		text-transform: uppercase;
		vertical-align: 0.1em;
	}
	.when {
		color: rgb(230 251 255 / 0.5);
		font-size: 0.85rem;
	}
	.pts {
		min-width: 3.5rem;
		color: #8fe9dc;
		font-weight: 700;
		text-align: right;
	}
	.empty {
		padding: 1rem 0.5rem;
		color: rgb(230 251 255 / 0.7);
		text-align: center;
	}
	.empty button {
		margin-left: 0.4rem;
		padding: 0;
		border: 0;
		background: none;
		color: #5eead4;
		font: inherit;
		text-decoration: underline;
		cursor: pointer;
	}

	footer {
		display: grid;
		justify-items: center;
		gap: 1rem;
		margin-top: 0.5rem;
		text-align: center;
		color: rgb(230 251 255 / 0.7);
		font-size: 0.92rem;
	}
	footer b {
		color: #e6fbff;
		font-family: ui-monospace, Menlo, monospace;
	}
	.button {
		padding: 0.8rem 1.6rem;
		border-radius: 999px;
		background: #8fe9dc;
		color: #063241;
		font-weight: 650;
		text-decoration: none;
	}
</style>
