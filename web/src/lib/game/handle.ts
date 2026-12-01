import { generateHandle, isValidHandle } from '#lib/sim/handles.ts';

const KEY = 'safetystop.handle';

/**
 * The player's handle, remembered across dives. Storage can be unavailable (e.g. an
 * embed in a third-party iframe with storage blocked); then it's just per page load.
 */
export function loadHandle(): string {
	try {
		const stored = localStorage.getItem(KEY);
		if (stored && isValidHandle(stored)) return stored;
	} catch {
		// storage blocked: fall through to a fresh handle
	}
	const handle = generateHandle();
	saveHandle(handle);
	return handle;
}

export function saveHandle(handle: string) {
	try {
		localStorage.setItem(KEY, handle);
	} catch {
		// storage blocked: the handle still works for this session
	}
}
