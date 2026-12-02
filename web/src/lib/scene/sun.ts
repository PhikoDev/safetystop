import { Vector3 } from 'three';

/**
 * Where the sun is: high in the sky, a little south-west of overhead (direction toward the
 * sun, in air). Underwater, its light bends toward the vertical (Snell's law, n ≈ 1.33),
 * so the shafts and the bright spot in the surface use the refracted direction.
 */
export const SUN_IN_AIR = new Vector3(0.35, 1, -0.55).normalize();

const N_WATER = 1.33;

/** Direction toward the sun as seen from underwater (refracted, closer to vertical). */
export const SUN_UNDERWATER = (() => {
	const horizontal = new Vector3(SUN_IN_AIR.x, 0, SUN_IN_AIR.z);
	const sinAir = horizontal.length();
	const sinWater = sinAir / N_WATER;
	const cosWater = Math.sqrt(1 - sinWater * sinWater);
	horizontal.normalize().multiplyScalar(sinWater);
	return new Vector3(horizontal.x, cosWater, horizontal.z).normalize();
})();

/** Half-angle of Snell's window: rays steeper than this see out of the water (≈ 48.8°). */
export const SNELL_HALF_ANGLE = Math.asin(1 / N_WATER);
