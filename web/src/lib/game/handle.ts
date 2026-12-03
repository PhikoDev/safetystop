import { generateHandle, isValidHandle } from '#lib/sim/handles.ts';

const KEY = 'safetystop.handle';

/**
 * The player's handle, remembered across dives. Storage can be unavailable (e.g. an
 * embed in a third-party iframe with storage blocked); then it's just per page load.
 */
export function loadHandle(): string {
	const stored = storedHandle();
	if (stored) return stored;
	const handle = generateHandle();
	saveHandle(handle);
	return handle;
}

/** The handle this browser has used before, if any (without making one up). */
export function storedHandle(): string | null {
	try {
		const stored = localStorage.getItem(KEY);
		return stored && isValidHandle(stored) ? stored : null;
	} catch {
		return null; // storage blocked
	}
}

export function saveHandle(handle: string) {
	try {
		localStorage.setItem(KEY, handle);
	} catch {
		// storage blocked: the handle still works for this session
	}
}
