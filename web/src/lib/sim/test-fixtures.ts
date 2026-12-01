import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** Test-only helper: loads a JSON fixture from the repo-level `spec/fixtures` folder. */
const fixturesDir = fileURLToPath(new URL('../../../../spec/fixtures/', import.meta.url));

export function loadFixture<T>(relativePath: string): T {
	return JSON.parse(readFileSync(fixturesDir + relativePath, 'utf8')) as T;
}
