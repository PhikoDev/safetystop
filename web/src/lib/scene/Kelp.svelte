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
	import { KELP_HEIGHT, reefLayout, type KelpPlant } from '#lib/reef/layout.ts';
	import { underwater } from './water.ts';

	interface Props {
		seed: number;
	}

	let { seed }: Props = $props();

	/**
	 * Giant kelp: from one holdfast on the sand, a few thin stipes climb toward the light,
	 * each lined with golden-brown blades that crowd into a canopy near the top. One plant
	 * geometry, instanced per tile like the seagrass. In the vertex shader the whole stand
	 * leans and sways in the swell (more toward the top, all in the same direction) and the
	 * blades flutter.
	 */
	const TILE = 24;
	const DRAW_DISTANCE = 50;
	const STIPES = 3;
	const STIPE_SEGMENTS = 22;

	function plantGeometry(): BufferGeometry {
		const rand = mulberry32(0x6e1b);
		const pos: number[] = [];
		const col: number[] = [];
		const bend: number[] = [];
		const flutter: number[] = [];
		const H = KELP_HEIGHT;
		const stipeBase = new Color('#5b4a1c');
		const stipeTop = new Color('#8a722c');
		const bladeBase = new Color('#86691f');
		const bladeMid = new Color('#b08f32');
		const bladeTip = new Color('#c9ad58');
		const c = new Color();

		/** One quad as two triangles; each corner: position, colour, bend (0–1 up the plant), flutter. */
		const quad = (corners: [number, number, number, Color, number][]) => {
			for (const i of [0, 1, 2, 0, 2, 3]) {
				const [x, y, z, colour, f] = corners[i];
				pos.push(x, y, z);
				col.push(colour.r, colour.g, colour.b);
				bend.push(Math.max(0, y / H));
				flutter.push(f);
			}
		};

		for (let s = 0; s < STIPES; s++) {
			const yaw = (s / STIPES) * Math.PI * 2 + rand() * 0.8;
			const dx = Math.cos(yaw);
			const dz = Math.sin(yaw);
			const height = H * (0.82 + rand() * 0.18);
			const curl = rand() * Math.PI * 2;
			const wander = rand() * Math.PI * 2;
			// The stipe's path: spreading from the holdfast, then meandering upward (a stipe
			// is a rope held up by its floats, not a stem), leaning out more near the top.
			const path = (t: number): [number, number, number] => {
				const out = 0.15 + t * 1.1 + Math.sin(t * 5 + curl) * 0.4 * t;
				const across = Math.sin(t * 3.3 + wander) * 0.45 * t;
				return [dx * out - dz * across, t * height, dz * out + dx * across];
			};

			// Stipe: two crossed ribbons so it reads from any side.
			for (const [wx, wz] of [
				[-dz, dx],
				[dx, dz]
			]) {
				for (let k = 0; k < STIPE_SEGMENTS; k++) {
					const t0 = k / STIPE_SEGMENTS;
					const t1 = (k + 1) / STIPE_SEGMENTS;
					const [x0, y0, z0] = path(t0);
					const [x1, y1, z1] = path(t1);
					const w = 0.022;
					const c0 = stipeBase.clone().lerp(stipeTop, t0);
					const c1 = stipeBase.clone().lerp(stipeTop, t1);
					quad([
						[x0 - wx * w, y0, z0 - wz * w, c0, 0],
						[x0 + wx * w, y0, z0 + wz * w, c0, 0],
						[x1 + wx * w, y1, z1 + wz * w, c1, 0],
						[x1 - wx * w, y1, z1 - wz * w, c1, 0]
					]);
				}
			}

			// Blades: alternating sides, sparse low down, crowding into a canopy at the top.
			let t = 0.1 + rand() * 0.05;
			let side = rand() < 0.5 ? 1 : -1;
			while (t < 1) {
				const [bx, by, bz] = path(t);
				const a = yaw + side * (Math.PI / 2) + (rand() - 0.5) * 0.9;
				const ux = Math.cos(a);
				const uz = Math.sin(a);
				const length = (0.55 + rand() * 0.45) * (t > 0.8 ? 1.2 : 1);
				const width = 0.15 + rand() * 0.1;
				const rise = 0.15 + rand() * 0.45; // out from the stipe, a little upward
				const shade = 0.8 + t * 0.25;
				const SEG = 4;
				const point = (u: number): [number, number, number] => {
					const droop = u * u * 0.55 * length; // then the tip hangs
					return [bx + ux * u * length, by + rise * u * length - droop, bz + uz * u * length];
				};
				for (let k = 0; k < SEG; k++) {
					const u0 = k / SEG;
					const u1 = (k + 1) / SEG;
					const [x0, y0, z0] = point(u0);
					const [x1, y1, z1] = point(u1);
					// Lanceolate: narrow at the stipe, widest in the middle, a point at the tip.
					const w0 = width * Math.pow(Math.sin(Math.PI * Math.max(u0, 0.08)), 0.7) * 0.5;
					const w1 = width * Math.pow(Math.sin(Math.PI * Math.min(u1, 0.97)), 0.7) * 0.5;
					const tone = (u: number) => {
						c.copy(bladeBase).lerp(bladeMid, Math.min(1, u * 2));
						if (u > 0.6) c.lerp(bladeTip, (u - 0.6) / 0.4);
						return c.clone().multiplyScalar(shade);
					};
					const c0 = tone(u0);
					const c1 = tone(u1);
					// The blade's flat side faces up: its width runs horizontally, across its length.
					quad([
						[x0 - uz * w0, y0, z0 + ux * w0, c0, u0],
						[x0 + uz * w0, y0, z0 - ux * w0, c0, u0],
						[x1 + uz * w1, y1, z1 - ux * w1, c1, u1],
						[x1 - uz * w1, y1, z1 + ux * w1, c1, u1]
					]);
				}
				side = -side;
				t += (t > 0.75 ? 0.022 : 0.045) + rand() * 0.02;
			}
		}

		const g = new BufferGeometry();
		g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
		g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
		g.setAttribute('aBend', new BufferAttribute(new Float32Array(bend), 1));
		g.setAttribute('aFlutter', new BufferAttribute(new Float32Array(flutter), 1));
		g.computeVertexNormals();
		return g;
	}

	const material = underwater(
		new MeshStandardMaterial({ vertexColors: true, side: DoubleSide, roughness: 0.6 }),
		{
			grain: 0.04,
			caustics: 0.35,
			vertexHead: 'attribute float aBend;\nattribute float aFlutter;',
			// Kelp blades are thin enough to glow amber with the light coming through them:
			// most when you look up at them against the surface, more higher up, and dimmed
			// by the same depth absorption as everything else.
			colorGlsl: /* glsl */ `{
				vec3 kelpView = normalize(vUwPos - cameraPosition);
				float backlit = 0.2 + 1.3 * smoothstep(-0.1, 0.85, kelpView.y);
				totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.85, 0.55) * backlit * 0.4
					* exp(-vec3(0.05, 0.018, 0.01) * max(0.0, -vUwPos.y))
					* smoothstep(-19.0, -4.0, vUwPos.y);
			}`,
			// The swell pushes every stand the same way (a world-space offset, turned into the
			// instance's frame); higher up it sways further. Blades flutter on top of that.
			vertexGlsl: /* glsl */ `
				#ifdef USE_INSTANCING
					vec2 root = instanceMatrix[3].xz;
					mat3 kelpM = mat3(instanceMatrix);
				#else
					vec2 root = vec2(0.0);
					mat3 kelpM = mat3(1.0);
				#endif
				float phase = root.x * 0.09 + root.y * 0.06;
				float k = pow(aBend, 1.6);
				vec3 swell = vec3(
					0.35 + sin(uTime * 0.42 + phase) * 0.75,
					0.0,
					0.15 + cos(uTime * 0.31 + phase * 1.3) * 0.45
				) * k * 1.6;
				transformed += transpose(kelpM) * swell / dot(kelpM[0], kelpM[0]);
				transformed.y += sin(uTime * 1.9 + aBend * 40.0 + phase * 5.0) * 0.07 * aFlutter;`
		}
	);

	let tiles = $state.raw<InstancedMesh[]>([]);

	$effect(() => {
		const geometry = plantGeometry();
		const { kelp } = reefLayout(seed);
		// Local build-time grouping, not reactive state.
		// eslint-disable-next-line svelte/prefer-svelte-reactivity
		const byTile = new Map<string, KelpPlant[]>();
		for (const k of kelp) {
			const key = `${Math.floor(k.x / TILE)},${Math.floor(k.z / TILE)}`;
			byTile.set(key, [...(byTile.get(key) ?? []), k]);
		}
		const dummy = new Object3D();
		tiles = [...byTile.values()].map((plants) => {
			const mesh = new InstancedMesh(geometry, material, plants.length);
			plants.forEach((p, i) => {
				dummy.position.set(p.x, p.y, p.z);
				dummy.rotation.set(0, p.rotY, 0);
				dummy.scale.setScalar(p.scale);
				dummy.updateMatrix();
				mesh.setMatrixAt(i, dummy.matrix);
			});
			mesh.computeBoundingSphere();
			// The sway moves the tops up to ~2 m; keep them from being culled at the frame edge.
			mesh.boundingSphere!.radius += 2;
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
