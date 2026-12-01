<script lang="ts">
	import { T, useTask } from '@threlte/core';
	import {
		Color,
		DoubleSide,
		DynamicDrawUsage,
		InstancedMesh,
		MeshStandardMaterial,
		Object3D,
		Vector3
	} from 'three';
	import { fishGeometry } from '#lib/creatures/meshes.ts';
	import type { School } from '#lib/creatures/school.ts';

	interface Props {
		school: School;
	}

	let { school }: Props = $props();

	/**
	 * One instanced draw call per school. Each fish faces along its velocity and wags
	 * its whole body; a faster fish wags faster.
	 */
	// svelte-ignore state_referenced_locally
	const { fish, look } = school;
	const mesh = new InstancedMesh(
		fishGeometry(),
		new MeshStandardMaterial({ flatShading: true, side: DoubleSide, roughness: 0.6 }),
		fish.length
	);
	mesh.instanceMatrix.setUsage(DynamicDrawUsage);
	mesh.frustumCulled = false;

	// Slight per-fish colour variation so the school doesn't look cloned.
	const base = new Color(look.color);
	const tint = new Color();
	fish.forEach((f, i) =>
		mesh.setColorAt(i, tint.copy(base).offsetHSL(0, 0, (f.phase / 6.28 - 0.5) * 0.12))
	);

	const dummy = new Object3D();
	const ahead = new Vector3();
	let time = 0;

	useTask((delta) => {
		time += delta;
		for (let i = 0; i < fish.length; i++) {
			const f = fish[i];
			const speed = f.velocity.length();
			dummy.position.copy(f.position);
			if (speed > 0.01) dummy.lookAt(ahead.copy(f.position).add(f.velocity));
			dummy.rotateY(Math.sin(time * (6 + speed * 8) + f.phase) * 0.22);
			dummy.scale.setScalar(look.size);
			dummy.updateMatrix();
			mesh.setMatrixAt(i, dummy.matrix);
		}
		mesh.instanceMatrix.needsUpdate = true;
	});
</script>

<T is={mesh} />
