<script lang="ts">
	import { resolve } from '$app/paths';
	import type { DiveSession } from '#lib/game/session.svelte.ts';
	import { stopSkipped } from '#lib/sim/dive.ts';
	import { SPECIES, species } from '#lib/sim/species.ts';
	import { fieldGuide } from '#lib/guide/store.svelte.ts';
	import { isCorrect } from '#lib/sim/quiz.ts';
	import { formatClock } from './format.ts';
	import Logbook from './Logbook.svelte';
	import DiveProfile from './DiveProfile.svelte';
	import { reefLayout } from '#lib/reef/layout.ts';
	import { BOAT_REACH_M } from '#lib/game/boat.ts';
	import { RULES } from '#lib/sim/constants.ts';

	interface Props {
		session: DiveSession;
		/** Touch device: explain the on-screen controls instead of keys. */
		touch?: boolean;
	}

	let { session, touch = false }: Props = $props();

	const dive = $derived(session.dive);
	const stopResult = $derived(
		!dive.stopRequired
			? 'Not required'
			: dive.stopCompleted
				? 'Completed ✓'
				: stopSkipped(dive)
					? 'Skipped'
					: 'Incomplete'
	);

	const score = $derived(session.score);
	/** Best shot per instance, the ones that actually scored, best first. */
	const gallery = $derived.by(() => {
		// Local scratch map inside a derived; not reactive state.
		// eslint-disable-next-line svelte/prefer-svelte-reactivity
		const best = new Map<string, (typeof session.shots)[number]>();
		for (const shot of session.shots) {
			const id = shot.event?.instanceId;
			if (!id || shot.grade.points === 0) continue;
			const prev = best.get(id);
			if (!prev || shot.grade.points > prev.grade.points) best.set(id, shot);
		}
		return [...best.values()].sort((a, b) => b.grade.points - a.grade.points);
	});
	const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`);
	const minutesEarly = $derived(
		Math.max(0, Math.trunc((RULES.score.speedParGameMs - dive.tMs) / 60000))
	);
	const missing = $derived(session.reef.filter((s) => !session.logged.includes(s)).length);

	// Where the diver came up, relative to the boat (read once the dive has ended).
	const surfacedFromBoat = $derived.by(() => {
		if (session.status !== 'ended') return 0;
		const { mooring } = reefLayout(session.seed);
		const p = session.diver.position;
		return Math.hypot(p.x - mooring.x, p.z - mooring.z);
	});
</script>

{#if session.status === 'ready'}
	<!-- pointer-events: none → the click lands on the canvas, which takes the pointer lock. -->
	<div class="screen passthrough">
		<h1>Safety Stop</h1>
		{#if session.assetsReady}
			<p class="cta">{touch ? 'Tap' : 'Click'} to dive</p>
		{:else}
			<p class="cta loading">Loading the reef…</p>
		{/if}
		{#if touch}
			<dl class="controls">
				<dt>Left thumb</dt>
				<dd>swim (you swim where you look)</dd>
				<dt>Drag right</dt>
				<dd>look around</dd>
				<dt>◉</dt>
				<dd>take a photo</dd>
				<dt>▲ ▼</dt>
				<dd>gentle up / down</dd>
				<dt>slow</dt>
				<dd>careful approach for shy animals</dd>
			</dl>
			<p class="hint">Best in landscape.</p>
		{:else}
			<dl class="controls">
				<dt>Mouse</dt>
				<dd>look</dd>
				<dt>W A S D</dt>
				<dd>swim (you swim where you look)</dd>
				<dt>Click / F</dt>
				<dd>take a photo</dd>
				<dt>Shift</dt>
				<dd>kick harder (scares wildlife)</dd>
				<dt>Alt</dt>
				<dd>careful, slow approach</dd>
				<dt>Space / C</dt>
				<dd>gentle up / down</dd>
				<dt>Esc</dt>
				<dd>pause</dd>
			</dl>
		{/if}
		<p class="hint">
			Photograph rare creatures up close and centred: you have {RULES.photo.maxShots} shots, so choose
			them well. Watch your air, ascend slower than 9 m/min, and don't skip the stop: answer the quiz
			while you wait there for bonus points. Give the shark room: crowd it and it bites. Then find the
			boat: your computer points the way, and its anchor line leads you up. Photograph every species on
			the reef and surface early for a big bonus.
		</p>
	</div>
{:else if session.status === 'paused'}
	<div class="screen passthrough">
		<h2>Paused</h2>
		<p class="cta">{touch ? 'Tap' : 'Click'} to resume</p>
	</div>
{:else if session.status === 'ended'}
	<div class="screen">
		<h2>
			{session.bitten
				? 'Bitten by a shark'
				: dive.endReason === 'outOfAir'
					? 'Out of air'
					: surfacedFromBoat < BOAT_REACH_M
						? 'Back on the boat'
						: `Surfaced ${Math.round(surfacedFromBoat)} m from the boat`}
		</h2>
		{#if dive.endReason === 'surfaced' && surfacedFromBoat >= BOAT_REACH_M}
			<p class="hint">The crew came round to pick you up. Next time, follow the anchor line up.</p>
		{/if}
		{#if session.bitten}
			<p class="hint">
				You crowded a whitetip reef shark and it bit. The dive is over and nothing counts. Stay
				about 4 metres away: close enough for a great photo, far enough to keep it calm.
			</p>
		{/if}
		<p class="final"><span>{session.bitten ? 0 : score.total}</span> points</p>
		{#if !session.bitten && !score.logbookBonus && dive.endReason === 'surfaced'}
			<p class="hint">
				{missing
					? `${missing} of ${session.reef.length} species on this reef still missing from your logbook. Photograph them all and surface early for a bonus.`
					: 'Full logbook! Complete the safety stop next time to earn the logbook bonus.'}
			</p>
		{/if}
		{#if !session.bitten}
			<dl class="summary">
				<dt>Photos</dt>
				<dd>{signed(score.photoTotal)}</dd>
				{#if score.ascentPenalty}
					<dt>Fast ascents ×{dive.ascentViolations}</dt>
					<dd class="bad">−{score.ascentPenalty}</dd>
				{/if}
				{#if score.stopAdjustment}
					<dt>Safety stop</dt>
					<dd class:bad={score.stopAdjustment < 0} class:good={score.stopAdjustment > 0}>
						{signed(score.stopAdjustment)}
					</dd>
				{/if}
				{#if score.logbookBonus}
					<dt>Full logbook · {minutesEarly} min early</dt>
					<dd class="good">+{score.logbookBonus}</dd>
				{/if}
				{#if session.quiz.length}
					<dt>
						Stop quiz · {session.quiz.filter(isCorrect).length} of {session.quiz.length} right
					</dt>
					<dd class:good={score.quizBonus > 0}>+{score.quizBonus}</dd>
				{/if}
				{#if score.outOfAirPenalty}
					<dt>Out of air (½)</dt>
					<dd class="bad">−{score.outOfAirPenalty}</dd>
				{/if}
			</dl>
		{/if}
		{#if gallery.length}
			<ul class="gallery">
				{#each gallery as shot (shot.tMs)}
					{@const info = species(shot.event!.speciesId)}
					<li>
						<img src={shot.thumbnail} alt="Photo of a {info.name}" />
						<span>{info.name}</span>
						<b>{shot.grade.points}</b>
					</li>
				{/each}
			</ul>
		{:else if !session.bitten}
			<p class="hint">No scoring photos this time. Get closer, and approach slowly.</p>
		{/if}
		<!-- A new tab, so the dive's results stay here (and it works inside an embed). -->
		<a class="guide-link" href={resolve('/guide')} target="_blank" rel="noopener">
			{#if fieldGuide.newThisDive.length}
				<b>New in your field guide:</b>
				{fieldGuide.newThisDive.map((id) => species(id).name).join(', ')}.
			{/if}
			Field guide {fieldGuide.count}/{SPECIES.length} ↗
		</a>
		<dl class="summary stats">
			<dt>Dive time</dt>
			<dd>{formatClock(dive.tMs)}</dd>
			<dt>Max depth</dt>
			<dd>{(dive.maxDepthCm / 100).toFixed(1)} m</dd>
			<dt>Air left</dt>
			<dd>{Math.round(dive.airBar)} bar</dd>
			<dt>Safety stop</dt>
			<dd class:bad={stopResult === 'Skipped'}>{stopResult}</dd>
		</dl>
		<DiveProfile
			samplesCm={session.samplesCm}
			photos={gallery.map((shot) => ({
				tMs: shot.tMs,
				label: `${species(shot.event!.speciesId).name}, ${shot.grade.points} pts`
			}))}
		/>
		{#if !session.bitten}
			<Logbook {session} />
		{/if}
		<div class="actions">
			<a href={resolve('/play')} data-sveltekit-reload>Dive again</a>
			<a href={resolve('/')} class="secondary">Home</a>
		</div>
	</div>
{/if}

<style>
	.screen {
		position: absolute;
		inset: 0;
		display: grid;
		place-content: center;
		justify-items: center;
		gap: 0.75rem;
		padding: 1.5rem;
		text-align: center;
		color: #e6fbff;
		font-family: system-ui, sans-serif;
		background: radial-gradient(ellipse at center, rgb(4 20 28 / 0.35), rgb(4 20 28 / 0.8));
	}
	.screen:not(.passthrough) {
		overflow-y: auto;
		place-content: safe center;
	}
	.passthrough {
		pointer-events: none;
	}
	h1,
	h2 {
		margin: 0;
		letter-spacing: -0.02em;
	}
	h1 {
		font-size: clamp(2.2rem, 7vw, 4rem);
	}
	h2 {
		font-size: clamp(1.8rem, 5vw, 2.6rem);
	}
	.cta {
		margin: 0;
		padding: 0.6rem 1.4rem;
		border-radius: 999px;
		background: #e6fbff;
		color: #0e5a73;
		font-weight: 600;
		animation: pulse 2s ease-in-out infinite;
	}
	.cta.loading {
		animation: none;
		opacity: 0.7;
	}
	.hint {
		margin: 0;
		max-width: 28rem;
		opacity: 0.75;
		font-size: 0.9rem;
	}
	dl {
		display: grid;
		grid-template-columns: auto auto;
		gap: 0.3rem 1rem;
		margin: 0.5rem 0;
		text-align: left;
	}
	dt {
		opacity: 0.7;
	}
	dd {
		margin: 0;
	}
	.controls dt {
		font-family: ui-monospace, Menlo, monospace;
		font-size: 0.85rem;
		text-align: right;
	}
	.summary {
		font-size: 1.05rem;
		font-variant-numeric: tabular-nums;
	}
	.summary .bad {
		color: #f87171;
	}
	.summary .good {
		color: #5eead4;
	}
	.summary dd {
		text-align: right;
	}
	.stats {
		font-size: 0.85rem;
		opacity: 0.8;
	}
	.final {
		margin: 0;
		font-size: 1rem;
		opacity: 0.85;
	}
	.final span {
		font:
			700 2.6rem/1 ui-monospace,
			Menlo,
			monospace;
		color: #5eead4;
	}
	.guide-link {
		max-width: 34rem;
		color: #8fe9dc;
		font-size: 0.9rem;
		line-height: 1.45;
		text-align: center;
		text-decoration: none;
	}
	.guide-link:hover {
		text-decoration: underline;
	}
	.guide-link b {
		color: #fcd34d;
	}
	.gallery {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(9rem, 1fr));
		gap: 0.6rem;
		width: min(40rem, 90vw);
		margin: 0.25rem 0;
		padding: 0;
		list-style: none;
	}
	.gallery li {
		position: relative;
		overflow: hidden;
		border-radius: 10px;
		background: rgb(4 20 28 / 0.6);
		font-size: 0.75rem;
		text-align: left;
	}
	.gallery img {
		display: block;
		width: 100%;
		aspect-ratio: 16 / 9;
		object-fit: cover;
	}
	.gallery span {
		display: block;
		padding: 0.3rem 0.5rem;
	}
	.gallery b {
		position: absolute;
		top: 0.3rem;
		right: 0.3rem;
		padding: 0.05rem 0.4rem;
		border-radius: 6px;
		background: rgb(4 20 28 / 0.75);
		color: #5eead4;
	}
	.actions {
		display: flex;
		gap: 0.75rem;
		flex-wrap: wrap;
		justify-content: center;
	}
	.actions a {
		padding: 0.7rem 1.4rem;
		border-radius: 999px;
		background: #e6fbff;
		color: #0e5a73;
		font-weight: 600;
		text-decoration: none;
	}
	.actions a.secondary {
		background: transparent;
		color: #e6fbff;
		border: 1px solid rgb(230 251 255 / 0.5);
	}
	@keyframes pulse {
		50% {
			scale: 1.04;
		}
	}
</style>
