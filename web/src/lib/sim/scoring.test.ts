import { describe, expect, it } from 'vitest';
import { scoreDive, type DiveOutcome, type PhotoEvent, type ScoreBreakdown } from './scoring';
import { reefSpecies, spawnTable, type SpawnEntry } from './spawns';
import { SPECIES } from './species';
import { RULES } from './constants';
import { loadFixture } from './test-fixtures';
import type { QuizAnswer } from './quiz';

describe('scoring (spec/fixtures/scoring)', () => {
	const { cases } = loadFixture<{
		cases: {
			name: string;
			photos: PhotoEvent[];
			dive: DiveOutcome;
			reefSpecies: string[];
			quiz: QuizAnswer[];
			expect: ScoreBreakdown;
		}[];
	}>('scoring/cases.json');

	it.each(cases)('$name', ({ photos, dive, reefSpecies, quiz, expect: expected }) => {
		expect(scoreDive(photos, dive, reefSpecies, quiz)).toEqual(expected);
	});
});

describe('spawn table (spec/fixtures/spawns)', () => {
	const { cases } = loadFixture<{ cases: { seed: number; table: SpawnEntry[] }[] }>(
		'spawns/tables.json'
	);

	it.each(cases)('seed $seed', ({ seed, table }) => {
		expect(spawnTable(seed)).toEqual(table);
	});
});

describe('reef logbook', () => {
	it('lists each species on the reef once, in spawn-table order', () => {
		const table = spawnTable(20261201);
		const reef = reefSpecies(20261201);
		expect(new Set(reef).size).toBe(reef.length);
		expect(reef[0]).toBe(table[0].speciesId);
		expect(new Set(table.map((e) => e.speciesId))).toEqual(new Set(reef));
	});
});

describe('species catalog', () => {
	it('every species the spawn rules reference exists', () => {
		const ids = new Set(SPECIES.map((s) => s.id));
		for (const id of [
			...RULES.spawns.schoolSpecies,
			'green-sea-turtle',
			'hawksbill-turtle',
			'day-octopus',
			'reef-manta-ray',
			'spotted-eagle-ray'
		]) {
			expect(ids.has(id), id).toBe(true);
		}
	});

	it('points follow rarity', () => {
		const byRarity = { common: 10, uncommon: 30, rare: 60, legendary: 150 };
		for (const s of SPECIES) expect(s.points, s.id).toBe(byRarity[s.rarity]);
	});
});
