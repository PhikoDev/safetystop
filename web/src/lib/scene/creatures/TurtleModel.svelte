<script lang="ts">
	import { T, useTask } from '@threlte/core';
	import { DoubleSide, Group, Vector3 } from 'three';
	import type { Turtle } from '#lib/creatures/turtle.ts';

	interface Props {
		turtle: Turtle;
	}

	let { turtle }: Props = $props();

	const looks: Record<string, { shell: string; skin: string }> = {
		'green-sea-turtle': { shell: '#6b5a3a', skin: '#9aa37a' },
		'hawksbill-turtle': { shell: '#8a5a2b', skin: '#c2a477' }
	};
	// svelte-ignore state_referenced_locally
	const look = looks[turtle.speciesId] ?? looks['green-sea-turtle'];

	let body = $state<Group>();
	// Flipper pivots sit at the shoulder/hip so rotating them swings the flipper.
	let frontLeft = $state<Group>();
	let frontRight = $state<Group>();
	let backLeft = $state<Group>();
	let backRight = $state<Group>();
	const ahead = new Vector3();
	let time = 0;

	useTask((delta) => {
		if (!body || !frontLeft || !frontRight || !backLeft || !backRight) return;
		// Fleeing turtles stroke hard and fast; cruising ones barely scull.
		const fleeing = turtle.state === 'fleeing';
		time += delta * (fleeing ? 3 : 1);
		body.position.copy(turtle.position);
		body.lookAt(ahead.copy(turtle.position).add(turtle.heading));
		const stroke = Math.sin(time * 1.6) * (fleeing ? 0.55 : 0.3);
		frontLeft.rotation.z = 0.1 + stroke;
		frontRight.rotation.z = -0.1 - stroke;
		backLeft.rotation.y = 0.5 + stroke * 0.3;
		backRight.rotation.y = -0.5 - stroke * 0.3;
	});
</script>

{#snippet flipper(x: number, z: number, length: number, width: number)}
	<T.Mesh position={[x, 0, z]} scale={[length, 0.04, width]} rotation.y={Math.sign(x) * -0.4}>
		<T.OctahedronGeometry args={[1, 0]} />
		<T.MeshStandardMaterial color={look.skin} flatShading side={DoubleSide} />
	</T.Mesh>
{/snippet}

<T.Group bind:ref={body}>
	<!-- Shell: a squashed icosahedron; the low-poly facets read as scutes. -->
	<T.Mesh scale={[0.62, 0.24, 0.8]}>
		<T.IcosahedronGeometry args={[1, 0]} />
		<T.MeshStandardMaterial color={look.shell} flatShading roughness={0.8} />
	</T.Mesh>
	<T.Mesh position={[0, -0.04, 0.95]} scale={[0.17, 0.14, 0.22]}>
		<T.IcosahedronGeometry args={[1, 0]} />
		<T.MeshStandardMaterial color={look.skin} flatShading />
	</T.Mesh>

	<T.Group bind:ref={frontLeft} position={[-0.55, -0.05, 0.4]}>
		{@render flipper(-0.4, -0.1, 0.5, 0.17)}
	</T.Group>
	<T.Group bind:ref={frontRight} position={[0.55, -0.05, 0.4]}>
		{@render flipper(0.4, -0.1, 0.5, 0.17)}
	</T.Group>
	<T.Group bind:ref={backLeft} position={[-0.4, -0.05, -0.65]}>
		{@render flipper(-0.15, -0.12, 0.2, 0.14)}
	</T.Group>
	<T.Group bind:ref={backRight} position={[0.4, -0.05, -0.65]}>
		{@render flipper(0.15, -0.12, 0.2, 0.14)}
	</T.Group>
</T.Group>
