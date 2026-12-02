<script lang="ts">
	import { T, useTask } from '@threlte/core';
	import {
		BufferAttribute,
		BufferGeometry,
		CatmullRomCurve3,
		Color,
		DoubleSide,
		Group,
		Mesh,
		MeshStandardMaterial,
		TubeGeometry,
		Vector3
	} from 'three';
	import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
	import { reefLayout } from '#lib/reef/layout.ts';

	interface Props {
		seed: number;
	}

	let { seed }: Props = $props();

	/**
	 * The dive boat, waiting on the surface: a ~10 m day boat with a V-hull, cabin, swim
	 * platform, a ladder hanging into the water and the Alpha flag ("diver down"). Seen
	 * from below it's a dark hull against the bright surface; its anchor line runs down to
	 * the seabed, the way divers find their way back up.
	 */
	// svelte-ignore state_referenced_locally
	const { mooring } = reefLayout(seed);
	const LENGTH = 10;

	/** Hull: cross-sections lofted from stern (z = −L/2) to bow (z = +L/2). */
	function hullGeometry(): BufferGeometry {
		const stations = 24;
		const around = 14;
		const pos: number[] = [];
		const col: number[] = [];
		const antifoul = new Color('#7d3a33');
		const stripe = new Color('#1d4a73');
		const topsides = new Color('#e9eef0');
		const grid: Vector3[][] = [];
		for (let i = 0; i <= stations; i++) {
			const t = i / stations; // 0 stern → 1 bow
			const z = -LENGTH / 2 + t * LENGTH;
			// Full beam aft, narrowing to the stem; deeper amidships, rising at the bow.
			const beam = 1.55 * (t < 0.6 ? 1 : Math.cos(((t - 0.6) / 0.4) * Math.PI * 0.5) ** 0.8) + 0.02;
			const draft = 0.75 * (1 - (0.6 * Math.max(0, t - 0.7)) / 0.3) * (t < 0.08 ? 0.85 : 1);
			const sheer = 0.95 + 0.45 * t * t;
			const ring: Vector3[] = [];
			for (let j = 0; j <= around; j++) {
				// Around the section: port gunwale → keel → starboard gunwale.
				const s = j / around;
				const a = (s - 0.5) * Math.PI;
				const x = Math.sin(a) * beam;
				// Deep-V: depth falls off with |x|; flared topsides above the waterline.
				const vy = -draft * (1 - Math.abs(Math.sin(a)) ** 0.7);
				const y =
					Math.abs(a) > Math.PI * 0.42
						? sheer * ((Math.abs(a) - Math.PI * 0.42) / (Math.PI * 0.08))
						: vy;
				ring.push(new Vector3(x, y, z));
			}
			grid.push(ring);
		}
		const push = (v: Vector3) => {
			pos.push(v.x, v.y, v.z);
			const c = v.y < -0.08 ? antifoul : v.y < 0.12 ? stripe : topsides;
			col.push(c.r, c.g, c.b);
		};
		for (let i = 0; i < stations; i++) {
			for (let j = 0; j < around; j++) {
				const a = grid[i][j];
				const b = grid[i + 1][j];
				const c = grid[i + 1][j + 1];
				const d = grid[i][j + 1];
				[a, b, c, a, c, d].forEach(push);
			}
		}
		// Transom (flat stern) and deck: fans to their centres.
		const stern = grid[0];
		const sc = new Vector3(0, 0.2, -LENGTH / 2);
		for (let j = 0; j < around; j++) [sc, stern[j + 1], stern[j]].forEach(push);
		const g = new BufferGeometry();
		g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
		g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
		g.computeVertexNormals();
		return g;
	}

	const hullMaterial = new MeshStandardMaterial({
		vertexColors: true,
		roughness: 0.45,
		side: DoubleSide
	});
	// Seen from below, the hull is lit by light scattered up from the water and the sand,
	// not by the sun: add that water-coloured upwelling on downward-facing surfaces so the
	// underside reads as a painted hull instead of a black cut-out.
	hullMaterial.onBeforeCompile = (shader) => {
		shader.fragmentShader = shader.fragmentShader.replace(
			'#include <emissivemap_fragment>',
			`#include <emissivemap_fragment>
			float facingDown = clamp(dot(normal, (viewMatrix * vec4(0.0, -1.0, 0.0, 0.0)).xyz), 0.0, 1.0);
			totalEmissiveRadiance += (diffuseColor.rgb * 0.75 + vec3(0.015, 0.05, 0.065)) *
				vec3(0.55, 0.85, 0.95) * (0.2 + 0.6 * facingDown);`
		);
	};
	const white = new MeshStandardMaterial({ color: '#eef2f3', roughness: 0.5 });
	const glass = new MeshStandardMaterial({ color: '#1b2c36', roughness: 0.15, metalness: 0.2 });
	const steel = new MeshStandardMaterial({ color: '#9aa4aa', roughness: 0.3, metalness: 0.8 });
	const rope = new MeshStandardMaterial({ color: '#d8c98f', roughness: 0.9 });
	const flagBlue = new MeshStandardMaterial({ color: '#1f4fa3', side: DoubleSide });
	const flagWhite = new MeshStandardMaterial({ color: '#f4f4f0', side: DoubleSide });

	const hull = new Mesh(hullGeometry(), hullMaterial);
	const deck = new Mesh(new RoundedBoxGeometry(2.9, 0.12, LENGTH * 0.82, 1, 0.05), white);
	deck.position.set(0, 0.95, -0.3);
	const cabin = new Mesh(new RoundedBoxGeometry(2.1, 1.3, 3, 2, 0.15), white);
	cabin.position.set(0, 1.65, 0.6);
	const windows = new Mesh(new RoundedBoxGeometry(2.14, 0.45, 2.4, 1, 0.08), glass);
	windows.position.set(0, 1.95, 0.6);
	const platform = new Mesh(new RoundedBoxGeometry(2.6, 0.1, 0.8, 1, 0.04), white);
	platform.position.set(0, 0.15, -LENGTH / 2 - 0.35);

	// Stern ladder: two rails and rungs reaching a metre and a half into the water.
	const ladder = new Group();
	for (const side of [-0.25, 0.25]) {
		const rail = new Mesh(new RoundedBoxGeometry(0.05, 1.8, 0.05, 1, 0.02), steel);
		rail.position.set(side, -0.65, 0);
		ladder.add(rail);
	}
	for (let r = 0; r < 5; r++) {
		const rung = new Mesh(new RoundedBoxGeometry(0.5, 0.04, 0.06, 1, 0.015), steel);
		rung.position.set(0, -1.4 + r * 0.38, 0);
		ladder.add(rung);
	}
	ladder.position.set(0, 0.2, -LENGTH / 2 - 0.7);

	// Mast with the Alpha flag (white hoist, blue swallow-tail fly).
	const mast = new Mesh(new RoundedBoxGeometry(0.06, 2.2, 0.06, 1, 0.02), steel);
	mast.position.set(0, 3.3, 1.6);
	const flag = new Group();
	const hoist = new Mesh(new RoundedBoxGeometry(0.45, 0.6, 0.01, 1, 0.004), flagWhite);
	hoist.position.set(0.25, 0, 0);
	const fly = new Mesh(new RoundedBoxGeometry(0.45, 0.6, 0.01, 1, 0.004), flagBlue);
	fly.position.set(0.7, 0, 0);
	flag.add(hoist, fly);
	flag.position.set(0, 4.05, 1.6);

	const boat = new Group();
	boat.add(hull, deck, cabin, windows, platform, ladder, mast, flag);

	// Anchor line: from the bow down to the anchor, sagging a little in the water.
	const bowLocal = new Vector3(0, 0.9, LENGTH / 2);
	const bowWorld = bowLocal
		.clone()
		.applyAxisAngle(new Vector3(0, 1, 0), mooring.heading)
		.add(new Vector3(mooring.x, 0, mooring.z));
	const anchor = new Vector3(mooring.anchor.x, mooring.anchor.y, mooring.anchor.z);
	const mid = bowWorld
		.clone()
		.lerp(anchor, 0.5)
		.add(new Vector3(0, -1.2, 0));
	const line = new Mesh(
		new TubeGeometry(new CatmullRomCurve3([bowWorld, mid, anchor]), 48, 0.025, 6, false),
		rope
	);

	let group = $state<Group>();
	let t = 0;
	useTask((delta) => {
		if (!group) return;
		t += delta;
		// Gentle swell: a slow bob, pitch and roll.
		group.position.set(mooring.x, Math.sin(t * 0.7) * 0.08, mooring.z);
		group.rotation.set(
			Math.sin(t * 0.55) * 0.02,
			mooring.heading,
			Math.sin(t * 0.8 + 1) * 0.035,
			'YXZ'
		);
		flag.rotation.y = Math.sin(t * 2.1) * 0.15;
	});
</script>

<T.Group bind:ref={group}>
	<T is={boat} />
</T.Group>
<T is={line} />
