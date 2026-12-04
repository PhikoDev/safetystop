/**
 * The field guide's teaching content: what each species looks like, where it lives in the
 * real ocean, how threatened it is, and how a diver gets a good look at it. The catalog
 * itself (name, rarity, points, fact) is shared with the server in spec/species.json; this
 * is client-only reading material, so it lives here and never affects a score.
 */

/** IUCN Red List categories (https://www.iucnredlist.org). */
export type RedListStatus = 'LC' | 'NT' | 'VU' | 'EN' | 'CR' | 'NE';

export const RED_LIST: Record<RedListStatus, { label: string; meaning: string }> = {
	LC: { label: 'Least Concern', meaning: 'Widespread and not at risk of extinction for now.' },
	NT: { label: 'Near Threatened', meaning: 'Close to qualifying as threatened.' },
	VU: { label: 'Vulnerable', meaning: 'Threatened: a high risk of extinction in the wild.' },
	EN: { label: 'Endangered', meaning: 'Threatened: a very high risk of extinction in the wild.' },
	CR: {
		label: 'Critically Endangered',
		meaning: 'Threatened: an extremely high risk of extinction in the wild.'
	},
	NE: {
		label: 'Not Evaluated',
		meaning:
			"Never assessed. Common for invertebrates; it doesn't mean the species is safe, only that no one has checked."
	}
};

/** The three categories the IUCN counts as threatened. */
export const THREATENED: readonly RedListStatus[] = ['VU', 'EN', 'CR'];

export interface GuideInfo {
	/** Typical adult size. */
	size: string;
	/** Where it lives in the real ocean. */
	range: string;
	status: RedListStatus;
	/** A line of context for the status, when there's a story behind it. */
	statusNote?: string;
	/** How to recognise it. */
	lookFor: string;
	/** How a diver (and a player) gets a good look without disturbing it. */
	approach: string;
	/** Where it turns up on this reef: the hint shown while it's still undiscovered. */
	whereToLook: string;
}

