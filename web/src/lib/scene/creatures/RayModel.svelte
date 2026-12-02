<script lang="ts">
	import { T, useTask } from '@threlte/core';
	import { Group, Vector3 } from 'three';
	import type { Ray } from '#lib/creatures/ray.ts';
	import { ANIMALS, tint } from '../models.ts';
	import { Rig, type RigOptions } from '../rig.ts';

	interface Props {
		ray: Ray;
	}

	let { ray }: Props = $props();

	/**
	 * Manta: Quaternius model (~8 m wide as exported), scaled to a 3.7 m reef manta.
	 * Eagle ray: the Polyfork stingray at ~2.2 m, darkened toward the eagle ray's
	 * near-black back. Shark: the Polyfork reef shark, 1.6 m like a whitetip.
	 */
	const looks: Record<
		Ray['kind'],
		{ path: string; rig: RigOptions; tint?: string; swim: [string, number]; flee: [string, number] }
	> = {
		manta: {
			path: ANIMALS.manta,
			rig: { scale: 0.45, yaw: 0 },
			swim: ['Swim', 0.55],
			flee: ['Swim', 1.4]
		},
		shark: {
			path: ANIMALS.shark,
			rig: { scale: 1, lift: 0.26 },
			swim: ['Swim', 0.7],
			flee: ['Swim fast', 1.3]
		},
		eagleRay: {
			path: ANIMALS.eagleRay,
			// Wider and flatter than the stingray's round disc: an eagle ray's pointed wings.
			rig: { scale: 1.6, lift: 0.1, stretch: [1.6, 0.8, 1.1] },
			tint: '#7c8796',
			swim: ['Swim', 0.7],
			flee: ['Swim fast', 1.2]
		}
	};
	// svelte-ignore state_referenced_locally
	const look = looks[ray.kind];

	let group = $state<Group>();
	let rig = $state.raw<Rig>();
	void Rig.load(look.path, look.rig).then((r) => {
		if (look.tint) tint(r.root, look.tint);
		rig = r;
	});
	const ahead = new Vector3();

	useTask((delta) => {
		if (!group || !rig) return;
		group.visible = ray.present;
		if (!ray.present) return;
		group.position.copy(ray.position);
		group.lookAt(ahead.copy(ray.position).add(ray.heading));
		const [clip, speed] = ray.state === 'fleeing' ? look.flee : look.swim;
		rig.play(clip, speed);
		rig.update(delta);
	});
</script>

<T.Group bind:ref={group} visible={false}>
	{#if rig}
		<T is={rig.root} />
	{/if}
</T.Group>
