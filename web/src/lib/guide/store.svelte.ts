import {
	recordPhoto,
	sanitize,
	type Guide,
	type GuidePhoto,
	type RecordResult
} from './collection.ts';

const KEY = 'safetystop.guide.v1';

function load(): Guide {
	try {
		const raw = localStorage.getItem(KEY);
		return raw ? sanitize(JSON.parse(raw)) : {};
	} catch {
		return {}; // storage blocked or corrupt: start empty
	}
}

/**
 * The field guide, persisted in this browser (best photos are small JPEGs, ~30 KB each, so
 * a complete guide stays well under the storage quota). If storage is blocked, e.g. in a
 * third-party iframe, it still works for the current page.
 */
class FieldGuide {
	entries = $state.raw<Guide>(load());
	/** Species added for the first time since this page loaded (i.e. on this dive). */
	newThisDive = $state.raw<string[]>([]);
	count = $derived(Object.keys(this.entries).length);

	record(photo: GuidePhoto): RecordResult {
		const result = recordPhoto(this.entries, photo, new Date().toISOString().slice(0, 10));
		this.entries = result.guide;
		if (result.isNew) this.newThisDive = [...this.newThisDive, photo.speciesId];
		try {
			localStorage.setItem(KEY, JSON.stringify(result.guide));
		} catch {
			// storage blocked or full: the guide still holds for this session
		}
		return result;
	}

	/** Picks up changes made in another tab (a dive finished while the guide is open). */
	reload() {
		this.entries = load();
	}
}

export const fieldGuide = new FieldGuide();
