/**
 * Scroll state for the landing page's scrollytelling: one passive scroll listener,
 * throttled to animation frames, feeding reactive values every chapter derives from.
 * Only transforms and opacity are animated off these, so the page stays on the
 * compositor and smooth.
 */
export const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** 0 → 1 across [from, to] of a progress value. */
export const range = (p: number, from: number, to: number) => clamp((p - from) / (to - from));
export const ease = (t: number) => t * t * (3 - 2 * t);

class Viewport {
	y = $state(0);
	h = $state(900);
	w = $state(1280);
	reducedMotion = $state(false);
	#started = false;

	start() {
		if (this.#started || typeof window === 'undefined') return;
		this.#started = true;
		let queued = false;
		const read = () => {
			this.y = window.scrollY;
			this.h = window.innerHeight;
			this.w = window.innerWidth;
			queued = false;
		};
		window.addEventListener(
			'scroll',
			() => {
				if (!queued) {
					queued = true;
					requestAnimationFrame(read);
				}
			},
			{ passive: true }
		);
		window.addEventListener('resize', read);
		read();
		const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
		this.reducedMotion = motion.matches;
		motion.addEventListener('change', (e) => (this.reducedMotion = e.matches));
	}
}

export const viewport = new Viewport();

/**
 * A section whose scroll progress drives an animation. Bind its element with
 * `bind:this={tracked.el}`; `progress` runs 0 → 1 while a tall section with a sticky
 * inner panel scrolls past (the panel stays pinned in between).
 */
export class Tracked {
	el = $state<HTMLElement>();
	top = $state(0);
	height = $state(1);

	constructor() {
		$effect(() => {
			const el = this.el;
			if (!el) return;
			const measure = () => {
				const r = el.getBoundingClientRect();
				this.top = r.top + window.scrollY;
				this.height = r.height;
			};
			measure();
			const ro = new ResizeObserver(measure);
			ro.observe(document.body);
			return () => ro.disconnect();
		});
	}

	/** 0 when the section's top reaches the top of the viewport, 1 when its end does. */
	get progress() {
		return clamp((viewport.y - this.top) / Math.max(1, this.height - viewport.h));
	}

	/** 0 → 1 as the section enters from the bottom of the viewport (for entrances). */
	get entering() {
		return clamp((viewport.y + viewport.h - this.top) / viewport.h);
	}
}

/** Svelte action: marks the element `.reveal`, and adds `.in` once it scrolls into view. */
export function reveal(node: HTMLElement) {
	node.classList.add('reveal');
	const io = new IntersectionObserver(
		(entries) => {
			for (const e of entries) {
				if (e.isIntersecting) {
					node.classList.add('in');
					io.unobserve(node);
				}
			}
		},
		{ rootMargin: '0px 0px -12% 0px' }
	);
	io.observe(node);
	return { destroy: () => io.disconnect() };
}
