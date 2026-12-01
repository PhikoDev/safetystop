<script lang="ts">
	import { T } from '@threlte/core';
	import { IcosahedronGeometry, PlaneGeometry } from 'three';
	import {
		FLOOR_DEPTH,
		FLOOR_SEGMENTS,
		FLOOR_SIZE,
		generateRocks,
		vertexHeight
	} from '#lib/sim/terrain.ts';

	interface Props {
		/** Reef layout seed; the daily challenge will feed this in Phase 5. */
		seed: number;
	}

	let { seed }: Props = $props();

	/**
	 * Low-poly sand floor: a coarse grid displaced by the shared terrain function and
	 * rendered with flat shading so each facet reads as a distinct plane.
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

	const rockColors = ['#5d6b6a', '#6f6152', '#4f5f63', '#7a6a58'];

	const floor = $derived(buildFloor(seed));
	const rocks = $derived(generateRocks(seed));
	// One shared detail-0 icosahedron: 20 faces is the whole low-poly look.
	const rockGeometry = new IcosahedronGeometry(1, 0);

	$effect(() => () => floor.dispose());
</script>

<T.Mesh geometry={floor} position.y={-FLOOR_DEPTH}>
	<T.MeshStandardMaterial color="#c9b98f" flatShading roughness={1} />
</T.Mesh>

{#each rocks as rock, i (i)}
	<T.Mesh
		geometry={rockGeometry}
		position={rock.position}
		scale={rock.scale}
		rotation={rock.rotation}
	>
		<T.MeshStandardMaterial color={rockColors[rock.colorIndex]} flatShading roughness={0.95} />
	</T.Mesh>
{/each}