export const GUIDE: Record<string, GuideInfo> = {
	'bluestripe-snapper': {
		size: 'Up to 40 cm',
		range: 'Indo-Pacific, from the Red Sea to the central Pacific; introduced to Hawaii',
		status: 'LC',
		lookFor: 'Bright yellow, with four blue stripes running along the body.',
		approach:
			'A school parts around a fast diver. Hold still beside the ruins and let it wheel past you.',
		whereToLook: 'Schools moving around the ruins in mid-water.'
	},
	'blue-green-chromis': {
		size: 'Up to 10 cm',
		range: 'Indo-Pacific, from the Red Sea to the central Pacific',
		status: 'LC',
		lookFor: 'Small, pale blue-green and shimmering, hovering in a cloud just above the coral.',
		approach: 'Rush them and the whole cloud drops into the coral. Come in slowly, from the side.',
		whereToLook: 'Clouds of small fish hovering over the coral.'
	},
	'bigeye-trevally': {
		size: 'Up to 1.2 m',
		range: 'Indo-Pacific and the eastern Pacific',
		status: 'LC',
		lookFor: 'Silver, with a large eye and a small black spot at the top of the gill cover.',
		approach: 'Swim alongside the circling school instead of into it, and it keeps circling.',
		whereToLook: 'A big silver school circling in open water.'
	},
	'green-sea-turtle': {
		size: 'Shell up to about 1.2 m',
		range: 'Tropical and subtropical seas worldwide, the Mediterranean included',
		status: 'LC',
		statusNote:
			'Moved down from Endangered in 2025 after decades of protecting nesting beaches. Many local populations are still at risk.',
		lookFor:
			'A smooth, rounded shell, a short blunt beak, and a single pair of scales between the eyes.',
		approach:
			'Keep a few metres away and never block its way to the surface: it has to come up to breathe.',
		whereToLook: 'Drifting slowly over the sand and the ruins.'
	},
	'hawksbill-turtle': {
		size: 'Shell up to about 90 cm',
		range: 'Tropical reefs worldwide',
		status: 'CR',
		statusNote:
			'Hunted for centuries for its shell, the "tortoiseshell" of combs and jewellery. International trade has been banned since 1977.',
		lookFor:
			'Shell plates that overlap like roof tiles, a narrow pointed beak, and two pairs of scales between the eyes.',
		approach: 'The same rules as for any turtle: keep your distance, never chase, never touch.',
		whereToLook: 'Over the sand and the ruins too: smaller, rarer and warmer-toned than the green.'
	},
	'day-octopus': {
		size: 'Arms spanning up to about 1 m',
		range: 'Indo-Pacific, from East Africa to Hawaii',
		status: 'LC',
		lookFor:
			"Check den entrances for a pile of empty shells and crab claws: an octopus's leftovers give its home away.",
		approach:
			'Come in slowly and low. Startle it and it takes on the colour of the rock and seems to vanish.',
		whereToLook: 'In dens among fallen masonry and rubble.'
	},
	'reef-manta-ray': {
		size: 'Up to about 5 m across',
		range: 'Tropical and subtropical Indo-Pacific',
		status: 'VU',
		statusNote:
			'Slow to breed: a female has one pup every few years, so fishing for its gill plates hits hard.',
		lookFor:
			'Huge, black above with pale shoulder patches. The spots on its white belly are unique to each animal, like a fingerprint.',
		approach:
			'Stay low and still, and never chase or touch it. A relaxed manta often comes back for a second look.',
		whereToLook: 'Rare. It glides in from open water; keep an eye on the blue.'
	},
	'spotted-eagle-ray': {
		size: 'Up to about 3 m across',
		range: 'Tropical Indo-Pacific',
		status: 'EN',
		lookFor: 'A dark back covered in white spots, a pointed duck-bill snout and a long, thin tail.',
		approach: 'It passes at its own pace. Hold still and let it come to you.',
		whereToLook: 'It glides past during the safety stop, if you hold it at 5 m.'
	},
	'threadfin-butterflyfish': {
		size: 'Up to 23 cm',
		range: 'Indo-Pacific, from the Red Sea to Hawaii',
		status: 'LC',
		lookFor:
			'A thread trailing from the back of the dorsal fin, criss-cross lines, and a black band through the eye.',
		approach:
			"A pair turns away from a diver who follows it. Wait by the ruins; they'll come round.",
		whereToLook: 'In pairs, close to the ruins.'
	},
	'brown-marbled-grouper': {
		size: 'Up to about 1.2 m',
		range: 'Indo-Pacific, from East Africa to Samoa',
		status: 'VU',
		statusNote:
			'Prized in the live reef-fish trade, and it gathers in large groups to spawn, which makes it easy to overfish.',
		lookFor: 'A heavy body with a brown, marbled pattern and small dark spots.',
		approach: 'It holds still beside its den. A slow approach gets you close.',
		whereToLook: 'Hovering beside the rubble dens.'
	},
	'great-barracuda': {
		size: 'Up to about 1.7 m',
		range: 'Tropical and subtropical seas worldwide',
		status: 'LC',
		lookFor: 'Long and silver with dark bars, a jutting lower jaw and visible teeth.',
		approach: 'It often comes to you. Hold still and let it look.',
		whereToLook: 'Hanging motionless in mid-water above the city.'
	},
	'giant-moray': {
		size: 'Up to about 3 m',
		range: 'Indo-Pacific, from the Red Sea to the central Pacific',
		status: 'LC',
		lookFor:
			'Usually just a head in a crevice: pale brown with dark spots, and a dark patch around the gill opening.',
		approach: 'Never put a hand into a crevice. Shoot from the front, at a respectful distance.',
		whereToLook: 'Peering out of the rubble heaps.'
	},
	'spotted-reef-crab': {
		size: 'Shell up to about 15 cm across',
		range: 'Indo-Pacific',
		status: 'NE',
		lookFor: 'A smooth, cream-to-red shell with a few large red spots.',
		approach: 'It walks off if you crowd it. Come in slowly.',
		whereToLook: 'Walking on the open sand.'
	},
	'giant-clam': {
		size: 'Up to about 1.2 m',
		range: 'Indo-Pacific reefs, from the South China Sea to the Pacific islands',
		status: 'VU',
		statusNote:
			'Harvested almost to extinction on many reefs; it is now farmed and returned to the wild in several countries.',
		lookFor: 'Wavy shell edges with a colourful, patterned mantle showing between them.',
		approach:
			'It closes when your shadow falls on it: it senses light. Approach from the side, not from above.',
		whereToLook: 'Beside the ruins.'
	},
	'magnificent-sea-anemone': {
		size: 'Up to about 1 m across',
		range: 'Indo-Pacific',
		status: 'NE',
		lookFor: 'A carpet of finger-length tentacles, often on a brightly coloured column.',
		approach: 'Look, but never touch: its tentacles sting.',
		whereToLook: 'Beside the ruins.'
	},
	'red-knobbed-sea-star': {
		size: 'Up to about 30 cm',
		range: 'Indo-Pacific, from East Africa to the western Pacific',
		status: 'NE',
		lookFor: 'A grey body crossed by a network of red knobs and lines.',
		approach: "It can't run away. Take your time and line up a sharp, centred shot.",
		whereToLook: 'Lying on the open sand.'
	},
	'long-spined-sea-urchin': {
		size: 'Body up to about 10 cm, spines much longer',
		range:
			'Indo-Pacific; through the Suez Canal it has reached the eastern Mediterranean, Greece included',
		status: 'NE',
		lookFor: 'A black ball of long spines, with a bright orange ring on top.',
		approach: 'Watch your hands and knees near rubble: the spines break off in skin.',
		whereToLook: 'Tucked in beside the rubble dens.'
	},
	'moon-jellyfish': {
		size: 'Bell up to about 40 cm',
		range: 'Coastal seas worldwide',
		status: 'NE',
		lookFor: 'A clear, saucer-shaped bell with four pale rings and a fringe of short tentacles.',
		approach: "Its sting is mild, but don't touch it. It drifts, so let it come to the camera.",
		whereToLook: 'Drifting in mid-water.'
	},
	'whitetip-reef-shark': {
		size: 'Up to about 1.6 m',
		range: 'Indo-Pacific and the eastern Pacific',
		status: 'VU',
		statusNote:
			'Caught in reef fisheries across its range, and slow to recover: a female has only a few pups every other year.',
		lookFor: 'Slender and grey, with bright white tips on the first dorsal fin and the tail.',
		approach:
			'Give it room: about 4 m is close enough. In the game, crowd it and it bites. In real life it would simply swim away.',
		whereToLook: 'Patrolling the edge of the city.'
	}
};

export function guideInfo(speciesId: string): GuideInfo {
	const info = GUIDE[speciesId];
	if (!info) throw new Error(`No field-guide entry for "${speciesId}"`);
	return info;
}
