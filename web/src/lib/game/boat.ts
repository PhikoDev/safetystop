import type { Mooring } from '#lib/reef/layout.ts';

/** Within this horizontal distance of the boat, surfacing counts as "back on the boat". */
export const BOAT_REACH_M = 15;

/**
 * Where the boat is relative to the diver: horizontal distance, and the bearing relative
 * to where the diver is looking (radians; 0 = straight ahead, positive = to the left).
 */
export function boatBearing(
	diver: { x: number; z: number },
	yaw: number,
	mooring: Pick<Mooring, 'x' | 'z'>
): { distance: number; relative: number } {
	const dx = mooring.x - diver.x;
	const dz = mooring.z - diver.z;
	// Same convention as the diver's yaw: looking along (−sin yaw, −cos yaw).
	const towards = Math.atan2(-dx, -dz);
	const relative = Math.atan2(Math.sin(towards - yaw), Math.cos(towards - yaw));
	return { distance: Math.hypot(dx, dz), relative };
}
