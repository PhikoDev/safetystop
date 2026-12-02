import { describe, expect, it } from 'vitest';
import { boatBearing } from './boat';

describe('boat bearing', () => {
	const boat = { x: 0, z: -20 };

	it('is straight ahead when looking at the boat', () => {
		// yaw 0 looks toward −z.
		const b = boatBearing({ x: 0, z: 0 }, 0, boat);
		expect(b.distance).toBe(20);
		expect(b.relative).toBeCloseTo(0);
	});

	it('is to the left (positive) when the boat is on the left', () => {
		// Looking toward −z, left is −x.
		const b = boatBearing({ x: 20, z: -20 }, 0, boat);
		expect(b.relative).toBeCloseTo(Math.PI / 2);
	});

	it('is behind when looking away', () => {
		const b = boatBearing({ x: 0, z: 0 }, Math.PI, boat);
		expect(Math.abs(b.relative)).toBeCloseTo(Math.PI);
	});
});
