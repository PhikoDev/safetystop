import { describe, expect, it } from 'vitest';
import {
	ADJECTIVES,
	ANIMALS,
	formatHandle,
	generateHandle,
	isValidHandle,
	parseHandle
} from './handles';
import { mulberry32 } from './prng';
import { loadFixture } from './test-fixtures';

describe('diver handles', () => {
	it('generates only valid handles', () => {
		const rng = mulberry32(7);
		for (let i = 0; i < 2000; i++) {
			const handle = generateHandle(rng);
			expect(isValidHandle(handle), handle).toBe(true);
		}
	});

	it.each(['SilentGrouper42', 'TidalSweetlips10', 'NimbleParrotfish99'])('accepts %s', (h) =>
		expect(isValidHandle(h)).toBe(true)
	);

	it.each(['SilentGrouper7', 'SilentGrouper09', 'AngryShark42', 'silentgrouper42', 'xX_Diver_Xx'])(
		'rejects %s',
		(h) => expect(isValidHandle(h)).toBe(false)
	);

	it('builds a valid handle from any pick of the word lists', () => {
		for (const adjective of ADJECTIVES)
			for (const animal of ANIMALS)
				for (const number of [10, 55, 99]) {
					const handle = formatHandle({ adjective, animal, number });
					expect(parseHandle(handle), handle).toEqual({ adjective, animal, number });
				}
	});

	it('agrees with the server on every handle in the validation fixtures', () => {
		const { cases } = loadFixture<{
			cases: { log: { handle: string }; expect: { errors: { code: string }[] } }[];
		}>('validation/cases.json');
		for (const c of cases) {
			if (c.expect.errors.some((e) => e.code === 'rulesVersionMismatch')) continue;
			const serverRejects = c.expect.errors.some((e) => e.code === 'invalidHandle');
			expect(isValidHandle(c.log.handle), c.log.handle).toBe(!serverRejects);
		}
	});
});
