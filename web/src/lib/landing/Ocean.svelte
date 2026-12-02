<script lang="ts">
	import { clamp, viewport } from './scroll.svelte.ts';

	interface Props {
		/** Current depth of the reader's "dive", in metres (0 = surface). */
		depth: number;
	}

	let { depth }: Props = $props();

	/**
	 * The water behind the whole page: its colour deepens with the scroll depth, light
	 * shafts fade as you descend, and marine snow drifts past on a canvas with its own
	 * parallax, so scrolling feels like sinking through the water column.
	 */
	const SURFACE = [47, 166, 194];
	const MID = [14, 90, 115];
	const DEEP = [3, 26, 38];
	const mix = (a: number[], b: number[], t: number) =>
		a.map((v, i) => Math.round(v + (b[i] - v) * t));
	const rgb = (c: number[]) => `rgb(${c[0]} ${c[1]} ${c[2]})`;

	const t = $derived(clamp(depth / 18));
	const top = $derived(rgb(t < 0.4 ? mix(SURFACE, MID, t / 0.4) : mix(MID, DEEP, (t - 0.4) / 0.6)));
	const bottom = $derived(rgb(mix(MID, DEEP, Math.min(1, 0.45 + t))));
	const rays = $derived(clamp(1 - depth / 14) * 0.9);

	let canvas = $state<HTMLCanvasElement>();

	$effect(() => {
		if (!canvas) return;
		const ctx = canvas.getContext('2d');
		if (!ctx) return;
		const particles = Array.from({ length: 90 }, () => ({
			x: Math.random(),
			y: Math.random(),
			r: 0.6 + Math.random() * 1.6,
			drift: 0.002 + Math.random() * 0.006,
			depth: 0.2 + Math.random() * 0.8
		}));
		let raf = 0;
		let last = performance.now();
		const frame = (now: number) => {
			const dt = Math.min(0.05, (now - last) / 1000);
			last = now;
			const dpr = Math.min(window.devicePixelRatio, 2);
			const w = window.innerWidth;
			const h = window.innerHeight;
			if (canvas!.width !== w * dpr) {
				canvas!.width = w * dpr;
				canvas!.height = h * dpr;
			}
			ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
			ctx.clearRect(0, 0, w, h);
			const still = viewport.reducedMotion;
			for (const p of particles) {
				if (!still) p.y -= p.drift * dt * 2;
				// Nearer particles move more with the scroll: parallax.
				const y = (((p.y - (viewport.y / h) * 0.25 * p.depth) % 1) + 1) % 1;
				ctx.globalAlpha = 0.18 + p.depth * 0.35;
				ctx.fillStyle = '#d8f4ff';
				ctx.beginPath();
				ctx.arc(p.x * w, y * h, p.r * p.depth, 0, Math.PI * 2);
				ctx.fill();
			}
			raf = requestAnimationFrame(frame);
		};
		raf = requestAnimationFrame(frame);
		const onVisibility = () => {
			cancelAnimationFrame(raf);
			if (!document.hidden) {
				last = performance.now();
				raf = requestAnimationFrame(frame);
			}
		};
		document.addEventListener('visibilitychange', onVisibility);
		return () => {
			cancelAnimationFrame(raf);
			document.removeEventListener('visibilitychange', onVisibility);
		};
	});
</script>

<div class="ocean" style:--top={top} style:--bottom={bottom} aria-hidden="true">
	<div class="rays" style:opacity={rays}>
		{#each [8, 22, 41, 58, 77] as left, i (left)}
			<span style:left="{left}%" style:animation-delay="{-i * 2.3}s" style:--w="{6 + (i % 3) * 4}vw"
			></span>
		{/each}
	</div>
	<canvas bind:this={canvas}></canvas>
</div>

<style>
	.ocean {
		position: fixed;
		inset: 0;
		z-index: -1;
		background: linear-gradient(180deg, var(--top) 0%, var(--bottom) 100%);
		transition: background 0.2s linear;
	}
	canvas {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}
	.rays {
		position: absolute;
		inset: -10% 0 0;
		overflow: hidden;
		mix-blend-mode: screen;
	}
	.rays span {
		position: absolute;
		top: -10%;
		width: var(--w);
		height: 130%;
		background: linear-gradient(180deg, rgb(200 245 255 / 0.28), rgb(200 245 255 / 0));
		transform-origin: top center;
		filter: blur(8px);
		animation: sway 11s ease-in-out infinite alternate;
	}
	@keyframes sway {
		from {
			transform: rotate(14deg) translateX(-2vw);
		}
		to {
			transform: rotate(22deg) translateX(2vw);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.rays span {
			animation: none;
			transform: rotate(18deg);
		}
	}
</style>
