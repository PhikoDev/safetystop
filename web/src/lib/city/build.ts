/** Turns the city plan's ruins into geometry (pieces.ts), positioned in world space. */
import { Euler, Matrix4, Quaternion, Vector3, type BufferGeometry } from 'three';
import type { Ruin } from './plan.ts';
import {
	amphitheatre,
	amphora,
	arch,
	beam,
	block,
	column,
	drum,
	fountain,
	paving,
	pediment,
	shipRibs,
	steps,
	wall
} from './pieces.ts';

export function ruinGeometry(r: Ruin): BufferGeometry {
	const s = r.spec;
	const k = r.key;
	let g: BufferGeometry;
	switch (s.type) {
		case 'column':
			g = column(s.radius, s.height, k, s.breakAt).part;
			break;
		case 'drum':
			g = drum(s.radius, s.length, k);
			break;
		case 'block':
			g = block(s.w, s.h, s.d, k);
			break;
		case 'steps':
			g = steps(s.width, s.depth, s.count, s.rise, s.tread, k);
			break;
		case 'wall':
			g = wall(s.length, s.height, s.thickness, k, s.ruin);
			break;
		case 'arch':
			g = arch(s.span, s.pierHeight, s.depth, k);
			break;
		case 'beam':
			g = beam(s.length, k);
			break;
		case 'amphitheatre':
			g = amphitheatre(s.innerRadius, s.rows, k, s.ruin);
			break;
		case 'paving':
			g = paving(s.width, s.depth, k, s.missing);
			break;
		case 'fountain':
			g = fountain(s.radius, k);
			break;
		case 'amphora':
			g = amphora(s.height, k);
			break;
		case 'pediment':
			g = pediment(s.width, s.height, s.depth, k);
			break;
		case 'ribs':
			g = shipRibs(s.length, s.beam, k);
			break;
	}
	g.applyMatrix4(
		new Matrix4().compose(
			new Vector3(r.x, r.y, r.z),
			new Quaternion().setFromEuler(new Euler(r.rotX ?? 0, r.rotY, r.rotZ ?? 0, 'YXZ')),
			new Vector3(1, 1, 1)
		)
	);
	return g;
}
