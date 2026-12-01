<script lang="ts">
	import { T } from '@threlte/core';
	import { IcosahedronGeometry, PlaneGeometry } from 'three';
	import { mulberry32 } from '#lib/sim/prng.ts';

	interface Props {
		/** Reef layout seed; the daily challenge will feed this in Phase 5. */
		seed: number;
		/** Mean floor depth in metres (world y is negative depth). */
		depth?: number;
		size?: number;
	}

	let { seed, depth = 18, size = 160 }: Props = $props();

	/**
	 * Low-poly sand floor: a coarse grid with seeded height jitter, rendered with
	 * flat shading so each facet reads as a distinct plane.
	 */
	function buildFloor(seed: number, size: number) {
		const rand = mulberry32(seed);
		const segments = 48;
		const geo = new PlaneGeometry(size, size, segments, segments);
		geo.rotateX(-Math.PI / 2);
		const pos = geo.attributes.position;
		for (let i = 0; i < pos.count; i++) {
			const x = pos.getX(i);
			const z = pos.getZ(i);
			// Gentle dunes plus per-vertex jitter. Floor slopes up toward -z ("the reef wall").
			const dunes = Math.sin(x * 0.08) * 0.6 + Math.cos(z * 0.06) * 0.5;
			const slope = Math.max(0, -z - 20) * 0.12;
			pos.setY(i, dunes + slope + (rand() - 0.5) * 0.7);
		}
		geo.computeVertexNormals();
		return geo;
	}

	interface Rock {
		position: [number, number, number];
		scale: [number, number, number];
		rotation: [number, number, number];
		color: string;
	}

	const rockColors = ['#5d6b6a', '#6f6152', '#4f5f63', '#7a6a58'];

	function buildRocks(seed: number, count: number): Rock[] {
		const rand = mulberry32(seed ^ 0x9e3779b9);
		return Array.from({ length: count }, () => {
			const s = 0.8 + rand() * 3.2;
			return {
				position: [(rand() - 0.5) * size * 0.7, s * 0.3, (rand() - 0.5) * size * 0.7],
				scale: [s * (0.8 + rand() * 0.6), s * (0.5 + rand() * 0.5), s * (0.8 + rand() * 0.6)],
				rotation: [rand() * Math.PI, rand() * Math.PI, 0],
				color: rockColors[Math.floor(rand() * rockColors.length)]
			};
		});
	}

	const floor = $derived(buildFloor(seed, size));
	const rocks = $derived(buildRocks(seed, 40));
	// One shared detail-0 icosahedron: 20 faces is the whole low-poly look.
	const rockGeometry = new IcosahedronGeometry(1, 0);

	$effect(() => () => floor.dispose());
</script>

<T.Group position.y={-depth}>
	<T.Mesh geometry={floor} receiveShadow>
		<T.MeshStandardMaterial color="#c9b98f" flatShading roughness={1} />
	</T.Mesh>

	{#each rocks as rock, i (i)}
		<T.Mesh
			geometry={rockGeometry}
			position={rock.position}
			scale={rock.scale}
			rotation={rock.rotation}
		>
			<T.MeshStandardMaterial color={rock.color} flatShading roughness={0.95} />
		</T.Mesh>
	{/each}
</T.Group>
