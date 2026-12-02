import catalog from '../../../../spec/species.json';

export type Rarity = 'common' | 'uncommon' | 'rare' | 'legendary';
export type Behaviour =
	| 'school'
	| 'turtle'
	| 'octopus'
	| 'manta'
	| 'safetyStopBonus'
	| 'pair'
	| 'hover'
	| 'moray'
	| 'crab'
	| 'sessile'
	| 'drift'
	| 'patrol';

export interface Species {
	id: string;
	name: string;
	scientificName: string;
	rarity: Rarity;
	points: number;
	depthMinM: number;
	depthMaxM: number;
	behaviour: Behaviour;
	fact: string;
}

export const SPECIES: readonly Species[] = catalog.species as Species[];

const byId = new Map(SPECIES.map((s) => [s.id, s]));

export function species(id: string): Species {
	const s = byId.get(id);
	if (!s) throw new Error(`Unknown species "${id}"`);
	return s;
}
