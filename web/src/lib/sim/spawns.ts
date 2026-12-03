/**
 * Spawn table: which creature instances exist on a reef (spec/RULES.md § Spawn table).
 * Only the seed decides it, so the server can verify photographed instances. The PRNG
 * draw order is part of the contract; never reorder or add draws without updating the spec.
 */
import { RULES } from './constants';
import { mulberry32 } from './prng';

export interface SpawnEntry {
	id: string;
	speciesId: string;
	/** Game-ms [start, end) windows: manta and shark. */
	windows?: [number, number][];
	/** Appears only during the safety stop; eagle ray only. */
	safetyStopOnly?: boolean;
}

export function spawnTable(seed: number): SpawnEntry[] {
	const sp = RULES.spawns;
	const rng = mulberry32((seed ^ sp.seedXor) >>> 0);
	const pick = (n: number) => Math.floor(rng() * n);

	const table: SpawnEntry[] = [];
	for (let i = 0; i < sp.schools; i++) {
		table.push({ id: `school-${i}`, speciesId: sp.schoolSpecies[pick(sp.schoolSpecies.length)] });
	}
	table.push({
		id: 'turtle-0',
		speciesId: rng() < sp.hawksbillChance ? 'hawksbill-turtle' : 'green-sea-turtle'
	});
	for (let i = 0; i < sp.octopuses; i++) {
		table.push({ id: `octopus-${i}`, speciesId: 'day-octopus' });
	}
	const first = sp.mantaFirstPassMinMs + pick(sp.mantaFirstPassSlots) * sp.mantaSlotMs;
	const passes = 1 + pick(sp.mantaMaxPasses);
	const windows: [number, number][] = [];
	for (let k = 0; k < passes; k++) {
		const start = first + k * sp.mantaPassIntervalMs;
		windows.push([start, start + sp.mantaPassDurationMs]);
	}
	table.push({ id: 'manta-0', speciesId: 'reef-manta-ray', windows });
	table.push({ id: 'eagle-ray-0', speciesId: 'spotted-eagle-ray', safetyStopOnly: true });
	for (const r of sp.residents) {
		for (let i = 0; i < r.count; i++)
			table.push({ id: `${r.prefix}-${i}`, speciesId: r.speciesId });
	}
	const sharkFirst = sp.sharkFirstPassMinMs + pick(sp.sharkFirstPassSlots) * sp.sharkSlotMs;
	const sharkPasses = 1 + pick(sp.sharkMaxPasses);
	const sharkWindows: [number, number][] = [];
	for (let k = 0; k < sharkPasses; k++) {
		const start = sharkFirst + k * sp.sharkPassIntervalMs;
		sharkWindows.push([start, start + sp.sharkPassDurationMs]);
	}
	table.push({ id: 'shark-0', speciesId: 'whitetip-reef-shark', windows: sharkWindows });
	return table;
}

/** The reef's logbook: distinct species of the seed's spawn table, in table order. */
export function reefSpecies(seed: number): string[] {
	return [...new Set(spawnTable(seed).map((e) => e.speciesId))];
}
