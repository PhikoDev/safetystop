<script lang="ts">
	import { T, useTask, useThrelte } from '@threlte/core';
	import { PerspectiveCamera, Vector3 } from 'three';
	import { groundAt, obstacles as reefObstacles } from '#lib/reef/layout.ts';
	import { MAX_FRAME_REAL_S, type DiveSession } from '#lib/game/session.svelte.ts';
	import Bubbles from './Bubbles.svelte';

	interface Props {
		session: DiveSession;
	}

	let { session }: Props = $props();

	// Tuning, in metres per *real* second. At 1:6 game time, 1.8 m/s straight up is
	// exactly the 18 m/min violation limit, so cruising upward lands in "caution"
	// and boosting upward is a violation, like finning hard toward the surface.
	const CRUISE_SPEED = 1.5;
	const BOOST_MULTIPLIER = 2.2;
	/** Alt/Option: slow, careful approach (0.6 m/s), slow enough not to spook the octopus. */
	const CAREFUL_MULTIPLIER = 0.4;
	/** Gentle BCD-style vertical trim (Space / C): 0.7 m/s = 7 m/min, always safe. */
	const TRIM_SPEED = 0.7;
	/** Water drag: how quickly velocity converges to the input (1/s). */
	const DRAG = 2.5;
	const LOOK_SENSITIVITY = 0.0022;
	const BODY_CLEARANCE = 1.0;
	const WORLD_LIMIT = 65;

	const { renderer } = useThrelte();
	// Rocks, coral heads, pinnacles and arch legs: everything solid on the reef.
	const obstacles = $derived(reefObstacles(session.seed));

	let camera = $state<PerspectiveCamera>();
	// Pose lives on the session so creatures (and scripted tests) can read it.
	// svelte-ignore state_referenced_locally
	const diver = session.diver;
	const { position, velocity } = diver;
	let breathPhase = 0;
	// Polled every frame by the game loop; deliberately not reactive.
	// eslint-disable-next-line svelte/prefer-svelte-reactivity
	const keys = new Set<string>();

	const target = new Vector3();
	const forward = new Vector3();
	const right = new Vector3();
	const toRock = new Vector3();

	function onKey(e: KeyboardEvent) {
		// Alt would focus the browser menu bar on Windows; Space would scroll.
		if (e.code.startsWith('Alt') || e.code === 'Space') e.preventDefault();
		if (e.type === 'keydown') keys.add(e.code);
		else keys.delete(e.code);
	}

	function onMouseMove(e: MouseEvent) {
		if (document.pointerLockElement !== renderer.domElement) return;
		diver.yaw -= e.movementX * LOOK_SENSITIVITY;
		diver.pitch = Math.max(-1.45, Math.min(1.45, diver.pitch - e.movementY * LOOK_SENSITIVITY));
	}

	/** Phones and tablets: no pointer lock, a tap just starts or resumes the dive. */
	const coarsePointer = window.matchMedia('(pointer: coarse)').matches;

	function requestLock() {
		if (!session.assetsReady) return;
		if (coarsePointer) {
			session.start();
			return;
		}
		if (session.status === 'ready' || session.status === 'paused') {
			void renderer.domElement.requestPointerLock();
		}
	}

	function onLockChange() {
		if (document.pointerLockElement === renderer.domElement) session.start();
		else {
			// Key-ups are missed while unfocused; never resume with a stuck key.
			keys.clear();
			session.pause();
		}
	}

	$effect(() => {
		const canvas = renderer.domElement;
		canvas.addEventListener('click', requestLock);
		document.addEventListener('pointerlockchange', onLockChange);
		return () => {
			canvas.removeEventListener('click', requestLock);
			document.removeEventListener('pointerlockchange', onLockChange);
		};
	});

	// A hidden tab (phone locked, app switched) pauses the dive on every device.
	$effect(() => {
		const onHide = () => {
			if (document.hidden) session.pause();
		};
		document.addEventListener('visibilitychange', onHide);
		return () => document.removeEventListener('visibilitychange', onHide);
	});

	// Release the mouse when the dive ends so the end screen is clickable.
	$effect(() => {
		if (session.status === 'ended' && document.pointerLockElement) document.exitPointerLock();
	});

	function axis(positive: string, negative: string) {
		return (keys.has(positive) ? 1 : 0) - (keys.has(negative) ? 1 : 0);
	}

	function collide() {
		position.x = Math.max(-WORLD_LIMIT, Math.min(WORLD_LIMIT, position.x));
		position.z = Math.max(-WORLD_LIMIT, Math.min(WORLD_LIMIT, position.z));
		position.y = Math.min(0, position.y);

		// Sand, or the temple platform and amphitheatre seats where they are.
		const floor = groundAt(session.seed, position.x, position.z) + BODY_CLEARANCE;
		if (position.y < floor) {
			position.y = floor;
			velocity.y = Math.max(0, velocity.y);
		}

		for (const o of obstacles) {
			toRock.set(o.x, o.y, o.z).sub(position);
			const minDist = o.radius + BODY_CLEARANCE * 0.6;
			const dist = toRock.length();
			if (dist < minDist && dist > 1e-6) {
				// Push out along the contact normal and kill velocity into the rock.
				toRock.divideScalar(dist);
				position.addScaledVector(toRock, -(minDist - dist));
				const into = velocity.dot(toRock);
				if (into > 0) velocity.addScaledVector(toRock, -into);
			}
		}
	}

	useTask((frameDelta) => {
		if (!camera) return;
		// Same clamp as the session's game clock, so movement and time stay in step.
		const delta = Math.min(frameDelta, MAX_FRAME_REAL_S);
		const swimming = session.status === 'diving';

		const { yaw, pitch } = diver;
		if (swimming) {
			// Swim where you look (pitch included), strafe on the horizontal plane.
			forward.set(
				-Math.sin(yaw) * Math.cos(pitch),
				Math.sin(pitch),
				-Math.cos(yaw) * Math.cos(pitch)
			);
			right.set(Math.cos(yaw), 0, -Math.sin(yaw));
			const { touch } = session;
			const speed =
				CRUISE_SPEED *
				(keys.has('ShiftLeft') || keys.has('ShiftRight')
					? BOOST_MULTIPLIER
					: keys.has('AltLeft') || keys.has('AltRight') || touch.careful
						? CAREFUL_MULTIPLIER
						: 1);

			// Keyboard and touch joystick add up; either alone gives the full range.
			target
				.set(0, 0, 0)
				.addScaledVector(forward, axis('KeyW', 'KeyS') + touch.moveY)
				.addScaledVector(right, axis('KeyD', 'KeyA') + touch.moveX);
			if (target.lengthSq() > 1) target.normalize();
			target.multiplyScalar(speed);
			target.y += Math.max(-1, Math.min(1, axis('Space', 'KeyC') + touch.trim)) * TRIM_SPEED;
		} else {
			target.set(0, 0, 0);
		}

		// Exponential approach: frame-rate independent drag.
		velocity.lerp(target, 1 - Math.exp(-DRAG * delta));
		if (swimming) position.addScaledVector(velocity, delta);
		collide();

		session.update(frameDelta, -position.y);

		// Breathing bob on the camera only, so it never leaks into the depth samples.
		breathPhase += delta * ((Math.PI * 2) / 4.5);
		camera.position.set(position.x, position.y + Math.sin(breathPhase) * 0.04, position.z);
		camera.rotation.set(pitch, yaw, 0, 'YXZ');
	});
</script>

<svelte:window onkeydown={onKey} onkeyup={onKey} onmousemove={onMouseMove} />

<T.PerspectiveCamera makeDefault bind:ref={camera} fov={70} near={0.05} far={200} />

<Bubbles origin={position} active={session.status === 'diving'} depthM={session.liveDepthM} />
