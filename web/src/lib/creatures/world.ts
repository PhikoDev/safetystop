import { Vector3 } from 'three';
import { mulberry32 } from '#lib/sim/prng.ts';
import { spawnTable } from '#lib/sim/spawns.ts';
import { floorY, generateRocks } from '#lib/sim/terrain.ts';
import { School } from './school';
import { Turtle } from './turtle';
import { Octopus } from './octopus';
import { Ray } from './ray';
import type { Creature, WorldContext } from './types';

export const ROCK_COLORS = ['#5d6b6a', '#6f6152', '#4f5f63', '#7a6a58'];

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
			return new Octopus(id, speciesId, position, facing, ROCK_COLORS[rock.colorIndex]);
		}
		if (entry.windows) return new Ray(id, speciesId, 'manta', entry.windows, rand);
		return new Ray(id, speciesId, 'eagleRay', [], rand);
	});
}

export function updateCreatures(creatures: readonly Creature[], dt: number, ctx: WorldContext) {
	for (const c of creatures) c.update(dt, ctx);
}
