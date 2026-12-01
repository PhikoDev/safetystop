<script lang="ts">
	import { T, useTask } from '@threlte/core';
	import { Color, Mesh, MeshStandardMaterial } from 'three';
	import type { Octopus } from '#lib/creatures/octopus.ts';
	import { ANIMALS } from '../models.ts';
	import { Rig } from '../rig.ts';

	interface Props {
		octopus: Octopus;
	}

	let { octopus }: Props = $props();

	// svelte-ignore state_referenced_locally
	const { position, facing, rockColor } = octopus;

	/**
	 * Camouflage: the shader blends the model's own colours toward the rock it hides
	 * against, so a hiding octopus really does vanish into the reef.
	 */
	const camo = { value: 0 };
	const rock = { value: new Color(rockColor) };

	let rig = $state.raw<Rig>();
	void Rig.load(ANIMALS.octopus, { scale: 0.3 }).then((r) => {
		r.root.traverse((o) => {
			if (!(o instanceof Mesh) || !(o.material instanceof MeshStandardMaterial)) return;
			const material = o.material.clone();
			o.material = material;
			material.onBeforeCompile = (shader) => {
				shader.uniforms.uCamo = camo;
				shader.uniforms.uRock = rock;
				shader.fragmentShader = shader.fragmentShader
					.replace(
						'#include <common>',
						'#include <common>\nuniform float uCamo;\nuniform vec3 uRock;'
					)
					.replace(
						'#include <color_fragment>',
						'#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, uRock, uCamo);'
					);
			};
		});
		rig = r;
	});

	useTask((delta) => {
		if (!rig) return;
		const h = octopus.hideAmount;
		camo.value = h * 0.92;
		// Flattens against the rock and pulls its arms in.
		rig.model.scale.set(0.3 * (1 - h * 0.2), 0.3 * (1 - h * 0.6), 0.3 * (1 - h * 0.2));
		rig.play('Idle', 1 - h * 0.8);
		rig.update(delta);
	});
</script>

<T.Group
	position={[position.x, position.y, position.z]}
	rotation.y={Math.atan2(facing.x, facing.z)}
>
	{#if rig}
		<T is={rig.root} />
	{/if}
</T.Group>
