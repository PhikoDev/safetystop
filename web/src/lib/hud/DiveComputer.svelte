<script lang="ts">
	import type { DiveSession } from '#lib/game/session.svelte.ts';
	import { RULES } from '#lib/sim/constants.ts';
	import { airLevel, formatClock, gasTimeRemainingMin } from './format.ts';
	import { reefLayout } from '#lib/reef/layout.ts';
	import { boatBearing, BOAT_REACH_M } from '#lib/game/boat.ts';

	interface Props {
		session: DiveSession;
	}

	let { session }: Props = $props();

	const dive = $derived(session.dive);
	const air = $derived(airLevel(dive.airBar));
	const gtr = $derived(gasTimeRemainingMin(dive.airBar, session.liveDepthM));
	const airPct = $derived((dive.airBar / RULES.air.startBar) * 100);

	// Ascent bar: three segments like a real computer's arrows, filled up to the rate.
	const { cautionMetresPerMinute: caution, violationMetresPerMinute: violation } = RULES.ascent;
	const segments = [
		{ from: 0, to: caution, level: 'ok' },
		{ from: caution, to: violation, level: 'caution' },
		{ from: violation, to: violation * 1.5, level: 'violation' }
	];
	// Compass to the boat, sampled a few times a second (the diver's pose isn't reactive).
	// svelte-ignore state_referenced_locally
	const { mooring } = reefLayout(session.seed);
	let boat = $state({ distance: 0, relative: 0 });
	$effect(() => {
		const tick = () => {
			const d = session.diver;
			boat = boatBearing(d.position, d.yaw, mooring);
		};
		tick();
		const id = setInterval(tick, 200);
		return () => clearInterval(id);
	});

	const fill = (from: number, to: number) =>
		Math.max(0, Math.min(1, (dive.ascentRate - from) / (to - from)));
</script>

<section class="computer" aria-label="Dive computer">
	<div class="cell depth">
		<span class="label">Depth</span>
		<span class="value big">{session.liveDepthM.toFixed(1)}<small>m</small></span>
		<span class="sub">max {(dive.maxDepthCm / 100).toFixed(1)} m</span>
	</div>

	<div class="cell">
		<span class="label">Dive time</span>
		<span class="value">{formatClock(session.displayTimeMs)}</span>
	</div>

	<div class="cell air" data-level={air}>
		<span class="label">Air</span>
		<span class="value">{Math.round(dive.airBar)}<small>bar</small></span>
		<span class="gauge"><span style:width="{airPct}%"></span></span>
		<span class="sub">{gtr} min to reserve</span>
	</div>

	<div class="cell boat" class:near={boat.distance < BOAT_REACH_M}>
		<span class="label">Boat</span>
		<span class="value">
			<span class="arrow" style:rotate="{-boat.relative}rad" aria-hidden="true">↑</span>
			{Math.round(boat.distance)}<small>m</small>
		</span>
		<span class="sub">{boat.distance < BOAT_REACH_M ? 'overhead' : 'follow the arrow'}</span>
	</div>

	<div class="cell ascent" data-level={dive.ascentLevel}>
		<span class="label">Ascent</span>
		<span class="bars" aria-hidden="true">
			{#each segments.toReversed() as seg (seg.level)}
				<span class="bar" data-level={seg.level}>
					<span style:height="{fill(seg.from, seg.to) * 100}%"></span>
				</span>
			{/each}
		</span>
		<span class="sub">
			{dive.ascentRate > 0.5 ? `↑ ${Math.round(dive.ascentRate)}` : '—'} m/min
		</span>
	</div>
</section>

<style>
	.computer {
		--ok: #5eead4;
		--caution: #fbbf24;
		--violation: #f87171;
		position: absolute;
		left: max(1rem, env(safe-area-inset-left));
		bottom: max(1rem, env(safe-area-inset-bottom));
		display: grid;
		grid-template-columns: auto auto auto auto auto;
		gap: 0.25rem 1.25rem;
		padding: 0.75rem 1rem;
		border-radius: 14px;
		background: rgb(4 20 28 / 0.62);
		border: 1px solid rgb(255 255 255 / 0.08);
		backdrop-filter: blur(6px);
		color: #e6fbff;
		font-family: ui-monospace, 'SF Mono', Menlo, monospace;
		pointer-events: none;
		user-select: none;
	}
	.cell {
		display: grid;
		align-content: start;
		gap: 0.15rem;
		min-width: 4.5rem;
	}
	.label {
		font-size: 0.62rem;
		letter-spacing: 0.12em;
		text-transform: uppercase;
		opacity: 0.6;
	}
	.value {
		font-size: 1.35rem;
		font-weight: 600;
		font-variant-numeric: tabular-nums;
	}
	.value.big {
		font-size: 2.2rem;
		line-height: 1;
	}
	small {
		margin-left: 0.15em;
		font-size: 0.5em;
		opacity: 0.7;
	}
	.sub {
		font-size: 0.7rem;
		opacity: 0.7;
		font-variant-numeric: tabular-nums;
	}

	.gauge {
		display: block;
		width: 5.5rem;
		height: 5px;
		border-radius: 3px;
		background: rgb(255 255 255 / 0.12);
		overflow: hidden;
	}
	.gauge span {
		display: block;
		height: 100%;
		background: var(--ok);
		transition: width 0.3s linear;
	}
	.air[data-level='reserve'] .value {
		color: var(--caution);
	}
	.air[data-level='reserve'] .gauge span {
		background: var(--caution);
	}
	.air[data-level='critical'] .value {
		color: var(--violation);
		animation: blink 0.8s steps(2) infinite;
	}
	.air[data-level='critical'] .gauge span {
		background: var(--violation);
	}

	.bars {
		display: grid;
		gap: 3px;
		width: 1.1rem;
	}
	.bar {
		position: relative;
		height: 0.7rem;
		border-radius: 2px;
		background: rgb(255 255 255 / 0.1);
		overflow: hidden;
	}
	.bar span {
		position: absolute;
		inset: auto 0 0 0;
		transition: height 0.2s linear;
	}
	.bar[data-level='ok'] span {
		background: var(--ok);
	}
	.bar[data-level='caution'] span {
		background: var(--caution);
	}
	.bar[data-level='violation'] span {
		background: var(--violation);
	}
	.ascent[data-level='caution'] .sub {
		color: var(--caution);
		opacity: 1;
	}
	.ascent[data-level='violation'] .sub {
		color: var(--violation);
		opacity: 1;
	}

	@keyframes blink {
		50% {
			opacity: 0.35;
		}
	}

	.boat .arrow {
		display: inline-block;
		margin-right: 0.2em;
		color: #5eead4;
		transition: rotate 0.2s linear;
	}
	.boat.near .sub {
		color: #5eead4;
	}

	@media (max-width: 560px) {
		.computer {
			grid-template-columns: auto auto;
			left: 0.5rem;
			right: 0.5rem;
			bottom: 0.5rem;
		}
	}

	/* Phones in landscape: a compact computer up top, out of the left thumb's way. */
	@media (max-height: 500px) and (pointer: coarse) {
		.computer {
			top: max(3rem, env(safe-area-inset-top));
			bottom: auto;
			left: max(0.75rem, env(safe-area-inset-left));
			right: auto;
			scale: 0.62;
			transform-origin: top left;
		}
	}
</style>
