<script lang="ts">
	import { T, useTask, useThrelte } from '@threlte/core';
	import {
		BufferAttribute,
		BufferGeometry,
		Color,
		DoubleSide,
		InstancedMesh,
		MeshStandardMaterial,
		Object3D
	} from 'three';
	import { mulberry32 } from '#lib/sim/prng.ts';
	import { reefLayout, type GrassClump } from '#lib/reef/layout.ts';
	import { underwater } from './water.ts';

	interface Props {
		seed: number;
	}

	let { seed }: Props = $props();

	/**
	 * Neptune grass (Posidonia oceanica), the seagrass of Greek and Mediterranean seabeds:
	 * clumps of long ribbon leaves, dark at the base, green along the blade, browning at the
	 * tips. One clump geometry, instanced per 24 m tile so meadows cull with the reef, and
	 * the leaves bend in the surge in the vertex shader.
	 */
	const TILE = 24;
	const DRAW_DISTANCE = 46;
	const BLADES = 11;
	const SEGMENTS = 6;

	function clumpGeometry(): BufferGeometry {
		const rand = mulberry32(0x9051d0);
		const pos: number[] = [];
		const col: number[] = [];
		const bend: number[] = [];
		const base = new Color('#2c3a1c');
		const mid = new Color('#5f7a32');
		const tip = new Color('#8a7a45');
		const c = new Color();
		for (let b = 0; b < BLADES; b++) {
			const yaw = rand() * Math.PI * 2;
			const lean = 0.15 + rand() * 0.35;
			// Neptune-grass leaves grow up to a metre and a half.
			const length = 0.9 + rand() * 0.8;
			const width = 0.035 + rand() * 0.015;
			const ox = Math.cos(yaw) * 0.04;
			const oz = Math.sin(yaw) * 0.04;
			// Leaf direction (outward lean) and its flat side (perpendicular, horizontal).
			const dx = Math.cos(yaw);
			const dz = Math.sin(yaw);
			const sx = -dz * width * 0.5;
			const sz = dx * width * 0.5;
			const ring = (t: number) => {
				// Curves outward more toward the tip, like a leaf weighed down by its length.
				const out = lean * t * t * length * 1.4;
				const y = t * length * (1 - lean * 0.35 * t);
				const taper = 1 - t * 0.35;
				return [ox + dx * out, y, oz + dz * out, taper];
			};
			for (let s = 0; s < SEGMENTS; s++) {
				const [x0, y0, z0, w0] = ring(s / SEGMENTS);
				const [x1, y1, z1, w1] = ring((s + 1) / SEGMENTS);
				const quad = [
					[x0 - sx * w0, y0, z0 - sz * w0, s / SEGMENTS],
					[x0 + sx * w0, y0, z0 + sz * w0, s / SEGMENTS],
					[x1 + sx * w1, y1, z1 + sz * w1, (s + 1) / SEGMENTS],
					[x1 - sx * w1, y1, z1 - sz * w1, (s + 1) / SEGMENTS]
				];
				for (const i of [0, 1, 2, 0, 2, 3]) {
					const [x, y, z, t] = quad[i];
					pos.push(x, y, z);
					c.copy(base).lerp(mid, Math.min(1, t * 2.2));
					if (t > 0.7) c.lerp(tip, (t - 0.7) / 0.3);
					col.push(c.r, c.g, c.b);
					bend.push(t);
				}
			}
		}
		const g = new BufferGeometry();
		g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
		g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
		g.setAttribute('aBend', new BufferAttribute(new Float32Array(bend), 1));
		g.computeVertexNormals();
		return g;
	}

	const material = underwater(
		new MeshStandardMaterial({ vertexColors: true, side: DoubleSide, roughness: 0.75 }),
		{
			grain: 0.05,
			caustics: 0.4,
			vertexHead: 'attribute float aBend;',
			// Each clump sways with a phase from its position, so the meadow moves in waves.
			vertexGlsl: /* glsl */ `
				#ifdef USE_INSTANCING
					vec2 root = instanceMatrix[3].xz;
				#else
					vec2 root = vec2(0.0);
				#endif
				float surge = uTime * 1.1 + root.x * 0.27 + root.y * 0.19;
				float k = aBend * aBend;
				transformed.x += sin(surge) * 0.22 * k;
				transformed.z += cos(surge * 0.8 + 0.5) * 0.16 * k;`
		}
	);

	let tiles = $state.raw<InstancedMesh[]>([]);

	$effect(() => {
		const geometry = clumpGeometry();
		const { grass } = reefLayout(seed);
		// Local build-time grouping, not reactive state.
		// eslint-disable-next-line svelte/prefer-svelte-reactivity
		const byTile = new Map<string, GrassClump[]>();
		for (const g of grass) {
			const key = `${Math.floor(g.x / TILE)},${Math.floor(g.z / TILE)}`;
			byTile.set(key, [...(byTile.get(key) ?? []), g]);
		}
		const dummy = new Object3D();
		tiles = [...byTile.values()].map((clumps) => {
			const mesh = new InstancedMesh(geometry, material, clumps.length);
			clumps.forEach((c, i) => {
				dummy.position.set(c.x, c.y, c.z);
				dummy.rotation.set(0, c.rotY, 0);
				dummy.scale.setScalar(c.scale);
				dummy.updateMatrix();
				mesh.setMatrixAt(i, dummy.matrix);
			});
			mesh.computeBoundingSphere();
			return mesh;
		});
		return () => geometry.dispose();
	});

	const { camera } = useThrelte();
	useTask(() => {
		const eye = camera.current.position;
		for (const t of tiles) {
			const s = t.boundingSphere!;
			t.visible = s.center.distanceTo(eye) - s.radius < DRAW_DISTANCE;
		}
	});
</script>

{#each tiles as tile (tile.uuid)}
	<T is={tile} />
{/each}
