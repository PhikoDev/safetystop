<script lang="ts">
	import { RULES } from '#lib/sim/constants.ts';
	import { diveProfile, type LessonTone } from '#lib/sim/profile.ts';
	import { formatClock } from './format.ts';

	interface Props {
		samplesCm: readonly number[];
		/** Scoring photos: game time and a label for the marker's tooltip. */
		photos?: { tMs: number; label: string }[];
	}

	let { samplesCm, photos = [] }: Props = $props();

	/**
	 * The dive afterwards, like a dive computer's logbook: depth over time (with the stop
	 * band, fast ascents and numbered notes), and air over the same time axis in a second,
	 * smaller chart (two measures, two charts: never two y-axes on one). Hover or use the
	 * arrow keys for the readout at any moment.
	 */
	const profile = $derived(diveProfile(samplesCm));

	// Geometry, in viewBox units.
	const W = 640;
	const L = 40;
	const R = 14;
	const D_TOP = 10;
	const D_H = 170;
	const A_TOP = D_TOP + D_H + 30;
	const A_H = 56;
	const H = A_TOP + A_H + 24;
	const PW = W - L - R;

	const tMax = $derived(Math.max(profile?.final.tMs ?? 1, 1));
	const depthMax = $derived(
		Math.max(10, Math.ceil(((profile?.deepest.depthM ?? 0) + 1.5) / 5) * 5)
	);
	const AIR_MAX = RULES.air.startBar;

	const x = (tMs: number) => L + (tMs / tMax) * PW;
	const yD = (m: number) => D_TOP + (m / depthMax) * D_H;
	const yA = (bar: number) => A_TOP + A_H - (bar / AIR_MAX) * A_H;

	const depthPath = $derived(
		profile
			? profile.points.map((p, i) => `${i ? 'L' : 'M'}${x(p.tMs)} ${yD(p.depthM)}`).join('')
			: ''
	);
	const waterPath = $derived(profile ? `${depthPath}L${x(tMax)} ${D_TOP}L${L} ${D_TOP}Z` : '');
	const airPath = $derived(
		profile
			? profile.points.map((p, i) => `${i ? 'L' : 'M'}${x(p.tMs)} ${yA(p.airBar)}`).join('')
			: ''
	);
	/** The depth line between two times, for overlays (stop spans, fast ascents). */
	const span = (from: number, to: number) =>
		profile!.points
			.filter((p) => p.tMs >= from && p.tMs <= to)
			.map((p, i) => `${i ? 'L' : 'M'}${x(p.tMs)} ${yD(p.depthM)}`)
			.join('');

	const depthAt = (tMs: number) => {
		const pts = profile!.points;
		const i = Math.min(
			pts.length - 1,
			Math.max(0, Math.round(tMs / RULES.time.sampleIntervalGameMs))
		);
		return pts[i].depthM;
	};

	const timeTicks = $derived.by(() => {
		const minutes = tMax / 60000;
		const every = minutes > 40 ? 10 : minutes > 12 ? 5 : minutes > 5 ? 2 : 1;
		const out: number[] = [];
		for (let t = 0; t <= minutes; t += every) out.push(t * 60000);
		return out;
	});
	const depthTicks = $derived(Array.from({ length: depthMax / 5 + 1 }, (_, i) => i * 5));

	const pinned = $derived(profile ? profile.lessons.filter((l) => l.tMs !== undefined) : []);
	/** Pin positions on the depth line; pins that would overlap step up above each other. */
	const pins = $derived.by(() => {
		const out: { cx: number; cy: number }[] = [];
		for (const l of pinned) {
			const cx = x(l.tMs!);
			let cy = yD(depthAt(l.tMs!));
			while (out.some((p) => Math.abs(p.cx - cx) < 19 && Math.abs(p.cy - cy) < 19)) cy -= 20;
			out.push({ cx, cy: Math.max(D_TOP + 9, cy) });
		}
		return out;
	});
	const ICON: Record<LessonTone, string> = { good: '✓', warning: '!', critical: '✕', info: 'i' };

	// Crosshair: nearest sample to the pointer (or the arrow keys).
	let hover = $state<number | null>(null);
	let svg = $state<SVGSVGElement>();
	function onPointer(e: PointerEvent) {
		if (!profile || !svg) return;
		const box = svg.getBoundingClientRect();
		const vx = ((e.clientX - box.left) / box.width) * W;
		const t = ((vx - L) / PW) * tMax;
		const n = profile.points.length - 1;
		hover = Math.min(n, Math.max(0, Math.round((t / tMax) * n)));
	}
	function onKey(e: KeyboardEvent) {
		if (!profile) return;
		const n = profile.points.length - 1;
		const at = hover ?? 0;
		const moves: Record<string, number> = {
			ArrowRight: at + 10,
			ArrowLeft: at - 10,
			Home: 0,
			End: n
		};
		if (!(e.key in moves)) return;
		e.preventDefault();
		hover = Math.min(n, Math.max(0, moves[e.key]));
	}
	const point = $derived(profile && hover !== null ? profile.points[hover] : null);
	const levelText = { ok: '', caution: 'Too quick', violation: 'Far too fast' } as const;
