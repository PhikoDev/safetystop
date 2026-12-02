import { Vector3 } from 'three';
import { mulberry32 } from '#lib/sim/prng.ts';
import { spawnTable } from '#lib/sim/spawns.ts';
import { floorY, generateRocks } from '#lib/sim/terrain.ts';
import { reefLayout, rockCamouflage } from '#lib/reef/layout.ts';
import { School } from './school';
import { Turtle } from './turtle';
import { Octopus } from './octopus';
import { Ray } from './ray';
import { Resident, type ResidentKind } from './resident';
import type { Creature, WorldContext } from './types';

/** Client-only placement stream; *where* creatures live is not part of the server contract. */
const PLACEMENT_XOR = 0x0c0ffee5;

/** Builds every creature in the seed's spawn table and places it on the reef. */
export function createCreatures(seed: number): Creature[] {
	const rand = mulberry32((seed ^ PLACEMENT_XOR) >>> 0);
	const rocks = generateRocks(seed);
	const spot = (range: number, above: [number, number]) => {
		const x = (rand() - 0.5) * range;
		const z = (rand() - 0.5) * range;
		const y = floorY(seed, x, z) + above[0] + rand() * (above[1] - above[0]);
		return new Vector3(x, Math.min(y, -2), z);
	};

	return spawnTable(seed).map((entry): Creature => {
		const { id, speciesId } = entry;
		if (id.startsWith('school-')) return new School(id, speciesId, seed, spot(70, [2, 5]), rand);
		if (id.startsWith('turtle-')) {
			return new Turtle(id, speciesId, seed, spot(40, [3, 6]), rand() * 10);
		}
		if (id.startsWith('octopus-')) {
			// Beside a medium rock, on the side facing open sand.
			const candidates = rocks.filter((r) => r.radius > 1.2 && r.radius < 3);
			const rock = candidates[Math.floor(rand() * candidates.length)] ?? rocks[0];
			const angle = rand() * Math.PI * 2;
			const facing = new Vector3(Math.cos(angle), 0, Math.sin(angle));
			const x = rock.position[0] + facing.x * (rock.radius + 0.35);
			const z = rock.position[2] + facing.z * (rock.radius + 0.35);
			const position = new Vector3(x, floorY(seed, x, z) + 0.1, z);
			return new Octopus(id, speciesId, position, facing, rockCamouflage(rock.colorIndex));
		}
		if (id.startsWith('manta-')) return new Ray(id, speciesId, 'manta', entry.windows ?? [], rand);
		if (id.startsWith('shark-')) return new Ray(id, speciesId, 'shark', entry.windows ?? [], rand);
		if (id.startsWith('eagle-ray-')) return new Ray(id, speciesId, 'eagleRay', [], rand);
		// Everything else is a reef regular: `{kind}-{i}` lives at the layout's i-th home.
		const [kind, index] = splitId(id);
		const homes = reefLayout(seed).residents[kind];
		return new Resident(id, speciesId, kind, homes[index % homes.length], rand() * 100);
	});
}

export function updateCreatures(creatures: readonly Creature[], dt: number, ctx: WorldContext) {
	for (const c of creatures) c.update(dt, ctx);
}

function splitId(id: string): [ResidentKind, number] {
	const dash = id.lastIndexOf('-');
	return [id.slice(0, dash) as ResidentKind, Number(id.slice(dash + 1))];
}
