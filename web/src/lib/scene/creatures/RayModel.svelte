<script lang="ts">
	import { T, useTask } from '@threlte/core';
	import { DoubleSide, Group, MeshStandardMaterial, Vector3 } from 'three';
	import { rayWingGeometry } from '#lib/creatures/meshes.ts';
	import type { Ray } from '#lib/creatures/ray.ts';

	interface Props {
		ray: Ray;
	}

	let { ray }: Props = $props();

	// Reef mantas span 3-5 m (wing geometry is 4.4 m at scale 1); eagle rays ~2 m.
	const looks = {
		manta: { scale: 1.05, color: '#23292f', tail: 0.9, flap: 0.9 },
		eagleRay: { scale: 0.5, color: '#3b4654', tail: 2.4, flap: 1.4 }
	};
	// svelte-ignore state_referenced_locally
	const look = looks[ray.kind];

	const wing = rayWingGeometry();
	const material = new MeshStandardMaterial({
		color: look.color,
		flatShading: true,
		side: DoubleSide,
		roughness: 0.5
	});

	let group = $state<Group>();
	let left = $state<Group>();
	let right = $state<Group>();
	const ahead = new Vector3();
	let time = 0;

	useTask((delta) => {
		if (!group || !left || !right) return;
		group.visible = ray.present;
		if (!ray.present) return;
		time += delta * (ray.state === 'fleeing' ? 2.2 : 1);
		group.position.copy(ray.position);
		group.lookAt(ahead.copy(ray.position).add(ray.heading));
		// Slow, deep wingbeats: tips travel much further than the body.
		const beat = Math.sin(time * look.flap) * 0.38;
		right.rotation.z = beat;
		left.rotation.z = -beat;
	});
</script>

<T.Group bind:ref={group} visible={false} scale={look.scale}>
	<T.Mesh scale={[0.42, 0.2, 0.95]} {material}>
		<T.OctahedronGeometry args={[1, 0]} />
	</T.Mesh>
	<T.Group bind:ref={right}>
		<T.Mesh geometry={wing} {material} />
	</T.Group>
	<T.Group bind:ref={left} scale.x={-1}>
		<T.Mesh geometry={wing} {material} />
	</T.Group>
	{#if ray.kind === 'manta'}
		<!-- Cephalic fins, the manta's "horns". -->
		{#each [-1, 1] as side (side)}
			<T.Mesh
				position={[side * 0.3, 0, 1.0]}
				rotation.x={Math.PI / 2}
				scale={[0.6, 1, 0.6]}
				{material}
			>
				<T.ConeGeometry args={[0.12, 0.45, 4]} />
			</T.Mesh>
		{/each}
	{/if}
	<T.Mesh position={[0, 0, -0.9 - look.tail / 2]} rotation.x={-Math.PI / 2} {material}>
		<T.ConeGeometry args={[0.04, look.tail, 4]} />
	</T.Mesh>
</T.Group>
