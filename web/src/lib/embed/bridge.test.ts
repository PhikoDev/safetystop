import { describe, expect, it } from 'vitest';
import { isAllowedOrigin } from './bridge';

describe('embed origins', () => {
	it('trusts the portfolio site, and localhost only in dev', () => {
		expect(isAllowedOrigin('https://phiko.dev', false)).toBe(true);
		expect(isAllowedOrigin('https://www.phiko.dev', false)).toBe(true);
		expect(isAllowedOrigin('http://localhost:5173', true)).toBe(true);
		expect(isAllowedOrigin('http://localhost:5173', false)).toBe(false);
	});

	it('rejects look-alikes', () => {
		expect(isAllowedOrigin('https://phiko.dev.evil.example', false)).toBe(false);
		expect(isAllowedOrigin('http://phiko.dev', false)).toBe(false);
		expect(isAllowedOrigin('https://evilphiko.dev', false)).toBe(false);
	});
});
