/**
 * Hand-built low-poly geometry for the creatures. Each is a handful of triangles,
 * flat-shaded, so the whole reef costs a few dozen draw calls.
 */
import { BufferGeometry, Float32BufferAttribute } from 'three';

function fromTriangles(points: number[][], triangles: number[][]): BufferGeometry {
	const positions: number[] = [];
	for (const [a, b, c] of triangles) positions.push(...points[a], ...points[b], ...points[c]);
	const geo = new BufferGeometry();
	geo.setAttribute('position', new Float32BufferAttribute(positions, 3));
	geo.computeVertexNormals();
	return geo;
}

/** Fish, 1 m long, nose toward +Z (what Object3D.lookAt aims), centred on the body. */
export function fishGeometry(): BufferGeometry {
	const p = [
		[0, 0, 0.5], // 0 nose
		[0, 0.2, 0.05], // 1 back (dorsal)
		[0, -0.18, 0.05], // 2 belly
		[-0.09, 0, 0.08], // 3 left flank
		[0.09, 0, 0.08], // 4 right flank
		[0, 0, -0.28], // 5 tail root
		[0, 0.17, -0.5], // 6 upper tail lobe
		[0, -0.17, -0.5] // 7 lower tail lobe
	];
	return fromTriangles(p, [
		[0, 4, 1],
		[0, 2, 4],
		[0, 3, 2],
		[0, 1, 3],
		[5, 1, 4],
		[5, 4, 2],
		[5, 2, 3],
		[5, 3, 1],
		// Tail fin, both windings so it reads from either side.
		[5, 6, 7],
		[5, 7, 6]
	]);
}

/**
 * One ray wing (right side, +X), root along the Z axis so it can flap by rotating
 * around Z. Mirror with scale.x = -1 for the left wing.
 */
export function rayWingGeometry(): BufferGeometry {
	const p = [
		[0, 0.06, 0.9], // 0 root front
		[0, 0.06, -0.8], // 1 root back
		[2.2, 0, -0.35], // 2 wing tip
		[0.7, 0.16, 0.0], // 3 upper camber
		[0.7, -0.08, 0.0], // 4 lower camber
		[0, -0.12, 0.05] // 5 root underside
	];
	return fromTriangles(p, [
		[0, 3, 2],
		[3, 1, 2],
		[0, 1, 3],
		[0, 2, 4],
		[4, 2, 1],
		[0, 4, 5],
		[5, 4, 1]
	]);
}
