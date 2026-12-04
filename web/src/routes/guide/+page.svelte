<script lang="ts">
	import { asset, resolve } from '$app/paths';
	import { fieldGuide } from '#lib/guide/store.svelte.ts';
	import { milestones, rarityProgress } from '#lib/guide/collection.ts';
	import { GUIDE, RED_LIST, THREATENED } from '#lib/guide/entries.ts';
	import { SPECIES, type Rarity, type Species } from '#lib/sim/species.ts';

	/**
	 * The field guide: every species on the reef, as a card. Photographed ones show the
	 * player's best shot and what there is to know about the animal; the rest are
	 * silhouettes with a hint where to look, so the guide doubles as a to-do list for the
	 * next dive.
	 */
	const RARITIES: { id: Rarity; label: string }[] = [
		{ id: 'common', label: 'Common' },
		{ id: 'uncommon', label: 'Uncommon' },
		{ id: 'rare', label: 'Rare' },
		{ id: 'legendary', label: 'Legendary' }
	];

	const guide = $derived(fieldGuide.entries);
	const count = $derived(fieldGuide.count);
	const goals = $derived(milestones(guide));
	const byRarity = $derived(rarityProgress(guide));
	const pct = $derived(Math.round((count / SPECIES.length) * 100));

	let open = $state<Species | null>(null);
	let dialog = $state<HTMLDialogElement>();
	$effect(() => {
		if (open) dialog?.showModal();
	});

	// A dive finished in another tab: show its new entries without a reload.
	$effect(() => {
		const onStorage = () => fieldGuide.reload();
		window.addEventListener('storage', onStorage);
		return () => window.removeEventListener('storage', onStorage);
	});

	const longDate = (d: string) =>
		new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', {
			day: 'numeric',
			month: 'long',
			year: 'numeric'
		});
</script>

<svelte:head>
	<title>Field guide · Safety Stop</title>
	<meta
		name="description"
		content="Your field guide to the reef: every species you've photographed on Safety Stop, with your best shot and what to know about it."
	/>
</svelte:head>

<nav class="top">
	<a class="brand" href={resolve('/')}>
		<img src={asset('favicon-32.png')} alt="" width="24" height="24" />
		Safety Stop
	</a>
	<div class="links">
		<a href={resolve('/leaderboard/[[view]]', {})}>Leaderboard</a>
		<a class="pill" href={resolve('/play')}>Dive</a>
	</div>
</nav>

