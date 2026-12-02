<script lang="ts">
	import { useTask, useThrelte } from '@threlte/core';
	import {
		BlendFunction,
		BloomEffect,
		EffectComposer,
		EffectPass,
		NoiseEffect,
		RenderPass,
		SMAAEffect,
		ToneMappingEffect,
		ToneMappingMode,
		VignetteEffect
	} from 'postprocessing';
	import { N8AOPostPass } from 'n8ao';
	import { Color, HalfFloatType, NoToneMapping } from 'three';
	import { UnderwaterGrade } from './grade.ts';
	import { view } from './view.ts';

	interface Props {
		/** Phones: skip the expensive ambient-occlusion pass. */
		lite?: boolean;
	}

	let { lite = false }: Props = $props();

	/**
	 * The post-processing chain. Threlte's automatic render is switched off and this
	 * component renders every frame through the composer instead:
	 *
	 *   scene → ambient occlusion → bloom + tone map + grade + vignette + grain → anti-aliasing
	 *
	 * AO grounds ruins and corals in the sand; bloom makes the sun in Snell's window and
	 * the caustics glow; the grade pulls every model's colours into one palette. (Light
	 * shafts are real geometry, see LightRays: a screen-space effect can't know where the
	 * water surface is.)
	 */
	const { renderer, scene, camera, size, dpr, autoRender, renderStage, toneMapping } = useThrelte();

	// Tone mapping happens in the chain (it has to come before the grade), not in the renderer.
	toneMapping.set(NoToneMapping);
	autoRender.set(false);

	const composer = new EffectComposer(renderer, { frameBufferType: HalfFloatType });
	const renderPass = new RenderPass(scene, camera.current);
	composer.addPass(renderPass);

	// svelte-ignore state_referenced_locally
	const isLite = lite;

	let ao: N8AOPostPass | null = null;
	if (!isLite) {
		ao = new N8AOPostPass(scene, camera.current, size.current.width, size.current.height);
		ao.configuration.aoRadius = 1.6;
		ao.configuration.distanceFalloff = 0.8;
		ao.configuration.intensity = 2.2;
		// Shadow underwater isn't black, it's deep blue.
		ao.configuration.color = new Color('#03202b');
		ao.configuration.halfRes = true;
		ao.setQualityMode('Low');
		composer.addPass(ao);
	}

	const bloom = new BloomEffect({
		mipmapBlur: true,
		intensity: 0.5,
		luminanceThreshold: 0.75,
		luminanceSmoothing: 0.25,
		radius: 0.65
	});
	const tone = new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC });
	const grade = new UnderwaterGrade();
	const vignette = new VignetteEffect({ offset: 0.28, darkness: 0.55 });
	const grain = new NoiseEffect({ premultiply: true, blendFunction: BlendFunction.SCREEN });
	grain.blendMode.opacity.value = 0.035;
	composer.addPass(new EffectPass(camera.current, bloom, tone, grade, vignette, grain));
	composer.addPass(new EffectPass(camera.current, new SMAAEffect()));

	view.render = () => composer.render();
	view.dropAmbientOcclusion = () => {
		if (!ao || !ao.enabled) return false;
		ao.enabled = false;
		return true;
	};
	if (import.meta.env.DEV) Object.assign(window, { __composer: composer });

	$effect(() => {
		const { width, height } = size.current;
		void dpr.current;
		composer.setSize(width, height);
	});

	$effect(() => () => {
		view.render = null;
		view.dropAmbientOcclusion = null;
		autoRender.set(true);
		composer.dispose();
	});

	useTask(
		(delta) => {
			const cam = camera.current;
			// The diver's camera arrives after mount; keep every pass pointed at it.
			if (renderPass.mainCamera !== cam) {
				composer.setMainCamera(cam);
				if (ao) (ao as unknown as { camera: typeof cam }).camera = cam;
			}
			composer.render(delta);
		},
		{ stage: renderStage, autoInvalidate: false }
	);
</script>
