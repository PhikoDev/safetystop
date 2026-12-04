/**
 * glTF loading for the reef and its animals (models: static/models, credits in
 * static/models/CREDITS.md). Files are meshopt-compressed and quantized.
 */
import { asset } from '$app/paths';
import {
	BufferAttribute,
	BufferGeometry,
	Color,
	Matrix4,
	Mesh,
	MeshStandardMaterial,
	type AnimationClip,
	type Object3D
} from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { ANIMAL_WATER, underwater, type UnderwaterOptions } from './water.ts';

export const ANIMALS = {
	turtle: 'models/animals/turtle.glb',
	octopus: 'models/animals/octopus.glb',
	eagleRay: 'models/animals/eagle-ray.glb',
	manta: 'models/animals/manta.glb',
	butterflyfish: 'models/animals/butterflyfish.glb',
	grouper: 'models/animals/grouper.glb',
	barracuda: 'models/animals/barracuda.glb',
	moray: 'models/animals/moray.glb',
	crab: 'models/animals/crab.glb',
	clam: 'models/animals/clam.glb',
	anemone: 'models/animals/anemone.glb',
	seastar: 'models/animals/seastar.glb',
	urchin: 'models/animals/urchin.glb',
	jellyfish: 'models/animals/jellyfish.glb',
	shark: 'models/animals/shark.glb',
	schoolDeep: 'models/animals/school-deep.glb',
	schoolLong: 'models/animals/school-long.glb'
} as const;

export type AnimalModel = keyof typeof ANIMALS;

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const cache = new Map<string, Promise<GLTF>>();

export function loadGltf(path: string): Promise<GLTF> {
	let gltf = cache.get(path);
	if (!gltf) {
		// `asset()` prefixes the app's base path (e.g. when the game is served from a subpath).
		gltf = loader.loadAsync(asset(path as Parameters<typeof asset>[0]));
		cache.set(path, gltf);
	}
	return gltf;
}

export interface ModelInstance {
	root: Object3D;
	clips: AnimationClip[];
}

/** A fresh, independently animatable copy (SkeletonUtils clones skinned meshes properly). */
export async function instantiate(path: string): Promise<ModelInstance> {
	const gltf = await loadGltf(path);
	const root = cloneSkinned(gltf.scene);
	root.traverse((o) => {
		if (o instanceof Mesh) {
			// Skinned bounds don't follow the animation; never cull an animal by mistake.
			o.frustumCulled = false;
			// Clones share the glTF's materials, so each is patched once.
			if (o.material instanceof MeshStandardMaterial && !patched.has(o.material)) {
				patched.add(o.material);
				o.material.userData.uwNormals = (o.geometry as BufferGeometry).getAttribute('normal')
					? 'smooth'
					: 'facet';
				inWater(o.material);
			}
		}
	});
	return { root, clips: gltf.animations };
}

const patched = new WeakSet<MeshStandardMaterial>();

/**
 * Gives an animal's material the underwater shading (caustics, depth absorption), with
 * extra options for animals that add their own (the octopus's camouflage). Cloning a
 * material drops the patch, so call this again on a clone.
 */
export function inWater(material: MeshStandardMaterial, extra: UnderwaterOptions = {}) {
	return underwater(material, {
		...ANIMAL_WATER,
		normals: (material.userData.uwNormals as UnderwaterOptions['normals']) ?? 'smooth',
		...extra
	});
}

/** Multiplies every material of an instance by a colour (vertex colours × tint). */
export function tint(root: Object3D, color: string | Color) {
	root.traverse((o) => {
		if (o instanceof Mesh && o.material instanceof MeshStandardMaterial) {
			const material = inWater(o.material.clone());
			material.color.set(color);
			o.material = material;
		}
	});
}

/**
 * One static model as a single plain geometry in model space: node transforms baked
 * in, quantized attributes turned back into floats, rig and normals dropped (the reef
 * material shades flat from screen-space derivatives). Ready to merge or instance.
 */
export async function staticGeometry(path: string): Promise<BufferGeometry> {
	const gltf = await loadGltf(path);
	gltf.scene.updateMatrixWorld(true);
	const parts: BufferGeometry[] = [];
	gltf.scene.traverse((o) => {
		if (!(o instanceof Mesh)) return;
		const src = o.geometry as BufferGeometry;
		const g = new BufferGeometry();
		g.setAttribute('position', toFloat(src.getAttribute('position') as BufferAttribute, 3));
		const color = src.getAttribute('color') as BufferAttribute | undefined;
		if (color) g.setAttribute('color', toFloat(color, 3));
		if (src.index) g.setIndex(Array.from(src.index.array));
		g.applyMatrix4(new Matrix4().copy(o.matrixWorld));
		parts.push(g.index ? g.toNonIndexed() : g);
	});
	return concat(parts);
}

function toFloat(attr: BufferAttribute, itemSize: number): BufferAttribute {
	const out = new Float32Array(attr.count * itemSize);
	for (let i = 0; i < attr.count; i++) {
		// getX/Y/Z de-normalize quantized integer attributes.
		out[i * itemSize] = attr.getX(i);
		if (itemSize > 1) out[i * itemSize + 1] = attr.getY(i);
		if (itemSize > 2) out[i * itemSize + 2] = attr.getZ(i);
	}
	return new BufferAttribute(out, itemSize);
}

/** Concatenates non-indexed geometries with position (+ optional colour, default white). */
export function concat(parts: BufferGeometry[]): BufferGeometry {
	const count = parts.reduce((n, g) => n + g.getAttribute('position').count, 0);
	const position = new Float32Array(count * 3);
	const color = new Float32Array(count * 3).fill(1);
	let offset = 0;
	for (const g of parts) {
		const p = g.getAttribute('position');
		position.set(p.array, offset * 3);
		const c = g.getAttribute('color');
		if (c) color.set(c.array, offset * 3);
		offset += p.count;
	}
	const out = new BufferGeometry();
	out.setAttribute('position', new BufferAttribute(position, 3));
	out.setAttribute('color', new BufferAttribute(color, 3));
	return out;
}
