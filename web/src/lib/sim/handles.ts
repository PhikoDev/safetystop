/**
 * Diver handles like "SilentGrouper42" (spec/RULES.md § Diver handles). Built only from
 * spec/handles.json, which the server checks too, so the leaderboard never shows free text.
 */
import words from '../../../../spec/handles.json';

/** The words a handle can be built from, sorted for the name picker. */
export const ADJECTIVES: readonly string[] = [...words.adjectives].sort();
export const ANIMALS: readonly string[] = [...words.animals].sort();

const adjectives = new Set(words.adjectives);
const animals = new Set(words.animals);

export interface HandleParts {
	adjective: string;
	animal: string;
	number: number;
}

/** Splits a valid handle into its words and number; null for anything else. */
export function parseHandle(handle: string): HandleParts | null {
	const m = /^([A-Z][a-z]+)([A-Z][a-z]+)([1-9][0-9])$/.exec(handle);
	if (!m || !adjectives.has(m[1]) || !animals.has(m[2])) return null;
	return { adjective: m[1], animal: m[2], number: Number(m[3]) };
}

export function formatHandle({ adjective, animal, number }: HandleParts): string {
	return `${adjective}${animal}${number}`;
}

/** A random number for the end of a handle (10–99). */
export function handleNumber(random: () => number = Math.random): number {
	return 10 + Math.floor(random() * 90);
}

export function generateHandle(random: () => number = Math.random): string {
	const pick = (list: readonly string[]) => list[Math.floor(random() * list.length)];
	const number = handleNumber(random);
	return formatHandle({ adjective: pick(words.adjectives), animal: pick(words.animals), number });
}

/** Same rule as the server's DiverHandle.IsValid: <Adjective><Animal><10-99>. */
export function isValidHandle(handle: string): boolean {
	return parseHandle(handle) !== null;
}
