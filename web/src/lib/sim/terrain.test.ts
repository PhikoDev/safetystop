import { describe, expect, it } from 'vitest';
import {
	FLOOR_DEPTH,
	FLOOR_SEGMENTS,
	FLOOR_SIZE,
	floorY,
	generateRocks,
	vertexHeight
} from './terrain';

describe('terrain', () => {
	const cell = FLOOR_SIZE / FLOOR_SEGMENTS;

	it('collision height matches the rendered mesh exactly at grid vertices', () => {
		for (const [ix, iz] of [
			[0, 0],
			[10, 31],
			[24, 24],
			[47, 3]
		]) {
			const x = ix * cell - FLOOR_SIZE / 2;
			const z = iz * cell - FLOOR_SIZE / 2;
			expect(floorY(7, x, z)).toBeCloseTo(-FLOOR_DEPTH + vertexHeight(7, x, z), 9);
		}
	});

	it('is deterministic per seed and differs between seeds', () => {
		expect(floorY(1, 3.3, -7.1)).toBe(floorY(1, 3.3, -7.1));
		expect(floorY(1, 3.3, -7.1)).not.toBe(floorY(2, 3.3, -7.1));
		expect(generateRocks(5)).toEqual(generateRocks(5));
	});

	it('rocks sit on the floor', () => {
		for (const rock of generateRocks(42)) {
			const [x, y, z] = rock.position;
			expect(y).toBeGreaterThan(floorY(42, x, z));
		}
	});
});
