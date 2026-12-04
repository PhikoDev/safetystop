<script lang="ts">
	import { T, useTask } from '@threlte/core';
	import {
		BufferAttribute,
		Color,
		DoubleSide,
		DynamicDrawUsage,
		InstancedMesh,
		MeshStandardMaterial,
		Object3D,
		Vector3,
		type BufferGeometry
	} from 'three';
	import type { School } from '#lib/creatures/school.ts';
	import { ANIMALS, staticGeometry } from '../models.ts';
	import { ANIMAL_WATER, underwater } from '../water.ts';

	interface Props {
		school: School;
	}

	let { school }: Props = $props();

	/**
	 * One instanced draw call per school, using a ~400-triangle version of the reef-fish
	 * model. Each fish faces along its velocity and wags; a faster fish wags faster.
	 */
	// svelte-ignore state_referenced_locally
	const { fish, look } = school;
	let mesh = $state.raw<InstancedMesh>();

	void staticGeometry(look.model === 'deep' ? ANIMALS.schoolDeep : ANIMALS.schoolLong).then((g) => {
		const geometry = normalise(g);
		recolour(geometry, new Color(look.palette[0]), new Color(look.palette[1]));
		const m = new InstancedMesh(
			geometry,
			underwater(
				new MeshStandardMaterial({
					vertexColors: true,
					flatShading: true,
					side: DoubleSide,
					roughness: 0.55
				}),
				// The school's models have no normals (flat shading derives them).
				{ ...ANIMAL_WATER, normals: 'facet' }
			),
			fish.length
		);
		m.instanceMatrix.setUsage(DynamicDrawUsage);
		m.frustumCulled = false;
		// Slight per-fish brightness variation so the school doesn't look cloned.
		const shade = new Color();
		fish.forEach((f, i) => m.setColorAt(i, shade.setScalar(0.88 + (f.phase / 6.28) * 0.12)));
		mesh = m;
	});

	/** Unit length along +Z, centred on the body, so `look.size` is the fish length. */
	function normalise(g: BufferGeometry) {
		g.computeBoundingBox();
		const box = g.boundingBox!;
		const centre = box.getCenter(new Vector3());
		g.translate(-centre.x, -centre.y, -centre.z);
		g.scale(1 / (box.max.z - box.min.z), 1 / (box.max.z - box.min.z), 1 / (box.max.z - box.min.z));
		return g;
	}

	/** Keeps the model's pattern (its light/dark structure) but in this species' colours. */
	function recolour(g: BufferGeometry, dark: Color, light: Color) {
		const c = g.getAttribute('color') as BufferAttribute;
		const out = new Color();
		for (let i = 0; i < c.count; i++) {
			const l = 0.2126 * c.getX(i) + 0.7152 * c.getY(i) + 0.0722 * c.getZ(i);
			const t = Math.min(1, Math.max(0, (l - 0.03) / 0.5));
			out.copy(dark).lerp(light, t * t * (3 - 2 * t));
			c.setXYZ(i, out.r, out.g, out.b);
		}
	}

	const dummy = new Object3D();
	const ahead = new Vector3();
	let time = 0;

	useTask((delta) => {
		if (!mesh) return;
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

{#if mesh}
	<T is={mesh} />
{/if}
