<script lang="ts">
	import type { DiveSession } from '#lib/game/session.svelte.ts';

	interface Props {
		session: DiveSession;
	}

	let { session }: Props = $props();

	/**
	 * Phone controls: a floating joystick on the left thumb, drag-to-look on the right,
	 * and big buttons for the shutter, rising and sinking. Writes into `session.touch`,
	 * which the diver controller polls each frame next to the keyboard.
	 */
	const STICK_RADIUS = 56;
	const LOOK_SENSITIVITY = 0.0055;

	let stick = $state<{ id: number; x: number; y: number; dx: number; dy: number } | null>(null);
	let look: { id: number; x: number; y: number } | null = null;
	let careful = $state(false);

	function onStickDown(e: PointerEvent) {
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
		stick = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
	}
	function onStickMove(e: PointerEvent) {
		if (!stick || e.pointerId !== stick.id) return;
		let dx = e.clientX - stick.x;
		let dy = e.clientY - stick.y;
		const len = Math.hypot(dx, dy);
		if (len > STICK_RADIUS) {
			dx *= STICK_RADIUS / len;
			dy *= STICK_RADIUS / len;
		}
		stick = { ...stick, dx, dy };
		session.touch.moveX = dx / STICK_RADIUS;
		session.touch.moveY = -dy / STICK_RADIUS;
	}
	function onStickUp(e: PointerEvent) {
		if (stick && e.pointerId === stick.id) {
			stick = null;
			session.touch.moveX = 0;
			session.touch.moveY = 0;
		}
	}

	function onLookDown(e: PointerEvent) {
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
		look = { id: e.pointerId, x: e.clientX, y: e.clientY };
	}
	function onLookMove(e: PointerEvent) {
		if (!look || e.pointerId !== look.id) return;
		const d = session.diver;
		d.yaw -= (e.clientX - look.x) * LOOK_SENSITIVITY;
		d.pitch = Math.max(-1.45, Math.min(1.45, d.pitch - (e.clientY - look.y) * LOOK_SENSITIVITY));
		look = { ...look, x: e.clientX, y: e.clientY };
	}
	function onLookUp(e: PointerEvent) {
		if (look && e.pointerId === look.id) look = null;
	}

	const hold = (trim: number) => ({
		onpointerdown: (e: PointerEvent) => {
			(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
			session.touch.trim = trim;
		},
		onpointerup: () => (session.touch.trim = 0),
		onpointercancel: () => (session.touch.trim = 0)
	});

	function toggleCareful() {
		careful = !careful;
		session.touch.careful = careful;
	}
</script>

<div class="touch">
	<div
		class="look"
		role="presentation"
		onpointerdown={onLookDown}
		onpointermove={onLookMove}
		onpointerup={onLookUp}
		onpointercancel={onLookUp}
	></div>
	<div
		class="stick-zone"
		role="presentation"
		onpointerdown={onStickDown}
		onpointermove={onStickMove}
		onpointerup={onStickUp}
		onpointercancel={onStickUp}
	>
		{#if stick}
			<div class="base" style:left="{stick.x}px" style:top="{stick.y}px">
				<div class="knob" style:transform="translate({stick.dx}px, {stick.dy}px)"></div>
			</div>
		{:else}
			<span class="hint">swim</span>
		{/if}
	</div>

	<div class="buttons">
		<button type="button" class="round" aria-label="Rise" {...hold(1)}>▲</button>
		<button type="button" class="round" aria-label="Sink" {...hold(-1)}>▼</button>
		<button
			type="button"
			class="round shutter"
			aria-label="Take photo"
			onpointerdown={() => session.shutterRequests++}
		></button>
	</div>
	<div class="top">
		<button type="button" class="pill" class:on={careful} onclick={toggleCareful}>slow</button>
		<button type="button" class="pill" aria-label="Pause" onclick={() => session.pause()}>
			❚❚
		</button>
	</div>
</div>

<style>
	.touch {
		position: absolute;
		inset: 0;
		touch-action: none;
		user-select: none;
		-webkit-user-select: none;
	}
	.look {
		position: absolute;
		inset: 0;
	}
	.stick-zone {
		position: absolute;
		left: 0;
		bottom: 0;
		width: 42%;
		height: 55%;
	}
	.hint {
		position: absolute;
		left: 2.2rem;
		bottom: 9rem;
		padding: 0.4rem 0.8rem;
		border: 1px dashed rgb(230 251 255 / 0.35);
		border-radius: 999px;
		color: rgb(230 251 255 / 0.55);
		font:
			500 0.8rem system-ui,
			sans-serif;
	}
	.base {
		position: fixed;
		width: 112px;
		height: 112px;
		margin: -56px 0 0 -56px;
		border-radius: 50%;
		background: rgb(4 20 28 / 0.35);
		border: 1px solid rgb(230 251 255 / 0.35);
	}
	.knob {
		position: absolute;
		left: 32px;
		top: 32px;
		width: 48px;
		height: 48px;
		border-radius: 50%;
		background: rgb(230 251 255 / 0.75);
	}
	.buttons {
		position: absolute;
		right: max(1rem, env(safe-area-inset-right));
		bottom: max(1rem, env(safe-area-inset-bottom));
		display: grid;
		grid-template-columns: auto auto;
		grid-template-rows: auto auto;
		gap: 0.6rem;
		align-items: end;
	}
	.round {
		width: 3.2rem;
		height: 3.2rem;
		border-radius: 50%;
		border: 1px solid rgb(230 251 255 / 0.4);
		background: rgb(4 20 28 / 0.45);
		color: #e6fbff;
		font-size: 1.1rem;
		touch-action: none;
	}
	.shutter {
		grid-column: 2;
		grid-row: 1 / span 2;
		width: 4.6rem;
		height: 4.6rem;
		background: radial-gradient(circle, #e6fbff 0 52%, rgb(4 20 28 / 0.45) 54%);
		border: 3px solid #e6fbff;
	}
	.top {
		position: absolute;
		top: max(0.75rem, env(safe-area-inset-top));
		left: max(0.75rem, env(safe-area-inset-left));
		display: flex;
		gap: 0.5rem;
	}
	.pill {
		padding: 0.35rem 0.9rem;
		border-radius: 999px;
		border: 1px solid rgb(230 251 255 / 0.4);
		background: rgb(4 20 28 / 0.45);
		color: #e6fbff;
		font:
			600 0.8rem system-ui,
			sans-serif;
	}
	.pill.on {
		background: #5eead4;
		color: #053241;
	}
</style>
