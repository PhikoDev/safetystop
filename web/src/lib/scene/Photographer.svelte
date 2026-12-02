<script lang="ts">
	import { useTask, useThrelte } from '@threlte/core';
	import type { DiveSession } from '#lib/game/session.svelte.ts';
	import type { Creature } from '#lib/creatures/types.ts';
	import { evaluateShot } from '#lib/creatures/photo.ts';
	import { view } from './fx/view.ts';
	import { obstacles as reefObstacles } from '#lib/reef/layout.ts';

	interface Props {
		session: DiveSession;
		creatures: readonly Creature[];
	}

	let { session, creatures }: Props = $props();

	const { renderer, scene, camera } = useThrelte();
	// svelte-ignore state_referenced_locally
	const obstacles = reefObstacles(session.seed);

	const THUMB_W = 320;
	const THUMB_H = 180;
	const thumbCanvas = document.createElement('canvas');
	thumbCanvas.width = THUMB_W;
	thumbCanvas.height = THUMB_H;
	const thumbCtx = thumbCanvas.getContext('2d');

	/**
	 * Grab the frame as a small JPEG. Rendering and copying in the same task means the
	 * WebGL drawing buffer is still intact, so no `preserveDrawingBuffer` (and its
	 * per-frame cost) is needed.
	 */
	function captureThumbnail(): string {
		const cam = camera.current;
		// Same graded image the player sees, when the post-processing chain is on.
		if (view.render) view.render();
		else renderer.render(scene, cam);
		const src = renderer.domElement;
		// Centre-crop to 16:9 so every thumbnail has the same shape.
		const srcAspect = src.width / src.height;
		const sw = srcAspect > 16 / 9 ? src.height * (16 / 9) : src.width;
		const sh = srcAspect > 16 / 9 ? src.height : src.width / (16 / 9);
		thumbCtx?.drawImage(
			src,
			(src.width - sw) / 2,
			(src.height - sh) / 2,
			sw,
			sh,
			0,
			0,
			THUMB_W,
			THUMB_H
		);
		return thumbCanvas.toDataURL('image/jpeg', 0.78);
	}

	function shoot() {
		if (!session.canShoot()) return;
		const candidate = evaluateShot(camera.current, creatures, obstacles);
		const thumbnail = captureThumbnail();
		session.takePhoto(
			candidate
				? {
						instanceId: candidate.creature.id,
						speciesId: candidate.creature.speciesId,
						distanceCm: candidate.distanceCm,
						centerOffsetPermille: candidate.centerOffsetPermille,
						state: candidate.state
					}
				: null,
			thumbnail
		);
	}

	function onMouseDown(e: MouseEvent) {
		if (e.button === 0 && document.pointerLockElement === renderer.domElement) shoot();
	}

	function onKeyDown(e: KeyboardEvent) {
		if ((e.code === 'KeyF' || e.code === 'Enter') && !e.repeat) shoot();
	}

	// Viewfinder focus hint at ~10 Hz: enough to feel live, cheap on mobile.
	let sinceFocus = 0;
	// svelte-ignore state_referenced_locally
	let handledShutter = session.shutterRequests;
	useTask((delta) => {
		// Touch shutter button (outside the canvas) → fire on the next frame.
		if (session.shutterRequests !== handledShutter) {
			handledShutter = session.shutterRequests;
			shoot();
		}
		sinceFocus += delta;
		if (sinceFocus < 0.1) return;
		sinceFocus = 0;
		if (session.status !== 'diving') {
			if (session.focus) session.focus = null;
			return;
		}
		const c = evaluateShot(camera.current, creatures, obstacles);
		const next = c
			? { speciesId: c.creature.speciesId, points: c.grade.points, state: c.state }
			: null;
		const prev = session.focus;
		if (
			prev?.speciesId !== next?.speciesId ||
			prev?.points !== next?.points ||
			prev?.state !== next?.state
		) {
			session.focus = next;
		}
	});

	// Dev-only handles for scripted browser checks (aim the camera, trigger the shutter).
	$effect(() => {
		if (import.meta.env.DEV)
			Object.assign(window, { __creatures: creatures, __shoot: shoot, __renderer: renderer });
	});
</script>

<svelte:window onmousedown={onMouseDown} onkeydown={onKeyDown} />
