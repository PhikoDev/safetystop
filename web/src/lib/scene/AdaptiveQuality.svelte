<script lang="ts">
	import { useTask, useThrelte } from '@threlte/core';
	import { view } from './fx/view.ts';

	/**
	 * Keeps the frame rate up on slower devices: if the average over a few seconds drops
	 * below ~45 fps, first switch off ambient occlusion, then render fewer pixels (which
	 * everything else scales with). Steps down, never back up within a dive, so it doesn't
	 * oscillate.
	 */
	const STEPS = [1.75, 1.4, 1.1, 0.85];
	const WINDOW_S = 3;
	const MIN_FPS = 45;

	const { dpr } = useThrelte();
	let step = STEPS.findIndex((s) => s <= dpr.current);
	if (step < 0) step = STEPS.length - 1;

	let elapsed = 0;
	let frames = 0;
	let warmup = 2; // ignore shader compilation and model uploads right after start

	// Dev only: scripts taking stills (README, landing page) set this before the page loads,
	// so slow captures don't drop the quality mid-shoot.
	const holdQuality =
		import.meta.env.DEV && (window as { __holdQuality?: boolean }).__holdQuality === true;

	useTask((delta) => {
		if (holdQuality) return;
		if (warmup > 0) {
			warmup -= delta;
			return;
		}
		elapsed += delta;
		frames++;
		if (elapsed < WINDOW_S) return;
		const fps = frames / elapsed;
		elapsed = 0;
		frames = 0;
		// First give up ambient occlusion (a third of the frame on weaker GPUs), then pixels.
		if (fps < MIN_FPS && view.dropAmbientOcclusion?.()) {
			if (import.meta.env.DEV)
				console.info(`[quality] ${fps.toFixed(0)} fps → ambient occlusion off`);
			return;
		}
		if (fps < MIN_FPS && step < STEPS.length - 1) {
			step++;
			dpr.set(STEPS[step]);
			if (import.meta.env.DEV)
				console.info(`[quality] ${fps.toFixed(0)} fps → pixel ratio ${STEPS[step]}`);
		}
	});
</script>
