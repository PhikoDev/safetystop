import type { PageLoad } from './$types';

// WebGL only exists in the browser; skip SSR for the game route.
export const ssr = false;

export const load: PageLoad = ({ url }) => {
	const raw = Number(url.searchParams.get('seed'));
	return {
		// Free dive gets a random reef; ?seed= makes it shareable/reproducible.
		seed: Number.isInteger(raw) && raw > 0 ? raw >>> 0 : (Math.random() * 2 ** 32) >>> 0,
		embed: url.searchParams.get('embed') === '1'
	};
};
