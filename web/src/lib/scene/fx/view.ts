/**
 * How the current frame is drawn. The post-processing chain registers itself here, so
 * the camera's thumbnail grab renders the same graded image the player sees, and the
 * performance governor can switch off the most expensive pass before it lowers the
 * resolution.
 */
export const view: {
	render: (() => void) | null;
	/** Turns off ambient occlusion if it's on; returns whether it did. */
	dropAmbientOcclusion: (() => boolean) | null;
} = { render: null, dropAmbientOcclusion: null };
