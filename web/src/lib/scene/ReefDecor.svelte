<script lang="ts">
	import { T, useTask, useThrelte } from '@threlte/core';
	import {
		BufferAttribute,
		Color,
		BufferGeometry,
		Matrix4,
		Mesh,
		MeshStandardMaterial,
		Vector3
	} from 'three';
	import { PROPS, reefLayout, type PropKind, type PropPlacement } from '#lib/reef/layout.ts';
	import { staticGeometry } from './models.ts';

	interface Props {
		seed: number;
		onready?: () => void;
	}

	let { seed, onready }: Props = $props();

	/**
	 * Every static reef piece shares one vertex-coloured material, so each 40 m tile of
	 * the reef is merged into a single mesh: ~16 draw calls for thousands of corals, and
	 * whole tiles drop out when they're behind the camera or lost in the fog.
	 */
	const TILE = 40;
	/** Fog makes anything past ~40 m pure water colour; tiles beyond this aren't drawn. */
	const DRAW_DISTANCE = 62;

	const time = { value: 0 };
	const material = new MeshStandardMaterial({
		vertexColors: true,
		flatShading: true,
		roughness: 0.85
	});
	material.onBeforeCompile = (shader) => {
		shader.uniforms.uTime = time;
		shader.vertexShader = shader.vertexShader
			.replace(
				'#include <common>',
				'#include <common>\nattribute float aSway;\nuniform float uTime;'
			)
			.replace(
				'#include <begin_vertex>',
				`#include <begin_vertex>
				// Surge: plants rock back and forth, in phase with their neighbours.
				float surge = uTime * 1.3 + position.x * 0.31 + position.z * 0.23;
				transformed.x += sin(surge) * 0.3 * aSway;
				transformed.z += cos(surge * 0.8) * 0.2 * aSway;`
			);
	};

	let tiles = $state.raw<Mesh[]>([]);

	async function build(seed: number) {
		const layout = reefLayout(seed);
		const kinds = [...new Set(layout.props.map((p) => p.kind))];
		const geometries = new Map<PropKind, BufferGeometry>(
			await Promise.all(
				kinds.map(async (k) => [k, await staticGeometry(`models/reef/${k}.glb`)] as const)
			)
		);

		// Local build-time scratch, not reactive state.
		// eslint-disable-next-line svelte/prefer-svelte-reactivity
		const byTile = new Map<string, PropPlacement[]>();
		for (const p of layout.props) {
			const key = `${Math.floor(p.x / TILE)},${Math.floor(p.z / TILE)}`;
			byTile.set(key, [...(byTile.get(key) ?? []), p]);
		}
		tiles = [...byTile.values()].map((placements) => {
			const mesh = new Mesh(mergeTile(placements, geometries), material);
			mesh.matrixAutoUpdate = false;
			return mesh;
		});
		onready?.();
	}

	/** Bakes each placement's transform into one geometry; colour as RGB8, sway as U8. */
	function mergeTile(placements: PropPlacement[], geometries: Map<PropKind, BufferGeometry>) {
		const count = placements.reduce(
			(n, p) => n + geometries.get(p.kind)!.getAttribute('position').count,
			0
		);
		const position = new Float32Array(count * 3);
		const color = new Uint8Array(count * 3);
		const sway = new Uint8Array(count);
		const m = new Matrix4();
		const v = new Vector3();
		const tint = new Color();
		let o = 0;
		for (const p of placements) {
			const g = geometries.get(p.kind)!;
			const pos = g.getAttribute('position');
			const col = g.getAttribute('color');
			g.computeBoundingBox();
			const height = Math.max(g.boundingBox!.max.y, 0.01);
			const swayK = PROPS[p.kind].sway;
			const [sx, sy, sz] = p.stretch ?? [1, 1, 1];
			m.makeRotationY(p.rotY)
				.scale(v.set(p.scale * sx, p.scale * sy, p.scale * sz))
				.setPosition(p.x, p.y, p.z);
			tint.set(p.tint ?? '#ffffff');
			for (let i = 0; i < pos.count; i++, o++) {
				const localY = pos.getY(i);
				v.fromBufferAttribute(pos, i).applyMatrix4(m);
				position[o * 3] = v.x;
				position[o * 3 + 1] = v.y;
				position[o * 3 + 2] = v.z;
				color[o * 3] = col.getX(i) * tint.r * 255;
				color[o * 3 + 1] = col.getY(i) * tint.g * 255;
				color[o * 3 + 2] = col.getZ(i) * tint.b * 255;
				// Rooted at the base, freest at the tips; taller plants travel further.
				const tip = Math.min(1, Math.max(0, localY / height)) ** 1.5;
				sway[o] = Math.min(255, tip * swayK * (p.scale / 2) * 255);
			}
		}
		const geo = new BufferGeometry();
		geo.setAttribute('position', new BufferAttribute(position, 3));
		geo.setAttribute('color', new BufferAttribute(color, 3, true));
		geo.setAttribute('aSway', new BufferAttribute(sway, 1, true));
		geo.computeBoundingSphere();
		return geo;
	}

	$effect(() => {
		void build(seed);
		return () => tiles.forEach((t) => t.geometry.dispose());
	});

	const { camera } = useThrelte();
	useTask((delta) => {
		time.value += delta;
		const eye = camera.current.position;
		for (const t of tiles) {
			const s = t.geometry.boundingSphere!;
			t.visible = s.center.distanceTo(eye) - s.radius < DRAW_DISTANCE;
		}
	});
</script>

{#each tiles as tile (tile.uuid)}
	<T is={tile} />
{/each}
