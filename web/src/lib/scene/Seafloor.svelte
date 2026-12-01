<script lang="ts">
	import { T } from '@threlte/core';
	import { PlaneGeometry } from 'three';
	import { FLOOR_DEPTH, FLOOR_SEGMENTS, FLOOR_SIZE, vertexHeight } from '#lib/sim/terrain.ts';

	interface Props {
		/** Reef layout seed; the daily challenge will feed this in Phase 5. */
		seed: number;
	}

	let { seed }: Props = $props();

	/**
	 * Low-poly sand floor: a coarse grid displaced by the shared terrain function and
	 * rendered with flat shading so each facet reads as a distinct plane. (The rocks are
	 * drawn by ReefDecor, as boulders.)
	 */
	function buildFloor(seed: number) {
		const geo = new PlaneGeometry(FLOOR_SIZE, FLOOR_SIZE, FLOOR_SEGMENTS, FLOOR_SEGMENTS);
		geo.rotateX(-Math.PI / 2);
		const pos = geo.attributes.position;
		for (let i = 0; i < pos.count; i++) {
			pos.setY(i, vertexHeight(seed, pos.getX(i), pos.getZ(i)));
		}
		geo.computeVertexNormals();
		return geo;
	}

	const floor = $derived(buildFloor(seed));

	$effect(() => () => floor.dispose());
</script>

<T.Mesh geometry={floor} position.y={-FLOOR_DEPTH}>
	<T.MeshStandardMaterial color="#c9b98f" flatShading roughness={1} />
</T.Mesh>
