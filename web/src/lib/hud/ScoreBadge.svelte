<script lang="ts">
	import type { DiveSession } from '#lib/game/session.svelte.ts';

	interface Props {
		session: DiveSession;
	}

	let { session }: Props = $props();

	// Logbook progress: species on this reef with a photo that scores.
	const logged = $derived(session.reef.filter((s) => session.logged.includes(s)).length);
	const complete = $derived(logged === session.reef.length);
</script>

<div class="score" aria-label="Score">
	{#key session.score.total}
		<span class="total">{session.score.total}</span>
	{/key}
	<span class="sub" class:complete>
		pts · {logged}/{session.reef.length} species{complete ? ' · logbook full, surface!' : ''}
	</span>
</div>

<style>
	.score {
		position: absolute;
		top: max(1rem, env(safe-area-inset-top));
		right: max(1rem, env(safe-area-inset-right));
		display: grid;
		justify-items: end;
		padding: 0.5rem 0.85rem;
		border-radius: 12px;
		background: rgb(4 20 28 / 0.55);
		backdrop-filter: blur(6px);
		color: #e6fbff;
		pointer-events: none;
	}
	.total {
		font:
			700 1.6rem/1 ui-monospace,
			Menlo,
			monospace;
		font-variant-numeric: tabular-nums;
		animation: bump 0.35s ease-out;
	}
	.sub {
		font:
			500 0.7rem system-ui,
			sans-serif;
		opacity: 0.7;
	}
	.sub.complete {
		color: #5eead4;
		opacity: 1;
	}
	@keyframes bump {
		40% {
			scale: 1.18;
			color: #5eead4;
		}
	}
</style>
