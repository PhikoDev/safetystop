/**
 * The embed bridge: when the game runs in an iframe (e.g. the "Neptune" chapter of
 * phiko.dev), it tells the parent page what happens and lets it pause the dive.
 *
 * Parent → game:  { type: 'safetystop:pause' }
 * Game → parent:  { type: 'safetystop:ready', seed, challenge }
 *                 { type: 'safetystop:ended', score, seed, challenge }
 *
 * Only these origins may embed the game (see vercel.json, frame-ancestors) or talk to it.
 */
export const EMBED_ORIGINS = ['https://phiko.dev', 'https://www.phiko.dev'];

export type EmbedMessage =
	| { type: 'safetystop:ready'; seed: number; challenge: string | null }
	| { type: 'safetystop:ended'; score: number; seed: number; challenge: string | null };

export function isAllowedOrigin(origin: string, dev = import.meta.env.DEV): boolean {
	if (EMBED_ORIGINS.includes(origin)) return true;
	return dev && /^http:\/\/localhost(:\d+)?$/.test(origin);
}

/** The embedding page's origin, if we're in an iframe and it's one we trust. */
export function parentOrigin(): string | null {
	if (window.parent === window) return null;
	// Chrome/Safari expose the ancestors directly; elsewhere fall back to the referrer.
	const ancestor = window.location.ancestorOrigins?.[0];
	const origin = ancestor ?? (document.referrer ? new URL(document.referrer).origin : null);
	return origin && isAllowedOrigin(origin) ? origin : null;
}

export function postToParent(message: EmbedMessage) {
	const origin = parentOrigin();
	if (origin) window.parent.postMessage(message, origin);
}

/** Calls `onPause` when the trusted parent asks; returns an unsubscribe function. */
export function listenToParent(onPause: () => void): () => void {
	const handler = (e: MessageEvent) => {
		if (!isAllowedOrigin(e.origin) || e.source !== window.parent) return;
		if ((e.data as { type?: string } | null)?.type === 'safetystop:pause') onPause();
	};
	window.addEventListener('message', handler);
	return () => window.removeEventListener('message', handler);
}
