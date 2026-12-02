<script lang="ts">
	interface Props {
		depth: number;
		/** Metres per scroll step: positive descending, negative ascending. */
		trend: number;
	}

	let { depth, trend }: Props = $props();

	const MAX = 20;
	const marker = $derived(Math.min(1, depth / MAX) * 100);
	const direction = $derived(trend > 0.02 ? 'down' : trend < -0.02 ? 'up' : 'level');
</script>

<aside class="rail" aria-hidden="true">
	<div class="readout">
		<span class="label">Depth</span>
		<span class="value">{depth.toFixed(1)}<small>m</small></span>
		<span class="dir" data-dir={direction}>
			{direction === 'down' ? '↓ descending' : direction === 'up' ? '↑ ascending' : '• holding'}
		</span>
	</div>
	<div class="scale">
		{#each [0, 5, 10, 15, 20] as m (m)}
			<span class="tick" style:top="{(m / MAX) * 100}%">{m}</span>
		{/each}
		<span class="band" style:top="{(4 / MAX) * 100}%" style:height="{(2 / MAX) * 100}%"></span>
		<span class="marker" style:top="{marker}%"></span>
	</div>
</aside>

<style>
	.rail {
		position: fixed;
		left: max(1rem, env(safe-area-inset-left));
		top: 50%;
		translate: 0 -50%;
		z-index: 5;
		display: grid;
		gap: 0.9rem;
		justify-items: start;
		font-family: ui-monospace, 'SF Mono', Menlo, monospace;
		color: #e6fbff;
		pointer-events: none;
	}
	.readout {
		display: grid;
		padding: 0.55rem 0.7rem;
		border-radius: 12px;
		background: rgb(4 20 28 / 0.55);
		border: 1px solid rgb(255 255 255 / 0.08);
		backdrop-filter: blur(6px);
	}
	.label {
		font-size: 0.6rem;
		letter-spacing: 0.14em;
		text-transform: uppercase;
		opacity: 0.6;
	}
	.value {
		font-size: 1.55rem;
		font-weight: 600;
		font-variant-numeric: tabular-nums;
		line-height: 1.1;
	}
	.value small {
		font-size: 0.7rem;
		margin-left: 0.15em;
		opacity: 0.7;
	}
	.dir {
		font-size: 0.62rem;
		opacity: 0.7;
	}
	.dir[data-dir='up'] {
		color: #fbbf24;
		opacity: 1;
	}
	.scale {
		position: relative;
		width: 2.2rem;
		height: 38vh;
		margin-left: 0.6rem;
		border-left: 1px solid rgb(230 251 255 / 0.3);
	}
	.tick {
		position: absolute;
		left: 0.4rem;
		translate: 0 -50%;
		font-size: 0.6rem;
		opacity: 0.55;
	}
	.band {
		position: absolute;
		left: -3px;
		width: 5px;
		border-radius: 3px;
		background: rgb(94 234 212 / 0.6);
	}
	.marker {
		position: absolute;
		left: -6px;
		width: 11px;
		height: 11px;
		border-radius: 50%;
		background: #5eead4;
		box-shadow: 0 0 12px #5eead4;
		translate: 0 -50%;
		transition: top 0.12s linear;
	}
	@media (max-width: 760px) {
		.rail {
			top: calc(max(0.6rem, env(safe-area-inset-top)) + 3.2rem);
			left: 0.75rem;
			translate: none;
		}
		.scale,
		.dir {
			display: none;
		}
		.value {
			font-size: 1.1rem;
		}
	}
</style>