</script>

{#if profile}
	<section class="profile" aria-labelledby="profile-title">
		<header>
			<h3 id="profile-title">Your dive profile</h3>
			<ul class="legend" aria-label="Legend">
				<li><span class="key line"></span>Depth</li>
				<li><span class="key stop"></span>Safety stop</li>
				<li><span class="key warn"></span>Too quick</li>
				<li><span class="key crit"></span>Far too fast</li>
				{#if photos.length}<li><span class="key dot"></span>Photo</li>{/if}
			</ul>
		</header>

		<div class="chart">
			<svg
				bind:this={svg}
				viewBox="0 0 {W} {H}"
				role="slider"
				aria-label="Dive profile: depth and air over time. Deepest {profile.deepest.depthM.toFixed(
					1
				)} m, {Math.round(
					profile.final.airBar
				)} bar left at the end. Use the arrow keys to move through the dive; the notes below describe the key moments."
				aria-valuemin={0}
				aria-valuemax={Math.round(tMax / 1000)}
				aria-valuenow={Math.round((point?.tMs ?? 0) / 1000)}
				aria-valuetext={point
					? `${formatClock(point.tMs)}: ${point.depthM.toFixed(1)} m, ${Math.round(point.airBar)} bar`
					: 'Start of the dive'}
				tabindex="0"
				onpointermove={onPointer}
				onpointerleave={() => (hover = null)}
				onkeydown={onKey}
				onblur={() => (hover = null)}
			>
				<!-- Depth chart -->
				{#each depthTicks as d (d)}
					<line class="grid" x1={L} x2={W - R} y1={yD(d)} y2={yD(d)} />
					<text class="tick" x={L - 6} y={yD(d) + 3.5} text-anchor="end">{d} m</text>
				{/each}
				<rect
					class="band"
					x={L}
					width={PW}
					y={yD(RULES.safetyStop.minDepthCm / 100)}
					height={yD(RULES.safetyStop.maxDepthCm / 100) - yD(RULES.safetyStop.minDepthCm / 100)}
				/>
				<text
					class="band-label"
					x={W - R - 4}
					y={yD(RULES.safetyStop.maxDepthCm / 100) + 11}
					text-anchor="end"
				>
					stop band {RULES.safetyStop.minDepthCm / 100}–{RULES.safetyStop.maxDepthCm / 100} m
				</text>
				<path class="water" d={waterPath} />
				<path class="depth" d={depthPath} />
				{#each profile.stops as s (s.startMs)}
					<path class="stop" d={span(s.startMs, s.endMs)} />
				{/each}
				{#each profile.episodes as e (e.startMs)}
					<path class={e.level === 'violation' ? 'crit' : 'warn'} d={span(e.startMs, e.endMs)} />
				{/each}
				{#each photos as ph (ph.tMs)}
					<circle class="photo" cx={x(ph.tMs)} cy={yD(depthAt(ph.tMs))} r="4">
						<title>{ph.label} at {formatClock(ph.tMs)}</title>
					</circle>
				{/each}
				{#each pinned as l, i (l.id)}
					<g class="pin" data-tone={l.tone} transform="translate({pins[i].cx} {pins[i].cy})">
						<circle r="8.5" />
						<text y="3.6" text-anchor="middle">{i + 1}</text>
					</g>
				{/each}

				<!-- Air chart: same time axis, its own scale -->
				{#each [0, 100, 200] as b (b)}
					<line class="grid" x1={L} x2={W - R} y1={yA(b)} y2={yA(b)} />
					<text class="tick" x={L - 6} y={yA(b) + 3.5} text-anchor="end">{b}</text>
				{/each}
				<line
					class="reserve"
					x1={L}
					x2={W - R}
					y1={yA(RULES.air.reserveBar)}
					y2={yA(RULES.air.reserveBar)}
				/>
				<text class="band-label" x={W - R - 4} y={yA(RULES.air.reserveBar) - 3} text-anchor="end">
					reserve {RULES.air.reserveBar} bar
				</text>
				<text class="axis-title" x={L} y={A_TOP - 8}>Air (bar)</text>
				<path class="air" d={airPath} />

				{#each timeTicks as t (t)}
					<text class="tick" x={x(t)} y={H - 6} text-anchor="middle">{t / 60000} min</text>
				{/each}

				{#if point}
					<line class="cross" x1={x(point.tMs)} x2={x(point.tMs)} y1={D_TOP} y2={A_TOP + A_H} />
					<circle class="hot" cx={x(point.tMs)} cy={yD(point.depthM)} r="4.5" />
					<circle class="hot air-dot" cx={x(point.tMs)} cy={yA(point.airBar)} r="4.5" />
				{/if}
			</svg>

			{#if point}
				<div
					class="tip"
					style:left="{(x(point.tMs) / W) * 100}%"
					class:flip={x(point.tMs) > W * 0.62}
					aria-live="polite"
				>
					<b>{formatClock(point.tMs)}</b>
					<span><i class="k line"></i><b>{point.depthM.toFixed(1)} m</b> depth</span>
					<span><i class="k air"></i><b>{Math.round(point.airBar)} bar</b> air</span>
					{#if point.rate > 0.5}
						<span>
							<b>{point.rate.toFixed(0)} m/min</b> up
							{#if point.level !== 'ok'}
								<em data-level={point.level}>
									{point.level === 'violation' ? '✕' : '!'}
									{levelText[point.level]}
								</em>
							{/if}
						</span>
					{/if}
					{#if point.stopping}<span class="stopping">✓ Stop timer running</span>{/if}
				</div>
			{/if}
		</div>

		<ol class="lessons">
			{#each profile.lessons as l (l.id)}
				{@const n = pinned.indexOf(l)}
				<li data-tone={l.tone}>
					<span class="badge" aria-hidden="true">{n >= 0 ? n + 1 : ICON[l.tone]}</span>
					<div>
						<b>
							<span class="sr">
								{l.tone === 'good'
									? 'Good:'
									: l.tone === 'critical'
										? 'Problem:'
										: l.tone === 'warning'
											? 'Warning:'
											: 'Note:'}
							</span>
							{l.title}
						</b>
						<p>{l.body}</p>
					</div>
				</li>
			{/each}
		</ol>
	</section>
{/if}

<style>
	/* Status colours (good / warning / critical) always come with an icon and a label. */
	.profile {
		--good: #0aac23;
		--warning: #fbb315;
		--critical: #dc3c3d;
		--line: #5eead4;
		--air: #9fd4e6;
		--surface: #06202b;
		width: min(40rem, 100%);
		padding: 1rem 1.1rem 1.1rem;
		border-radius: 16px;
		background: rgb(4 20 28 / 0.72);
		border: 1px solid rgb(143 233 220 / 0.14);
		text-align: left;
	}
	header {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		justify-content: space-between;
		gap: 0.4rem 1rem;
		margin-bottom: 0.4rem;
	}
	h3 {
		margin: 0;
		font-size: 1rem;
	}
	.legend {
		display: flex;
		flex-wrap: wrap;
		gap: 0.3rem 0.8rem;
		margin: 0;
		padding: 0;
		list-style: none;
		color: rgb(230 251 255 / 0.7);
		font-size: 0.75rem;
	}
	.legend li {
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
	}
	.key {
		display: inline-block;
		width: 14px;
		height: 3px;
		border-radius: 2px;
	}
	.key.line {
		background: var(--line);
	}
	.key.stop {
		background: var(--good);
	}
	.key.warn {
		background: var(--warning);
	}
	.key.crit {
		background: var(--critical);
	}
	.key.dot {
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: #e6fbff;
	}

	.chart {
		position: relative;
	}
	svg {
		display: block;
		width: 100%;
		height: auto;
		overflow: visible;
		touch-action: pan-y;
		cursor: crosshair;
	}
	svg:focus-visible {
		outline: 2px solid var(--line);
		outline-offset: 4px;
		border-radius: 6px;
	}
	.grid {
		stroke: rgb(230 251 255 / 0.08);
		stroke-width: 1;
	}
	.tick,
	.band-label,
	.axis-title {
		fill: rgb(230 251 255 / 0.55);
		font:
			10px system-ui,
			sans-serif;
	}
	.axis-title {
		fill: rgb(230 251 255 / 0.7);
	}
	.band {
		fill: rgb(10 172 35 / 0.1);
	}
	.water {
		fill: rgb(94 234 212 / 0.1);
	}
	.depth,
	.air,
	.stop,
	.warn,
	.crit {
		fill: none;
		stroke-width: 2;
		stroke-linejoin: round;
		stroke-linecap: round;
	}
	.depth {
		stroke: var(--line);
	}
	.air {
		stroke: var(--air);
	}
	.stop {
		stroke: var(--good);
		stroke-width: 3;
	}
	.warn {
		stroke: var(--warning);
		stroke-width: 3;
	}
	.crit {
		stroke: var(--critical);
		stroke-width: 3;
	}
	.reserve {
		stroke: rgb(251 179 21 / 0.55);
		stroke-width: 1;
	}
	.photo {
		fill: #e6fbff;
		stroke: var(--surface);
		stroke-width: 2;
	}
	.pin circle {
		fill: #e6fbff;
		stroke: var(--surface);
		stroke-width: 2;
	}
	.pin[data-tone='good'] circle {
		fill: var(--good);
	}
	.pin[data-tone='warning'] circle {
		fill: var(--warning);
	}
	.pin[data-tone='critical'] circle {
		fill: var(--critical);
	}
	.pin text {
		fill: #04161e;
		font:
			700 10px system-ui,
			sans-serif;
	}
	.pin[data-tone='good'] text,
	.pin[data-tone='critical'] text {
		fill: #fff;
	}
	.cross {
		stroke: rgb(230 251 255 / 0.45);
		stroke-width: 1;
	}
	.hot {
		fill: var(--line);
		stroke: var(--surface);
		stroke-width: 2;
	}
	.hot.air-dot {
		fill: var(--air);
	}

	.tip {
		position: absolute;
		top: 0;
		display: grid;
		gap: 0.15rem;
		min-width: 9.5rem;
		margin-left: 10px;
		padding: 0.5rem 0.65rem;
		border-radius: 10px;
		background: rgb(2 12 18 / 0.92);
		border: 1px solid rgb(143 233 220 / 0.2);
		color: rgb(230 251 255 / 0.7);
		font-size: 0.75rem;
		pointer-events: none;
	}
	.tip.flip {
		transform: translateX(calc(-100% - 20px));
	}
	.tip b {
		color: #e6fbff;
	}
	.tip span {
		display: flex;
		align-items: center;
		gap: 0.35rem;
	}
	.k {
		display: inline-block;
		width: 10px;
		height: 2px;
		border-radius: 1px;
	}
	.k.line {
		background: var(--line);
	}
	.k.air {
		background: var(--air);
	}
	.tip em {
		font-style: normal;
		font-weight: 600;
		color: #e6fbff;
	}
	.tip em::before {
		content: '';
		display: inline-block;
		width: 6px;
		height: 6px;
		margin-right: 0.25rem;
		border-radius: 50%;
		background: var(--warning);
	}
	.tip em[data-level='violation']::before {
		background: var(--critical);
	}
	.stopping {
		color: #e6fbff;
	}

	.lessons {
		display: grid;
		gap: 0.7rem;
		margin: 0.8rem 0 0;
		padding: 0;
		list-style: none;
	}
	.lessons li {
		display: flex;
		gap: 0.65rem;
	}
	.badge {
		flex: none;
		display: grid;
		place-items: center;
		width: 1.35rem;
		height: 1.35rem;
		border-radius: 50%;
		background: #e6fbff;
		color: #04161e;
		font-size: 0.72rem;
		font-weight: 700;
	}
	[data-tone='good'] > .badge {
		background: var(--good);
		color: #fff;
	}
	[data-tone='warning'] > .badge {
		background: var(--warning);
	}
	[data-tone='critical'] > .badge {
		background: var(--critical);
		color: #fff;
	}
	.lessons b {
		font-size: 0.9rem;
	}
	.lessons p {
		margin: 0.15rem 0 0;
		color: rgb(230 251 255 / 0.72);
		font-size: 0.84rem;
		line-height: 1.5;
	}
	.sr {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
</style>
