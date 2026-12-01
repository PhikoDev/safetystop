<script lang="ts">
	import { T, useTask } from '@threlte/core';
	import { Color, Group, MeshStandardMaterial } from 'three';
	import type { Octopus } from '#lib/creatures/octopus.ts';

	interface Props {
		octopus: Octopus;
	}

	let { octopus }: Props = $props();

	const ARMS = 8;
	// Arms fan out over ~250°, leaving the back (against the rock) clear.
	const armAngles = Array.from(
		{ length: ARMS },
		(_, i) => (i / ARMS) * Math.PI * 1.4 - Math.PI * 0.7
	);
	// svelte-ignore state_referenced_locally
	const { position, facing, rockColor } = octopus;

	// One shared material, so colour changes (camouflage) are a single uniform update.
	const material = new MeshStandardMaterial({ flatShading: true, roughness: 0.7 });
	const calmA = new Color('#b4553a');
	const calmB = new Color('#d9a46b');
	const rock = new Color(rockColor);
	const mix = new Color();

	let body = $state<Group>();
	let arms = $state<Group>();
	let time = Math.random() * 10;

	useTask((delta) => {
		if (!body || !arms) return;
		time += delta;
		const h = octopus.hideAmount;
		// Day octopuses flicker between mottled colours when calm, and match the rock when hiding.
		mix.copy(calmA).lerp(calmB, 0.5 + 0.5 * Math.sin(time * 0.9));
		material.color.copy(mix).lerp(rock, h);
		body.scale.set(1 + h * 0.15, 1 - h * 0.65, 1 + h * 0.15);
		arms.scale.setScalar(1 - h * 0.55);
		arms.rotation.y = Math.sin(time * 0.4) * 0.15;
	});
</script>

<T.Group
	position={[position.x, position.y, position.z]}
	rotation.y={Math.atan2(facing.x, facing.z)}
>
	<!-- Mantle sits back toward the rock, arms spill forward onto the sand. -->
	<T.Group bind:ref={body} position={[0, 0.05, -0.15]}>
		<T.Mesh position={[0, 0.32, -0.08]} scale={[0.3, 0.4, 0.36]} rotation.x={-0.5} {material}>
			<T.IcosahedronGeometry args={[1, 0]} />
		</T.Mesh>
	</T.Group>
	<T.Group bind:ref={arms} position={[0, 0.06, 0]}>
		{#each armAngles as angle, i (i)}
			<T.Group rotation.y={angle}>
				<!-- A cone lying on its side: thick at the body, tapering to the tip. -->
				<T.Mesh position={[0, 0, 0.42]} rotation.x={Math.PI / 2 + 0.12} {material}>
					<T.ConeGeometry args={[0.07, 0.8, 4]} />
				</T.Mesh>
			</T.Group>
		{/each}
	</T.Group>
</T.Group>
