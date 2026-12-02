// Minimal types for n8ao (it ships none): the post-processing AO pass we use.
declare module 'n8ao' {
	import type { Camera, Color, Scene } from 'three';
	import type { Pass } from 'postprocessing';

	export class N8AOPostPass extends Pass {
		constructor(scene: Scene, camera: Camera, width?: number, height?: number);
		configuration: {
			aoRadius: number;
			distanceFalloff: number;
			intensity: number;
			color: Color;
			halfRes: boolean;
			aoSamples: number;
			denoiseSamples: number;
			denoiseRadius: number;
			screenSpaceRadius: boolean;
			gammaCorrection: boolean;
		};
		setQualityMode(mode: 'Performance' | 'Low' | 'Medium' | 'High' | 'Ultra'): void;
		setSize(width: number, height: number): void;
	}
}
