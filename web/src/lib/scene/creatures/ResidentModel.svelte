<script lang="ts">
	import { T, useTask, useThrelte } from '@threlte/core';
	import { Group } from 'three';
	import type { Resident, ResidentKind } from '#lib/creatures/resident.ts';
	import { ANIMALS } from '../models.ts';
	import { Rig, type RigOptions } from '../rig.ts';

	interface Props {
		resident: Resident;
	}

	let { resident }: Props = $props();

	interface Look {
		path: string;
		rig: RigOptions;
		/** Clip and speed while calm, and while fleeing. */
		calm: [string, number];
		flee?: [string, number];
	}

	const LOOKS: Record<ResidentKind, Look> = {
		butterflyfish: {
			path: ANIMALS.butterflyfish,
			rig: { scale: 0.45, lift: 0.35 },
			calm: ['Swim', 0.8],
			flee: ['Swim fast', 1.3]
		},
		grouper: {
			path: ANIMALS.grouper,
			rig: { scale: 1, lift: 0.3 },
			calm: ['Idle', 1],
			flee: ['Swim fast', 1.2]
		},
		barracuda: {
			path: ANIMALS.barracuda,
			rig: { scale: 1.1, lift: 0.25 },
			calm: ['Idle', 1],
			flee: ['Swim fast', 1.2]
		},
		moray: { path: ANIMALS.moray, rig: { scale: 0.9 }, calm: ['Idle', 1] },
		crab: { path: ANIMALS.crab, rig: { scale: 0.35 }, calm: ['Walk', 0.6], flee: ['Run', 1.3] },
		clam: { path: ANIMALS.clam, rig: { scale: 0.8 }, calm: ['Idle', 1] },
		anemone: { path: ANIMALS.anemone, rig: { scale: 0.75 }, calm: ['Idle', 0.8] },
		seastar: { path: ANIMALS.seastar, rig: { scale: 1 }, calm: ['Idle', 1] },
		urchin: { path: ANIMALS.urchin, rig: { scale: 0.18 }, calm: ['Idle', 0.6] },
		jellyfish: { path: ANIMALS.jellyfish, rig: { scale: 0.25, lift: 1.2 }, calm: ['Swim', 0.5] }
	};
	/** Past this they're lost in the fog: hide them and skip their animation. */
	const ACTIVE_DISTANCE = 42;

	// svelte-ignore state_referenced_locally
	const look = LOOKS[resident.resident];
	let body = $state<Group>();
	let rig = $state.raw<Rig>();
	void Rig.load(look.path, look.rig).then((r) => (rig = r));

	const { camera } = useThrelte();
	let wasHidden = false;

	useTask((delta) => {
		if (!body || !rig) return;
		const near = resident.position.distanceTo(camera.current.position) < ACTIVE_DISTANCE;
		body.visible = near;
		if (!near) return;
		body.position.copy(resident.position);
		body.rotation.y = Math.atan2(resident.heading.x, resident.heading.z);

		const h = resident.hideAmount;
		if (resident.resident === 'moray') {
			// Pulls back down into its hole.
			rig.model.position.y = -h * 0.7;
			rig.model.position.z = -h * 0.3;
		}
		if (resident.resident === 'clam') {
			const hidden = resident.state === 'hidden';
			if (hidden && !wasHidden) rig.playOnce('React', 'Idle');
			wasHidden = hidden;
		} else {
			const [clip, speed] = resident.state === 'fleeing' && look.flee ? look.flee : look.calm;
			rig.play(clip, speed);
		}
		rig.update(delta);
	});
</script>

<T.Group bind:ref={body}>
	{#if rig}
		<T is={rig.root} />
	{/if}
</T.Group>
