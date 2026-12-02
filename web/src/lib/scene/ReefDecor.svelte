<script lang="ts">
	import { T, useTask, useThrelte } from '@threlte/core';
	import {
		BufferAttribute,
		BufferGeometry,
		Color,
		Euler,
		Matrix4,
		Mesh,
		MeshStandardMaterial,
		Vector3
	} from 'three';
	import { PROPS, reefLayout, type PropKind, type PropPlacement } from '#lib/reef/layout.ts';
	import { rockGeometry, type RockShape } from '#lib/reef/rocks.ts';
	import { staticGeometry } from './models.ts';
	import { underwater } from './water.ts';
	import { stoneMaterial } from './stone.ts';
	import { ruinGeometry } from '#lib/city/build.ts';
	import type { Ruin } from '#lib/city/plan.ts';

	interface Props {
		seed: number;
		onready?: () => void;
	}

	let { seed, onready }: Props = $props();

	/**
	 * Rocks and corals share one vertex-coloured material, so each 24 m tile of the reef
	 * is merged into a single mesh: a few dozen draw calls for thousands of pieces, and whole
	 * tiles drop out when they're behind the camera or lost in the fog.
	 */
	const TILE = 24;
	/** Fog leaves under 2 % of a surface's colour past ~45 m; tiles beyond this aren't drawn. */
	const DRAW_DISTANCE = 48;

	const material = underwater(
		new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9 }),
		{
			grain: 0.14,
			caustics: 0.6,
			vertexHead: 'attribute float aSway;',
			// Surge: plants rock back and forth, in phase with their neighbours.
			vertexGlsl: /* glsl */ `
				float surge = uTime * 1.3 + position.x * 0.31 + position.z * 0.23;
				transformed.x += sin(surge) * 0.3 * aSway;
				transformed.z += cos(surge * 0.8) * 0.2 * aSway;`
		}
	);

	const stone = stoneMaterial();

	let tiles = $state.raw<Mesh[]>([]);

	/** Ruins of one tile in one geometry: positions, smooth normals, RGB8 colour. */
	function mergeStone(parts: BufferGeometry[]) {
		const count = parts.reduce((n, g) => n + g.getAttribute('position').count, 0);
		const position = new Float32Array(count * 3);
		const normal = new Float32Array(count * 3);
		const color = new Uint8Array(count * 3);
		let o = 0;
		for (const g of parts) {
			const pos = g.getAttribute('position');
			const nrm = g.getAttribute('normal');
			const col = g.getAttribute('color');
			for (let i = 0; i < pos.count; i++, o++) {
				position[o * 3] = pos.getX(i);
				position[o * 3 + 1] = pos.getY(i);
				position[o * 3 + 2] = pos.getZ(i);
				normal[o * 3] = nrm.getX(i);
				normal[o * 3 + 1] = nrm.getY(i);
				normal[o * 3 + 2] = nrm.getZ(i);
				color[o * 3] = Math.min(255, col.getX(i) * 255);
				color[o * 3 + 1] = Math.min(255, col.getY(i) * 255);
				color[o * 3 + 2] = Math.min(255, col.getZ(i) * 255);
			}
			g.dispose();
		}
		const geo = new BufferGeometry();
		geo.setAttribute('position', new BufferAttribute(position, 3));
		geo.setAttribute('normal', new BufferAttribute(normal, 3));
		geo.setAttribute('color', new BufferAttribute(color, 3, true));
		geo.computeBoundingSphere();
		return geo;
	}

	const tileKey = (x: number, z: number) => `${Math.floor(x / TILE)},${Math.floor(z / TILE)}`;

	async function build(seed: number) {
		const layout = reefLayout(seed);
		const kinds = [...new Set(layout.props.map((p) => p.kind))];
		const geometries = new Map<PropKind, BufferGeometry>(
			await Promise.all(
				kinds.map(async (k) => [k, await staticGeometry(`models/reef/${k}.glb`)] as const)
			)
		);

		// Local build-time grouping, not reactive state.
		// eslint-disable-next-line svelte/prefer-svelte-reactivity
		const byTile = new Map<string, { props: PropPlacement[]; rocks: RockShape[]; ruins: Ruin[] }>();
		const bucket = (x: number, z: number) => {
			const key = tileKey(x, z);
			let b = byTile.get(key);
			if (!b) byTile.set(key, (b = { props: [], rocks: [], ruins: [] }));
			return b;
		};
		for (const p of layout.props) bucket(p.x, p.z).props.push(p);
		for (const r of layout.rocks) bucket(r.x, r.z).rocks.push(r);
		for (const r of layout.city.ruins) bucket(r.x, r.z).ruins.push(r);

		tiles = [...byTile.values()].flatMap(({ props, rocks, ruins }) => {
			const reef = new Mesh(mergeTile(props, [], geometries), material);
			reef.matrixAutoUpdate = false;
			const solid = [...ruins.map(ruinGeometry), ...rocks.map(rockGeometry)];
			if (!solid.length) return [reef];
			// Ruins and natural rock share the weathered-stone material.
			const city = new Mesh(mergeStone(solid), stone);
			city.matrixAutoUpdate = false;
			return [reef, city];
		});
		onready?.();
	}

	/**
	 * Bakes every placement into one geometry: transform, colour variation and a contact
	 * shadow near the base. Colour is stored as RGB8 and sway as U8 to keep it compact.
	 */
	function mergeTile(
		placements: PropPlacement[],
		rocks: BufferGeometry[],
		geometries: Map<PropKind, BufferGeometry>
	) {
		const vertices = (g: BufferGeometry) => g.getAttribute('position').count;
		const count =
			placements.reduce((n, p) => n + vertices(geometries.get(p.kind)!), 0) +
			rocks.reduce((n, g) => n + vertices(g), 0);
		const position = new Float32Array(count * 3);
		const color = new Uint8Array(count * 3);
		const sway = new Uint8Array(count);
		const m = new Matrix4();
		const v = new Vector3();
		const c = new Color();
		const hsl = { h: 0, s: 0, l: 0 };
		const euler = new Euler();
		let o = 0;

		for (const g of rocks) {
			const pos = g.getAttribute('position');
			const col = g.getAttribute('color');
			for (let i = 0; i < pos.count; i++, o++) {
				position[o * 3] = pos.getX(i);
				position[o * 3 + 1] = pos.getY(i);
				position[o * 3 + 2] = pos.getZ(i);
				color[o * 3] = col.getX(i) * 255;
				color[o * 3 + 1] = col.getY(i) * 255;
				color[o * 3 + 2] = col.getZ(i) * 255;
			}
			g.dispose();
		}

		for (const p of placements) {
			const g = geometries.get(p.kind)!;
			const pos = g.getAttribute('position');
			const col = g.getAttribute('color');
			g.computeBoundingBox();
			const height = Math.max(g.boundingBox!.max.y, 0.01);
			const swayK = PROPS[p.kind].sway;
			const [hue, satMul, dl] = p.hsl;
			m.makeRotationFromEuler(euler.set(0, p.rotY, p.tilt ?? 0, 'YXZ'))
				.scale(v.setScalar(p.scale))
				.setPosition(p.x, p.y, p.z);
			for (let i = 0; i < pos.count; i++, o++) {
				const localY = pos.getY(i);
				v.fromBufferAttribute(pos, i).applyMatrix4(m);
				position[o * 3] = v.x;
				position[o * 3 + 1] = v.y;
				position[o * 3 + 2] = v.z;
				c.setRGB(col.getX(i), col.getY(i), col.getZ(i)).getHSL(hsl);
				// Palette pieces take the palette hue, keeping a little of the model's own variation.
				const h = hue < 0 ? hsl.h : (hue + (hsl.h - 0.5) * 0.08 + 1) % 1;
				c.setHSL(h, Math.min(1, hsl.s * satMul), Math.min(1, Math.max(0, hsl.l + dl)));
				// Contact shadow: the lowest ~40 cm darken toward the base.
				const shade = 0.6 + 0.4 * Math.min(1, (localY * p.scale) / 0.4);
				color[o * 3] = Math.min(255, c.r * shade * 255);
				color[o * 3 + 1] = Math.min(255, c.g * shade * 255);
				color[o * 3 + 2] = Math.min(255, c.b * shade * 255);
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
	useTask(() => {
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
