<script lang="ts">
	import { T, useTask, useThrelte } from '@threlte/core';
	import { Color, FogExp2 } from 'three';
	import type { DiveSession } from '#lib/game/session.svelte.ts';
	import Seafloor from './Seafloor.svelte';
	import LightRays from './LightRays.svelte';
	import Surface from './Surface.svelte';
	import MarineSnow from './MarineSnow.svelte';
	import Diver from './Diver.svelte';
	import Photographer from './Photographer.svelte';
	import Creatures from './creatures/Creatures.svelte';
	import ReefDecor from './ReefDecor.svelte';
	import AdaptiveQuality from './AdaptiveQuality.svelte';
	import Posidonia from './Posidonia.svelte';
	import Kelp from './Kelp.svelte';
	import DiveBoat from './DiveBoat.svelte';
	import PostFX from './fx/PostFX.svelte';
	import { createCreatures } from '#lib/creatures/world.ts';
	import { ANIMALS, loadGltf } from './models.ts';
	import { water } from './water.ts';
	import { updateCaustics } from './causticsTexture.ts';
	import { view } from './fx/view.ts';
	import { createBackdrop, createWaterEnvironment, installWaterFog } from './lighting.ts';

	interface Props {
		session: DiveSession;
	}

	let { session }: Props = $props();

	/**
	 * Water colour (looking horizontally) for the fog and the backdrop, so distance
	 * dissolves into the water; lighting.ts brightens it upward and darkens it downward.
	 */
	const WATER = '#0e5a73';

	installWaterFog();

	// svelte-ignore state_referenced_locally
	const creatures = createCreatures(session.seed);

	const { scene, camera, renderer } = useThrelte();
	const fog = new FogExp2(WATER, 0.045);
	scene.fog = fog;
	// The backdrop shares the fog's colour object, so both follow the depth below.
	const backdrop = createBackdrop(fog.color);
	scene.environment = createWaterEnvironment(renderer);
	// An environment map lights a diffuse surface π× stronger than a hemisphere light of
	// the same colour (radiance vs irradiance); scale it back to the old brightness.
	scene.environmentIntensity = 1 / Math.PI;
	$effect(() => () => {
		scene.environment?.dispose();
		scene.environment = null;
		scene.environmentIntensity = 1;
		backdrop.geometry.dispose();
		backdrop.material.dispose();
	});

	// The dive can start once every animal model is in and the reef is built; until then
	// the ready screen says "Loading the reef…" (an invisible manta would be unfair).
	let reefBuilt = $state(false);

	// One clock for caustics and plant sway on every patched material.
	// The water itself: brighter, greener blue near the surface, deepening to dark blue,
	// so the whole picture darkens and cools as you descend, like a real dive.
	const shallow = new Color('#1d7a8c');
	const deep = new Color('#08394f');
	const waterNow = new Color();
	useTask((delta) => {
		water.uTime.value += delta;
		updateCaustics(renderer, water.uTime.value);
		const depth = Math.max(0, -$camera.position.y);
		waterNow.copy(shallow).lerp(deep, Math.min(1, Math.max(0, (depth - 2) / 20)));
		fog.color.copy(waterNow);
		backdrop.position.copy($camera.position);
	});
	const animalsLoaded = Promise.all(Object.values(ANIMALS).map(loadGltf));
	const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));
	$effect(() => {
		if (!reefBuilt) return;
		void animalsLoaded.then(async () => {
			// Let the animal models mount, then compile every shader and run one frame of
			// post-processing while the loading screen is up: otherwise the GPU compiles
			// them the first time each is seen, and the dive starts with a stutter.
			await nextFrame();
			await nextFrame();
			await renderer.compileAsync(scene, $camera);
			view.render?.();
			session.assetsReady = true;
		});
	});
</script>

<Diver {session} />
<AdaptiveQuality />
<PostFX lite={window.matchMedia('(pointer: coarse)').matches} />
<Photographer {session} {creatures} />
<Creatures {session} {creatures} />

<!-- Sky light comes from the environment map (the water itself, see lighting.ts);
     the sun adds direct light from above. -->
<T is={backdrop} />
<T.DirectionalLight position={[10, 30, 5]} intensity={1.6} color="#e6fbff" />

<!-- Underside of the surface: a bright, slightly translucent sheet at y = 0. -->
<Surface water={WATER} />

<Seafloor seed={session.seed} />
<ReefDecor seed={session.seed} onready={() => (reefBuilt = true)} />
<Posidonia seed={session.seed} />
<Kelp seed={session.seed} />
<DiveBoat seed={session.seed} />
<LightRays />
<MarineSnow center={$camera.position} />
