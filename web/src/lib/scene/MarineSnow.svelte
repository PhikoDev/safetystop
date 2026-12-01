<script lang="ts">
	import { T, useTask } from '@threlte/core';
	import { BufferAttribute, BufferGeometry, PointsMaterial, type Vector3 } from 'three';
	import { mulberry32 } from '#lib/sim/prng.ts';

	interface Props {
		/** Particles wrap around this point (the camera), so the snow never runs out. */
		center: Vector3;
	}

	let { center }: Props = $props();

	const count = 1200;
	/** Half-extent of the box the particles wrap around in. */
	const extent = 25;

	/**
	 * Drifting particulate ("marine snow"): one Points draw call. Particles sink
	 * slowly and wrap in all axes, which sells depth and motion parallax for free.
	 */
	const geometry = new BufferGeometry();
	const positions = new Float32Array(count * 3);
	const rand = mulberry32(1337);
	for (let i = 0; i < count; i++) {
		positions[i * 3] = (rand() - 0.5) * extent * 2;
		positions[i * 3 + 1] = -rand() * 20;
		positions[i * 3 + 2] = (rand() - 0.5) * extent * 2;
	}
	geometry.setAttribute('position', new BufferAttribute(positions, 3));

	const material = new PointsMaterial({
		color: '#d8f3ff',
		size: 0.06,
		transparent: true,
		opacity: 0.55,
		depthWrite: false
	});

	const wrap = (v: number, c: number) => {
		const size = extent * 2;
		return c + ((((v - c + extent) % size) + size) % size) - extent;
	};

	useTask((delta) => {
		const attr = geometry.attributes.position as BufferAttribute;
		const arr = attr.array as Float32Array;
		for (let i = 0; i < arr.length; i += 3) {
			arr[i] = wrap(arr[i], center.x);
			arr[i + 1] -= delta * 0.08;
			if (arr[i + 1] < -20) arr[i + 1] = 0;
			arr[i + 2] = wrap(arr[i + 2], center.z);
		}
		attr.needsUpdate = true;
	});
</script>

<T.Points {geometry} {material} frustumCulled={false} />
