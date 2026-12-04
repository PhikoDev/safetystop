/**
 * The player's field guide: every species they've photographed well enough to score,
 * across all their dives, with their best shot of each. Pure functions here; the
 * reactive, persisted store is in store.svelte.ts.
 */
import { SPECIES, type Rarity } from '#lib/sim/species.ts';
import { GUIDE, THREATENED } from './entries.ts';

export interface GuideEntry {
	/** UTC date (YYYY-MM-DD) of the first scoring photo. */
	firstSeen: string;
	/** Scoring photos of this species, over all dives. */
	photos: number;
	best: {
		points: number;
		distancePct: number;
		framingPct: number;
		/** Small JPEG data URL. */
		thumbnail: string;
		date: string;
	};
}

/** Species id → entry. Only photographed species have one. */
export type Guide = Readonly<Record<string, GuideEntry>>;

export interface GuidePhoto {
	speciesId: string;
	points: number;
	distancePct: number;
	framingPct: number;
	thumbnail: string;
}

export interface RecordResult {
	guide: Guide;
	/** First photo of this species ever. */
	isNew: boolean;
	/** Beats the previous best shot (always true when new). */
	isBest: boolean;
}

/** Adds one scoring photo; returns a new guide (the old one is not modified). */
export function recordPhoto(guide: Guide, photo: GuidePhoto, date: string): RecordResult {
	const prev = guide[photo.speciesId];
	const better = !prev || photo.points > prev.best.points;
	const best = better
		? {
				points: photo.points,
				distancePct: photo.distancePct,
				framingPct: photo.framingPct,
				thumbnail: photo.thumbnail,
				date
			}
		: prev.best;
	return {
		guide: {
			...guide,
			[photo.speciesId]: {
				firstSeen: prev?.firstSeen ?? date,
				photos: (prev?.photos ?? 0) + 1,
				best
			}
		},
		isNew: !prev,
		isBest: better
	};
}

/** Keeps only well-formed entries for species that exist (storage can hold anything). */
export function sanitize(raw: unknown): Guide {
	if (!raw || typeof raw !== 'object') return {};
	const out: Record<string, GuideEntry> = {};
	for (const s of SPECIES) {
		const e = (raw as Record<string, unknown>)[s.id] as GuideEntry | undefined;
		if (
			e &&
			typeof e.firstSeen === 'string' &&
			typeof e.photos === 'number' &&
			e.best &&
			typeof e.best.points === 'number' &&
			typeof e.best.thumbnail === 'string'
		) {
			out[s.id] = e;
		}
	}
	return out;
}

export interface Milestone {
	id: string;
	name: string;
	description: string;
	reached: boolean;
	/** Progress toward it, for the locked ones: [have, need]. */
	progress: [number, number];
}

const RARITIES: readonly Rarity[] = ['common', 'uncommon', 'rare', 'legendary'];

/** Per rarity: [photographed, total]. */
export function rarityProgress(guide: Guide): Record<Rarity, [number, number]> {
	const out = Object.fromEntries(RARITIES.map((r) => [r, [0, 0]])) as Record<
		Rarity,
		[number, number]
	>;
	for (const s of SPECIES) {
		out[s.rarity][1]++;
		if (guide[s.id]) out[s.rarity][0]++;
	}
	return out;
}

/**
 * The goals that make the guide worth completing. Several point at the teaching: the
 * threatened species, and a technically good photo (close and centred).
 */
export function milestones(guide: Guide): Milestone[] {
	const have = (ids: readonly string[]) => ids.filter((id) => guide[id]).length;
	const all = SPECIES.map((s) => s.id);
	const count = have(all);
	const threatened = SPECIES.filter((s) => THREATENED.includes(GUIDE[s.id].status)).map(
		(s) => s.id
	);
	const commons = SPECIES.filter((s) => s.rarity === 'common').map((s) => s.id);
	const turtles = ['green-sea-turtle', 'hawksbill-turtle'];
	const sharp = Object.values(guide).some(
		(e) => e.best.distancePct >= 90 && e.best.framingPct >= 90
	);
	const goal = (
		id: string,
		name: string,
		description: string,
		got: number,
		need: number
	): Milestone => ({ id, name, description, reached: got >= need, progress: [got, need] });
	return [
		goal('first', 'First entry', 'Photograph your first species.', count, 1),
		goal('regular', 'Reef regular', 'Photograph 5 different species.', count, 5),
		goal('naturalist', 'Naturalist', 'Photograph 10 different species.', count, 10),
		goal(
			'commons',
			'Know the locals',
			'Photograph every common species.',
			have(commons),
			commons.length
		),
		goal(
			'turtles',
			'Two turtles',
			'Photograph both the green and the hawksbill turtle.',
			have(turtles),
			2
		),
		goal(
			'threatened',
			'Witness',
			'Photograph every threatened species on the reef (Vulnerable, Endangered or Critically Endangered).',
			have(threatened),
			threatened.length
		),
		goal(
			'sharp',
			'Sharp eye',
			'Take a photo with distance and framing both at 90 % or better.',
			sharp ? 1 : 0,
			1
		),
		goal('manta', 'Legend', 'Photograph the reef manta ray.', have(['reef-manta-ray']), 1),
		goal(
			'complete',
			'Marine biologist',
			'Complete the field guide: every species.',
			count,
			all.length
		)
	];
}
