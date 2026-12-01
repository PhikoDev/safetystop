<script lang="ts">
	import { T, useTask } from '@threlte/core';
	import { Group, Vector3 } from 'three';
	import type { Turtle } from '#lib/creatures/turtle.ts';
	import { ANIMALS, tint } from '../models.ts';
	import { Rig } from '../rig.ts';

	interface Props {
		turtle: Turtle;
	}

	let { turtle }: Props = $props();

	let body = $state<Group>();
	let rig = $state.raw<Rig>();
	const ahead = new Vector3();

	// svelte-ignore state_referenced_locally
	const hawksbill = turtle.speciesId === 'hawksbill-turtle';
	// The model is a ~1.6 m green turtle; hawksbills are smaller and warmer-toned.
	void Rig.load(ANIMALS.turtle, { scale: hawksbill ? 0.7 : 0.85, lift: 0.37 }).then((r) => {
		if (hawksbill) tint(r.root, '#f0b878');
		rig = r;
	});

	useTask((delta) => {
		if (!body || !rig) return;
		body.position.copy(turtle.position);
		body.lookAt(ahead.copy(turtle.position).add(turtle.heading));
		// Cruising turtles barely scull; a spooked one strokes hard.
		if (turtle.state === 'fleeing') rig.play('Swim fast', 1.3);
		else rig.play('Swim', 0.6);
		rig.update(delta);
	});
</script>

<T.Group bind:ref={body}>
	{#if rig}
		<T is={rig.root} />
	{/if}
</T.Group>
