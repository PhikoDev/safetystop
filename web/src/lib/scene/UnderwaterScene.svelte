<script lang="ts">
	import { T, useThrelte } from '@threlte/core';
	import { BackSide, Color, FogExp2 } from 'three';
	import type { DiveSession } from '#lib/game/session.svelte.ts';
	import Seafloor from './Seafloor.svelte';
	import LightRays from './LightRays.svelte';
	import MarineSnow from './MarineSnow.svelte';
	import Diver from './Diver.svelte';
	import Photographer from './Photographer.svelte';
	import Creatures from './creatures/Creatures.svelte';
	import { createCreatures } from '#lib/creatures/world.ts';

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
<LightRays />
<MarineSnow center={$camera.position} />