<main>
	<header>
		<p class="kicker">Your logbook</p>
		<h1>Field guide</h1>
		<p class="sub">
			Every species you photograph well enough to score goes in here, with your best shot of it.
			Close, centred and calm beats lucky. The guide lives in this browser.
		</p>
	</header>

	<section class="progress" aria-label="Progress">
		<div class="total">
			<b>{count}<span> / {SPECIES.length}</span></b>
			<span>species photographed</span>
		</div>
		<div class="bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
			<span style:width="{pct}%"></span>
		</div>
		<ul class="rarities">
			{#each RARITIES as r (r.id)}
				<li data-rarity={r.id}>
					{r.label} <b>{byRarity[r.id][0]}/{byRarity[r.id][1]}</b>
				</li>
			{/each}
		</ul>
	</section>

	<section aria-labelledby="goals">
		<h2 id="goals">Milestones</h2>
		<ul class="goals">
			{#each goals as g (g.id)}
				<li class:reached={g.reached}>
					<span class="medal" aria-hidden="true">{g.reached ? '★' : '☆'}</span>
					<div>
						<b>{g.name}</b>
						<span>{g.description}</span>
						{#if !g.reached && g.progress[1] > 1}
							<small>{g.progress[0]} of {g.progress[1]}</small>
						{/if}
					</div>
				</li>
			{/each}
		</ul>
	</section>

	{#each RARITIES as r (r.id)}
		<section aria-labelledby="r-{r.id}">
			<h2 id="r-{r.id}">
				{r.label} <span>{byRarity[r.id][0]} of {byRarity[r.id][1]}</span>
			</h2>
			<ul class="cards">
				{#each SPECIES.filter((s) => s.rarity === r.id) as s (s.id)}
					{@const entry = guide[s.id]}
					{@const info = GUIDE[s.id]}
					<li>
						{#if entry}
							<button type="button" class="card" data-rarity={s.rarity} onclick={() => (open = s)}>
								<img src={entry.best.thumbnail} alt="Your photo of a {s.name}" />
								<span class="name">{s.name}</span>
								<span class="meta">
									<i>{s.scientificName}</i>
									<span
										class="status"
										data-status={info.status}
										title={RED_LIST[info.status].label}
									>
										{info.status}
									</span>
								</span>
								<span class="best">Best shot <b>{entry.best.points}</b> pts</span>
							</button>
						{:else}
							<div class="card unknown" data-rarity={s.rarity}>
								<div class="silhouette" aria-hidden="true">?</div>
								<span class="name">Not yet photographed</span>
								<span class="meta">{s.depthMinM}–{s.depthMaxM} m · {s.points} pts</span>
								<span class="hint">{info.whereToLook}</span>
							</div>
						{/if}
					</li>
				{/each}
			</ul>
		</section>
	{/each}

	<section class="legend" aria-labelledby="red-list">
		<h2 id="red-list">What the status letters mean</h2>
		<p>
			The <a href="https://www.iucnredlist.org" rel="noopener">IUCN Red List</a> rates how close a
			species is to extinction in the wild. {THREATENED.length} of its categories count as threatened.
		</p>
		<dl>
			{#each Object.entries(RED_LIST) as [code, s] (code)}
				<dt><span class="status" data-status={code}>{code}</span> {s.label}</dt>
				<dd>{s.meaning}</dd>
			{/each}
		</dl>
	</section>

	<footer>
		<a class="button" href={resolve('/play')}>Dive today's reef</a>
	</footer>
</main>

<dialog
	bind:this={dialog}
	onclose={() => (open = null)}
	onclick={(e) => {
		// A click on the backdrop (the dialog element itself) closes it.
		if (e.target === dialog) dialog.close();
	}}
>
	{#if open}
		{@const s = open}
		{@const entry = guide[s.id]}
		{@const info = GUIDE[s.id]}
		<article>
			<button type="button" class="close" aria-label="Close" onclick={() => dialog?.close()}>
				×
			</button>
			{#if entry}
				<figure>
					<img src={entry.best.thumbnail} alt="Your best photo of a {s.name}" />
					<figcaption>
						Your best shot: <b>{entry.best.points} pts</b> · distance {entry.best.distancePct}% ·
						framing {entry.best.framingPct}% · {longDate(entry.best.date)}
					</figcaption>
				</figure>
			{/if}
			<header>
				<span class="rarity" data-rarity={s.rarity}>{s.rarity} · {s.points} pts</span>
				<h2>{s.name}</h2>
				<p class="sci">{s.scientificName}</p>
			</header>
			<p class="fact">{s.fact}</p>
			<dl class="facts">
				<dt>Size</dt>
				<dd>{info.size}</dd>
				<dt>Found in</dt>
				<dd>{info.range}</dd>
				<dt>Depth</dt>
				<dd>{s.depthMinM}–{s.depthMaxM} m</dd>
				<dt>Status</dt>
				<dd>
					<span class="status" data-status={info.status}>{info.status}</span>
					{RED_LIST[info.status].label}.
					{info.statusNote ?? RED_LIST[info.status].meaning}
				</dd>
			</dl>
			<h3>How to recognise it</h3>
			<p>{info.lookFor}</p>
			<h3>Diver's tip</h3>
			<p>{info.approach}</p>
			{#if entry}
				<p class="seen">
					First photographed {longDate(entry.firstSeen)} ·
					{entry.photos}
					{entry.photos === 1 ? 'scoring photo' : 'scoring photos'} so far
				</p>
			{/if}
		</article>
	{/if}
</dialog>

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
	h1,
	h2,
	h3 {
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
		text-decoration: none;
	}

	main {
		display: grid;
		gap: 2rem;
		width: min(68rem, 100% - 2.5rem);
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
		max-width: 40rem;
		margin-top: 0.6rem;
		color: rgb(230 251 255 / 0.7);
		line-height: 1.55;
	}
	h2 {
		margin-bottom: 0.9rem;
		font-size: 1.15rem;
		letter-spacing: -0.01em;
	}
	h2 span {
		margin-left: 0.4rem;
		color: rgb(230 251 255 / 0.5);
		font-size: 0.9rem;
		font-weight: 500;
	}

	/* Rarity and Red List colours, shared by chips, cards and the detail view. */
	[data-rarity='common'] {
		--r: #b8c7cd;
	}
	[data-rarity='uncommon'] {
		--r: #34d399;
	}
	[data-rarity='rare'] {
		--r: #818cf8;
	}
	[data-rarity='legendary'] {
		--r: #fbbf24;
	}
	.status {
		display: inline-block;
		padding: 0.05rem 0.35rem;
		border-radius: 4px;
		font-size: 0.72rem;
		font-style: normal;
		font-weight: 700;
		letter-spacing: 0.04em;
		background: var(--s, #6b7f87);
		color: #04161e;
	}
	[data-status='LC'] {
		--s: #6ee7b7;
	}
	[data-status='NT'] {
		--s: #bef264;
	}
	[data-status='VU'] {
		--s: #fcd34d;
	}
	[data-status='EN'] {
		--s: #fb923c;
	}
	[data-status='CR'] {
		--s: #f87171;
	}
	[data-status='NE'] {
		--s: #94a3b8;
	}

	.progress {
		display: grid;
		gap: 0.8rem;
		padding: clamp(1rem, 3vw, 1.5rem);
		border-radius: 20px;
		background: linear-gradient(160deg, rgb(14 90 115 / 0.45), rgb(14 90 115 / 0.12));
		border: 1px solid rgb(143 233 220 / 0.15);
	}
	.total {
		display: flex;
		align-items: baseline;
		gap: 0.7rem;
	}
	.total b {
		font-size: 2.4rem;
		font-variant-numeric: tabular-nums;
		letter-spacing: -0.02em;
	}
	.total b span {
		color: rgb(230 251 255 / 0.45);
		font-size: 1.4rem;
	}
	.total > span {
		color: rgb(230 251 255 / 0.7);
	}
	.bar {
		height: 8px;
		border-radius: 999px;
		background: rgb(4 28 40 / 0.7);
		overflow: hidden;
	}
	.bar span {
		display: block;
		height: 100%;
		border-radius: inherit;
		background: linear-gradient(90deg, #5eead4, #8fe9dc);
		transition: width 0.6s ease;
	}
	.rarities {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		margin: 0;
		padding: 0;
		list-style: none;
		font-size: 0.85rem;
	}
	.rarities li {
		padding: 0.25rem 0.7rem;
		border-radius: 999px;
		border: 1px solid color-mix(in srgb, var(--r) 45%, transparent);
		color: var(--r);
	}

	.goals {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(15rem, 1fr));
		gap: 0.6rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.goals li {
		display: flex;
		gap: 0.7rem;
		padding: 0.75rem 0.9rem;
		border-radius: 14px;
		background: rgb(4 28 40 / 0.5);
		border: 1px solid rgb(143 233 220 / 0.1);
		opacity: 0.6;
	}
	.goals li.reached {
		opacity: 1;
		background: rgb(252 211 77 / 0.08);
		border-color: rgb(252 211 77 / 0.35);
	}
	.medal {
		font-size: 1.2rem;
		line-height: 1.2;
		color: #fcd34d;
	}
	.goals div {
		display: grid;
		gap: 0.15rem;
	}
	.goals span {
		color: rgb(230 251 255 / 0.7);
		font-size: 0.85rem;
		line-height: 1.4;
	}
	.goals small {
		color: #8fe9dc;
		font-size: 0.78rem;
	}

	.cards {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(14.5rem, 1fr));
		gap: 0.8rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.card {
		display: grid;
		align-content: start;
		gap: 0.3rem;
		width: 100%;
		height: 100%;
		padding: 0 0 0.85rem;
		border: 1px solid color-mix(in srgb, var(--r) 35%, transparent);
		border-radius: 16px;
		background: rgb(4 28 40 / 0.6);
		color: inherit;
		font: inherit;
		text-align: left;
		overflow: hidden;
	}
	button.card {
		cursor: pointer;
		transition:
			transform 0.15s ease,
			border-color 0.15s ease;
	}
	button.card:hover,
	button.card:focus-visible {
		transform: translateY(-2px);
		border-color: var(--r);
		outline: none;
	}
	.card img,
	.silhouette {
		width: 100%;
		aspect-ratio: 16 / 9;
		object-fit: cover;
		margin-bottom: 0.35rem;
	}
	.silhouette {
		display: grid;
		place-items: center;
		background:
			radial-gradient(
				circle at 50% 60%,
				color-mix(in srgb, var(--r) 18%, transparent),
				transparent 70%
			),
			rgb(3 20 28 / 0.8);
		color: color-mix(in srgb, var(--r) 60%, transparent);
		font-size: 2.2rem;
		font-weight: 700;
	}
	.name,
	.meta,
	.best,
	.hint {
		padding: 0 0.9rem;
	}
	.name {
		font-weight: 650;
	}
	.unknown .name {
		color: rgb(230 251 255 / 0.55);
	}
	.meta {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
		color: rgb(230 251 255 / 0.6);
		font-size: 0.82rem;
	}
	.best {
		color: rgb(230 251 255 / 0.7);
		font-size: 0.85rem;
	}
	.best b {
		color: var(--r);
	}
	.hint {
		color: #8fe9dc;
		font-size: 0.85rem;
		line-height: 1.4;
	}

	.legend p {
		max-width: 44rem;
		color: rgb(230 251 255 / 0.7);
		line-height: 1.55;
	}
	.legend dl {
		display: grid;
		grid-template-columns: max-content 1fr;
		gap: 0.45rem 1rem;
		margin: 1rem 0 0;
		font-size: 0.9rem;
	}
	.legend dt {
		font-weight: 600;
	}
	.legend dd {
		margin: 0;
		color: rgb(230 251 255 / 0.7);
	}

	footer {
		display: flex;
		justify-content: center;
	}
	.button {
		padding: 0.75rem 1.4rem;
		border-radius: 999px;
		background: #5eead4;
		color: #053241;
		font-weight: 650;
		text-decoration: none;
	}

	dialog {
		width: min(36rem, 100% - 2rem);
		max-height: calc(100dvh - 2rem);
		padding: 0;
		border: 1px solid rgb(143 233 220 / 0.25);
		border-radius: 20px;
		background: #062534;
		color: #e6fbff;
	}
	dialog::backdrop {
		background: rgb(2 12 18 / 0.7);
		backdrop-filter: blur(3px);
	}
	article {
		position: relative;
		display: grid;
		gap: 0.75rem;
		padding: 0 0 1.4rem;
	}
	article > :not(figure, .close) {
		margin-inline: 1.4rem;
	}
	.close {
		position: absolute;
		top: 0.6rem;
		right: 0.6rem;
		z-index: 1;
		width: 2.2rem;
		height: 2.2rem;
		border: 0;
		border-radius: 50%;
		background: rgb(2 12 18 / 0.6);
		color: #e6fbff;
		font-size: 1.4rem;
		line-height: 1;
		cursor: pointer;
	}
	figure {
		margin: 0;
	}
	figure img {
		display: block;
		width: 100%;
		aspect-ratio: 16 / 9;
		object-fit: cover;
	}
	figcaption {
		padding: 0.5rem 1.4rem 0;
		color: rgb(230 251 255 / 0.65);
		font-size: 0.82rem;
	}
	figcaption b {
		color: #8fe9dc;
	}
	article header {
		display: grid;
		gap: 0.2rem;
		margin-top: 0.4rem;
	}
	.rarity {
		color: var(--r);
		font-size: 0.75rem;
		font-weight: 700;
		letter-spacing: 0.12em;
		text-transform: uppercase;
	}
	article h2 {
		margin: 0;
		font-size: 1.6rem;
	}
	.sci {
		color: rgb(230 251 255 / 0.6);
		font-style: italic;
	}
	.fact {
		line-height: 1.55;
	}
	.facts {
		display: grid;
		grid-template-columns: max-content 1fr;
		gap: 0.4rem 1rem;
		margin-block: 0;
		padding: 0.9rem 1rem;
		border-radius: 12px;
		background: rgb(4 28 40 / 0.6);
		font-size: 0.9rem;
		line-height: 1.45;
	}
	.facts dt {
		color: rgb(230 251 255 / 0.55);
	}
	.facts dd {
		margin: 0;
	}
	article h3 {
		margin-top: 0.3rem;
		color: #8fe9dc;
		font-size: 0.8rem;
		letter-spacing: 0.12em;
		text-transform: uppercase;
	}
	article p {
		line-height: 1.55;
	}
	.seen {
		color: rgb(230 251 255 / 0.5);
		font-size: 0.82rem;
	}
</style>
