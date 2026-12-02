<script lang="ts">
	import { useTask } from '@threlte/core';
	import type { DiveSession } from '#lib/game/session.svelte.ts';
	import type { Creature, WorldContext } from '#lib/creatures/types.ts';
	import { updateCreatures } from '#lib/creatures/world.ts';
	import { School } from '#lib/creatures/school.ts';
	import { Turtle } from '#lib/creatures/turtle.ts';
	import { Octopus } from '#lib/creatures/octopus.ts';
	import { Ray, sharkThreat } from '#lib/creatures/ray.ts';
	import { Resident } from '#lib/creatures/resident.ts';
	import FishSchool from './FishSchool.svelte';
	import TurtleModel from './TurtleModel.svelte';
	import OctopusModel from './OctopusModel.svelte';
	import RayModel from './RayModel.svelte';
	import ResidentModel from './ResidentModel.svelte';

	interface Props {
		session: DiveSession;
		creatures: readonly Creature[];
	}

	let { session, creatures }: Props = $props();

	const shark = $derived(
		creatures.find((c): c is Ray => c instanceof Ray && c.kind === 'shark') ?? null
	);

	// svelte-ignore state_referenced_locally
	const ctx: WorldContext = {
		diverPosition: session.diver.position,
		diverVelocity: session.diver.velocity,
		gameMs: 0,
		stopActive: false,
		stopElapsedMs: 0,
		time: 0
	};

	useTask((delta) => {
		// Creatures live on even while paused (it's a reef, not a freeze-frame), but
		// game-time-driven appearances only advance while the dive clock runs.
		ctx.time += delta;
		ctx.gameMs = session.gameTimeMs;
		ctx.stopActive = session.status === 'diving' && session.stopActive;
		ctx.stopElapsedMs = session.dive.stopElapsedMs;
		updateCreatures(creatures, Math.min(delta, 0.1), ctx);
		if (session.status !== 'diving') return;
		const threat = shark ? sharkThreat(shark.distanceToDiver) : 'none';
		if (threat === 'bite') session.biteByShark();
		else session.sharkClose = threat === 'warning';
	});
</script>

{#each creatures as creature (creature.id)}
	{#if creature instanceof School}
		<FishSchool school={creature} />
	{:else if creature instanceof Turtle}
		<TurtleModel turtle={creature} />
	{:else if creature instanceof Octopus}
		<OctopusModel octopus={creature} />
	{:else if creature instanceof Ray}
		<RayModel ray={creature} />
	{:else if creature instanceof Resident}
		<ResidentModel resident={creature} />
	{/if}
{/each}
