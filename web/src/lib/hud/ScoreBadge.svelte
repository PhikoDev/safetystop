<script lang="ts">
	import type { DiveSession } from '#lib/game/session.svelte.ts';

	interface Props {
		session: DiveSession;
	}

	let { session }: Props = $props();

	const species = $derived(
		new Set(session.photos.filter((p) => p.state === 'calm').map((p) => p.speciesId)).size
	);
</script>

<div class="score" aria-label="Score">
	{#key session.score.total}
		<span class="total">{session.score.total}</span>
	{/key}
	<span class="sub">pts · {species} species</span>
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
	@keyframes bump {
		40% {
			scale: 1.18;
			color: #5eead4;
		}
	}
</style>
