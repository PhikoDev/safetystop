<script lang="ts">
	import { T, useTask, useThrelte } from '@threlte/core';
	import { BackSide, Color, FogExp2 } from 'three';
	import type { DiveSession } from '#lib/game/session.svelte.ts';
	import Seafloor from './Seafloor.svelte';
	import LightRays from './LightRays.svelte';
	import MarineSnow from './MarineSnow.svelte';
	import Diver from './Diver.svelte';
	import Photographer from './Photographer.svelte';
	import Creatures from './creatures/Creatures.svelte';
	import ReefDecor from './ReefDecor.svelte';
	import AmbientLife from './AmbientLife.svelte';
	import { createCreatures } from '#lib/creatures/world.ts';
	import { ANIMALS, loadGltf } from './models.ts';
	import { water } from './water.ts';

	interface Props {
		session: DiveSession;
	}

	let { session }: Props = $props();

	/** Water colour doubles as background and fog colour so distance dissolves into blue. */
	const WATER = '#0e5a73';

	// svelte-ignore state_referenced_locally
	const creatures = createCreatures(session.seed);

	const { scene, camera } = useThrelte();
	scene.background = new Color(WATER);
	scene.fog = new FogExp2(WATER, 0.045);

	// The dive can start once every animal model is in and the reef is built; until then
	// the ready screen says "Loading the reef…" (an invisible manta would be unfair).
	let reefBuilt = $state(false);

	// One clock for caustics and plant sway on every patched material.
	useTask((delta) => {
		water.uTime.value += delta;
	});
	const animalsLoaded = Promise.all(Object.values(ANIMALS).map(loadGltf));
	$effect(() => {
		if (!reefBuilt) return;
		void animalsLoaded.then(() => (session.assetsReady = true));
	});
</script>

<Diver {session} />
<Photographer {session} {creatures} />
<Creatures {session} {creatures} />

<!-- Sunlight filtered through water: cyan sky light, deep-blue bounce from below. -->
<T.HemisphereLight args={['#9fe8ff', '#0a2a3a', 1.4]} />
<T.DirectionalLight position={[10, 30, 5]} intensity={1.6} color="#e6fbff" />

<!-- Underside of the surface: a bright, slightly translucent sheet at y = 0. -->
<T.Mesh rotation.x={-Math.PI / 2} position.y={0}>
	<T.PlaneGeometry args={[400, 400]} />
	<T.MeshBasicMaterial color="#7fd6ea" side={BackSide} transparent opacity={0.6} />
</T.Mesh>

<Seafloor seed={session.seed} />
<ReefDecor seed={session.seed} onready={() => (reefBuilt = true)} />
<AmbientLife seed={session.seed} diver={session.diver.position} />
<LightRays />
<MarineSnow center={$camera.position} />
