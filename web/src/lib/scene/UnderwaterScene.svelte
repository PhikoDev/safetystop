<script lang="ts">
	import { T, useThrelte } from '@threlte/core';
	import { OrbitControls } from '@threlte/extras';
	import { BackSide, Color, FogExp2 } from 'three';
	import Seafloor from './Seafloor.svelte';
	import LightRays from './LightRays.svelte';
	import MarineSnow from './MarineSnow.svelte';

	interface Props {
		seed: number;
	}

	let { seed }: Props = $props();

	/** Water colour doubles as background and fog colour so distance dissolves into blue. */
	const WATER = '#0e5a73';

	const { scene } = useThrelte();
	scene.background = new Color(WATER);
	scene.fog = new FogExp2(WATER, 0.045);
</script>

<!-- Phase 1: free-look camera. Phase 2 replaces this with the diver controller. -->
<T.PerspectiveCamera makeDefault position={[0, -8, 14]} fov={65} near={0.1} far={200}>
	<OrbitControls
		target={[0, -12, 0]}
		enableDamping
		maxDistance={40}
		minDistance={4}
		maxPolarAngle={Math.PI * 0.85}
	/>
</T.PerspectiveCamera>

<!-- Sunlight filtered through water: cyan sky light, deep-blue bounce from below. -->
<T.HemisphereLight args={['#9fe8ff', '#0a2a3a', 1.4]} />
<T.DirectionalLight position={[10, 30, 5]} intensity={1.6} color="#e6fbff" />

<!-- Underside of the surface: a bright, slightly translucent sheet at y = 0. -->
<T.Mesh rotation.x={-Math.PI / 2} position.y={0}>
	<T.PlaneGeometry args={[400, 400]} />
	<T.MeshBasicMaterial color="#7fd6ea" side={BackSide} transparent opacity={0.6} />
</T.Mesh>

<Seafloor {seed} />
<LightRays />
<MarineSnow />
