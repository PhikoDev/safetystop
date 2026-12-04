<script lang="ts">
	import { fly } from 'svelte/transition';
	import type { DiveSession, Shot } from '#lib/game/session.svelte.ts';
	import { SPECIES, species } from '#lib/sim/species.ts';
	import { fieldGuide } from '#lib/guide/store.svelte.ts';

	interface Props {
		session: DiveSession;
	}

	let { session }: Props = $props();

	/** Real seconds the field-guide card stays up after a shot. */
	const CARD_SECONDS = 7;

	// raw: the card compares shots by identity, and a deep proxy would never be === the original.
	let shot = $state.raw<Shot | null>(null);
	let flashKey = $state(0);
	/** What this shot did to the field guide, shown on the card. */
	let guideNote = $state<'new' | 'best' | null>(null);

	// Show each new shot: flash, then the card, auto-hidden after a while.
	let seen = 0;
	$effect(() => {
		const shots = session.shots;
		if (shots.length === seen) return;
		seen = shots.length;
		shot = shots.at(-1) ?? null;
		flashKey++;
		// Every scoring photo goes into the field guide, which keeps the best one per species.
		guideNote = null;
		if (shot?.event && shot.grade.points > 0) {
			const r = fieldGuide.record({
				speciesId: shot.event.speciesId,
				points: shot.grade.points,
				distancePct: shot.grade.distancePct,
				framingPct: shot.grade.framingPct,
				thumbnail: shot.thumbnail
			});
			guideNote = r.isNew ? 'new' : r.isBest ? 'best' : null;
		}
		const timer = setTimeout(() => (shot = null), CARD_SECONDS * 1000);
		return () => clearTimeout(timer);
	});

	const info = $derived(shot?.event ? species(shot.event.speciesId) : null);

	/** Whether an earlier shot of the same instance already scored at least as much. */
	const outdone = $derived.by(() => {
		const e = shot?.event;
		if (!e || !shot) return false;
		return session.shots.some(
			(s) =>
				s !== shot &&
				s.tMs < shot!.tMs &&
				s.event?.instanceId === e.instanceId &&
				s.grade.points >= shot!.grade.points
		);
	});

	const verdict = $derived.by(() => {
		if (!shot) return '';
		if (!shot.event) return 'Nothing in frame, just blue.';
		if (shot.event.state === 'fleeing') return "It was fleeing. Doesn't count. Approach slower.";
		if (shot.event.state === 'hidden') return 'It saw you coming and hid. Approach slower.';
		if (shot.grade.points === 0) return 'Too far away, lost in the blue.';
		if (outdone) return 'Nice, but your earlier shot of this one was better.';
		return '';
	});
</script>

{#key flashKey}
	{#if flashKey > 0}<div class="flash" aria-hidden="true"></div>{/if}
{/key}

{#if shot}
	{#key shot.tMs}
		<article class="card" transition:fly={{ x: 40, duration: 250 }} aria-live="polite">
			<img src={shot.thumbnail} alt={info ? `Photo of a ${info.name}` : 'Empty photo'} />
			<div class="body">
				{#if info}
					<header>
						<span class="rarity" data-rarity={info.rarity}>{info.rarity}</span>
						<h3>{info.name}</h3>
						<p class="sci">{info.scientificName}</p>
					</header>
				{/if}
				{#if verdict}
					<p class="verdict">{verdict}</p>
				{:else if shot.event}
					<p class="points">
						+{shot.grade.points}
						<small>distance {shot.grade.distancePct}% · framing {shot.grade.framingPct}%</small>
					</p>
				{/if}
				{#if guideNote === 'new'}
					<p class="guide new">
						New in your field guide · {fieldGuide.count}/{SPECIES.length}
					</p>
				{:else if guideNote === 'best'}
					<p class="guide">Your best shot of it yet: saved to your field guide</p>
				{/if}
				{#if info}<p class="fact">{info.fact}</p>{/if}
			</div>
		</article>
	{/key}
{/if}

<style>
	.flash {
		position: absolute;
		inset: 0;
		background: #fff;
		pointer-events: none;
		animation: flash 0.35s ease-out forwards;
	}
	@keyframes flash {
		from {
			opacity: 0.75;
		}
		to {
			opacity: 0;
		}
	}
	.card {
		position: absolute;
		right: max(1rem, env(safe-area-inset-right));
		bottom: max(2.25rem, env(safe-area-inset-bottom));
		width: min(20rem, calc(100vw - 2rem));
		overflow: hidden;
		border-radius: 14px;
		background: rgb(4 20 28 / 0.78);
		border: 1px solid rgb(255 255 255 / 0.08);
		backdrop-filter: blur(8px);
		color: #e6fbff;
		font-family: system-ui, sans-serif;
		pointer-events: none;
	}
	img {
		display: block;
		width: 100%;
		aspect-ratio: 16 / 9;
		object-fit: cover;
	}
	.body {
		display: grid;
		gap: 0.35rem;
		padding: 0.7rem 0.9rem 0.85rem;
	}
	header {
		display: grid;
	}
	h3 {
		margin: 0.25rem 0 0;
		font-size: 1.05rem;
	}
	.sci {
		margin: 0;
		font-style: italic;
		font-size: 0.8rem;
		opacity: 0.7;
	}
	.rarity {
		justify-self: start;
		padding: 0.1rem 0.45rem;
		border-radius: 999px;
		font-size: 0.62rem;
		font-weight: 700;
		letter-spacing: 0.1em;
		text-transform: uppercase;
		background: rgb(255 255 255 / 0.15);
	}
	.rarity[data-rarity='uncommon'] {
		background: #34d399;
		color: #062a1c;
	}
	.rarity[data-rarity='rare'] {
		background: #818cf8;
		color: #0d0f2e;
	}
	.rarity[data-rarity='legendary'] {
		background: #fbbf24;
		color: #2a1c02;
	}
	.guide {
		margin: 0;
		color: #8fe9dc;
		font-size: 0.78rem;
		font-weight: 600;
	}
	.guide.new {
		justify-self: start;
		padding: 0.15rem 0.5rem;
		border-radius: 6px;
		background: rgb(252 211 77 / 0.18);
		color: #fcd34d;
		letter-spacing: 0.02em;
	}
	.points {
		margin: 0;
		font:
			700 1.4rem/1.1 ui-monospace,
			Menlo,
			monospace;
		color: #5eead4;
	}
	.points small {
		display: block;
		margin-top: 0.15rem;
		font:
			500 0.7rem system-ui,
			sans-serif;
		color: #e6fbff;
		opacity: 0.65;
	}
	.verdict {
		margin: 0;
		font-size: 0.85rem;
		color: #fbbf24;
	}
	.fact {
		margin: 0;
		font-size: 0.8rem;
		line-height: 1.4;
		opacity: 0.85;
	}
</style>
