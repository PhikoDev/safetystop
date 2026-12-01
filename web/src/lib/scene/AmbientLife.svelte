<script lang="ts">
	import { T, useTask, useThrelte } from '@threlte/core';
	import type { Vector3 } from 'three';
	import { reefLayout, type AmbientKind, type AmbientPlacement } from '#lib/reef/layout.ts';
	import { ANIMALS } from './models.ts';
	import { Rig, type RigOptions } from './rig.ts';

	interface Props {
		seed: number;
		diver: Vector3;
	}

	let { seed, diver }: Props = $props();

	/**
	 * Reef residents that make the place feel inhabited. They aren't in the spawn table,
	 * so the camera never credits them; they're scenery that happens to breathe.
	 */
	const SPECS: Record<AmbientKind, { path: string; rig: RigOptions; clip: string; speed: number }> =
		{
			butterflyfish: {
				path: ANIMALS.butterflyfish,
				rig: { scale: 0.45, lift: 0.35 },
				clip: 'Swim',
				speed: 0.8
			},
			grouper: { path: ANIMALS.grouper, rig: { scale: 1, lift: 0.3 }, clip: 'Idle', speed: 1 },
			barracuda: {
				path: ANIMALS.barracuda,
				rig: { scale: 1.1, lift: 0.25 },
				clip: 'Idle',
				speed: 1
			},
			moray: { path: ANIMALS.moray, rig: { scale: 0.9 }, clip: 'Idle', speed: 1 },
			crab: { path: ANIMALS.crab, rig: { scale: 0.35 }, clip: 'Walk', speed: 0.6 },
			clam: { path: ANIMALS.clam, rig: { scale: 0.8 }, clip: 'Idle', speed: 1 },
			anemone: { path: ANIMALS.anemone, rig: { scale: 0.75 }, clip: 'Idle', speed: 0.8 }
		};
	/** Past this they're lost in the fog: hide them and skip their animation. */
	const ACTIVE_DISTANCE = 42;

	interface Resident {
		place: AmbientPlacement;
		rig: Rig;
		t: number;
		/** Clam: closed recently, waiting for the diver to back off. */
		startled: boolean;
	}

	let residents = $state.raw<Resident[]>([]);

	$effect(() => {
		let cancelled = false;
		void Promise.all(
			reefLayout(seed).ambient.map(async (place) => {
				const spec = SPECS[place.kind];
				const rig = await Rig.load(spec.path, spec.rig);
				rig.root.position.set(place.x, place.y, place.z);
				rig.root.rotation.y = place.rotY;
				rig.play(spec.clip, spec.speed);
				return { place, rig, t: Math.random() * 100, startled: false };
			})
		).then((r) => {
			if (!cancelled) residents = r;
		});
		return () => {
			cancelled = true;
		};
	});

	const { camera } = useThrelte();

	useTask((delta) => {
		const eye = camera.current.position;
		for (const r of residents) {
			const { place, rig } = r;
			const near = rig.root.position.distanceTo(eye) < ACTIVE_DISTANCE;
			rig.root.visible = near;
			if (!near) continue;
			r.t += delta;
			switch (place.kind) {
				case 'butterflyfish': {
					// Slow circles around their coral head.
					const a = r.t * 0.22 + place.rotY;
					rig.root.position.set(
						place.x + Math.cos(a) * 1.6,
						place.y + Math.sin(r.t * 0.7) * 0.15,
						place.z + Math.sin(a) * 1.6
					);
					rig.root.rotation.y = -a;
					break;
				}
				case 'grouper':
				case 'barracuda':
					// Hanging in the water, slowly turning to look around.
					rig.root.rotation.y = place.rotY + Math.sin(r.t * 0.15) * 0.6;
					break;
				case 'crab': {
					// Sideways scuttle back and forth along the sand.
					const s = Math.sin(r.t * 0.25) * 1.2;
					rig.root.position.set(
						place.x + Math.cos(place.rotY) * s,
						place.y,
						place.z - Math.sin(place.rotY) * s
					);
					break;
				}
				case 'clam': {
					const close = rig.root.position.distanceTo(diver) < 2.2;
					if (close && !r.startled) rig.playOnce('React', 'Idle');
					r.startled = close;
					break;
				}
			}
			rig.update(delta);
		}
	});
</script>

{#each residents as r (r.rig.root.uuid)}
	<T is={r.rig.root} />
{/each}
