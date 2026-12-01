/**
 * Diver handles like "SilentGrouper42" (spec/RULES.md § Diver handles). Built only from
 * spec/handles.json, which the server checks too, so the leaderboard never shows free text.
 */
import words from '../../../../spec/handles.json';

const adjectives = new Set(words.adjectives);
const animals = new Set(words.animals);

export function generateHandle(random: () => number = Math.random): string {
	const pick = (list: readonly string[]) => list[Math.floor(random() * list.length)];
	const number = 10 + Math.floor(random() * 90);
	return `${pick(words.adjectives)}${pick(words.animals)}${number}`;
}

/** Same rule as the server's DiverHandle.IsValid: <Adjective><Animal><10-99>. */
export function isValidHandle(handle: string): boolean {
	const m = /^([A-Z][a-z]+)([A-Z][a-z]+)([1-9][0-9])$/.exec(handle);
	return m !== null && adjectives.has(m[1]) && animals.has(m[2]);
}
