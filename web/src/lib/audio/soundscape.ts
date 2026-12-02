/**
 * The dive's sound, synthesised with the Web Audio API (no audio files):
 * - ambience: low-passed brown noise, the rumble of being underwater;
 * - breathing: a soft regulator hiss on the inhale, the exhaust burble on the exhale;
 * - camera: shutter click and strobe recharge whine;
 * - dive computer: beeps for ascent warnings, chimes for the safety stop;
 * - the stop itself: the rumble ducks and a soft pad fades in, a calm moment.
 *
 * Browsers only allow audio after a user gesture, so `resume()` is called from one.
 */

const BREATH_SECONDS = 4.5;

export class Soundscape {
	readonly #ctx: AudioContext;
	readonly #master: GainNode;
	readonly #ambience: GainNode;
	readonly #pad: GainNode;
	readonly #noise: AudioBuffer;
	#muted = false;
	#breathTimer: ReturnType<typeof setInterval> | null = null;
	#warningTimer: ReturnType<typeof setInterval> | null = null;

	constructor() {
		this.#ctx = new AudioContext();
		this.#master = this.#gain(0.7, this.#ctx.destination);
		this.#noise = this.#brownNoise(4);

		// Ambience: brown noise through a low-pass whose cutoff wanders slowly.
		this.#ambience = this.#gain(0.0, this.#master);
		const rumble = this.#ctx.createBufferSource();
		rumble.buffer = this.#noise;
		rumble.loop = true;
		const lowpass = this.#ctx.createBiquadFilter();
		lowpass.type = 'lowpass';
		lowpass.frequency.value = 320;
		const wander = this.#ctx.createOscillator();
		wander.frequency.value = 0.07;
		const wanderDepth = this.#gain(120);
		wander.connect(wanderDepth).connect(lowpass.frequency);
		rumble.connect(lowpass).connect(this.#ambience);
		rumble.start();
		wander.start();

		// Safety-stop pad: two detuned triangles a fifth apart, softly filtered.
		this.#pad = this.#gain(0, this.#master);
		const padFilter = this.#ctx.createBiquadFilter();
		padFilter.type = 'lowpass';
		padFilter.frequency.value = 900;
		padFilter.connect(this.#pad);
		for (const [freq, detune] of [
			[220, -6],
			[220, 7],
			[329.6, 3]
		]) {
			const o = this.#ctx.createOscillator();
			o.type = 'triangle';
			o.frequency.value = freq;
			o.detune.value = detune;
			o.connect(this.#gain(0.08, padFilter));
			o.start();
		}
	}

	/** Call from a user gesture (click/tap): browsers keep audio suspended until then. */
	async resume() {
		if (this.#ctx.state !== 'running') await this.#ctx.resume();
	}

	get muted() {
		return this.#muted;
	}

	setMuted(muted: boolean) {
		this.#muted = muted;
		this.#ramp(this.#master.gain, muted ? 0 : 0.7, 0.2);
	}

	/** Diving: ambience up and breathing on; anything else: quiet. */
	setDiving(diving: boolean) {
		this.#ramp(this.#ambience.gain, diving ? 0.55 : 0.12, 1.5);
		if (diving && !this.#breathTimer) {
			this.#breathe();
			this.#breathTimer = setInterval(() => this.#breathe(), BREATH_SECONDS * 1000);
		} else if (!diving && this.#breathTimer) {
			clearInterval(this.#breathTimer);
			this.#breathTimer = null;
		}
	}

	/** During the safety stop the reef goes quiet and the pad swells in. */
	setStopActive(active: boolean) {
		this.#ramp(this.#pad.gain, active ? 0.9 : 0, active ? 4 : 2);
		this.#ramp(this.#ambience.gain, active ? 0.25 : 0.55, 3);
	}

	/** Dive-computer ascent alarm: none, a slow beep (caution) or fast triplets (violation). */
	setAscentLevel(level: 'ok' | 'caution' | 'violation') {
		if (this.#warningTimer) clearInterval(this.#warningTimer);
		this.#warningTimer = null;
		if (level === 'caution') {
			this.#beep(2400, 0.08);
			this.#warningTimer = setInterval(() => this.#beep(2400, 0.08), 1200);
		} else if (level === 'violation') {
			const triplet = () => [0, 0.14, 0.28].forEach((t) => this.#beep(3200, 0.07, t));
			triplet();
			this.#warningTimer = setInterval(triplet, 700);
		}
	}

	/** Rising chime when the stop starts, falling when it completes. */
	chime(kind: 'stopStart' | 'stopDone') {
		const notes = kind === 'stopStart' ? [660, 880] : [880, 660, 990];
		notes.forEach((f, i) => this.#beep(f, 0.35, i * 0.22, 'sine', 0.12));
	}

	shutter() {
		const t = this.#ctx.currentTime;
		// Click: a short burst of high-passed noise.
		const click = this.#ctx.createBufferSource();
		click.buffer = this.#noise;
		const hp = this.#ctx.createBiquadFilter();
		hp.type = 'highpass';
		hp.frequency.value = 2500;
		const g = this.#gain(0, this.#master);
		g.gain.setValueAtTime(0.5, t);
		g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
		click.connect(hp).connect(g);
		click.start(t, Math.random() * 2, 0.08);
		// Strobe recharge: a thin whine rising over the recycle time (1 s real).
		const whine = this.#ctx.createOscillator();
		whine.frequency.setValueAtTime(1800, t + 0.05);
		whine.frequency.exponentialRampToValueAtTime(6500, t + 1);
		const wg = this.#gain(0, this.#master);
		wg.gain.setValueAtTime(0.0001, t);
		wg.gain.exponentialRampToValueAtTime(0.025, t + 0.2);
		wg.gain.exponentialRampToValueAtTime(0.0001, t + 1);
		whine.connect(wg);
		whine.start(t + 0.05);
		whine.stop(t + 1.05);
	}

	dispose() {
		this.setDiving(false);
		this.setAscentLevel('ok');
		void this.#ctx.close();
	}

	/**
	 * One breath through a scuba regulator, timed with the bubble visuals:
	 * - inhale (0–1.4 s): a soft, dark hiss as the demand valve opens, with a faint flutter;
	 * - exhale (from 2 s): the exhaust burble, low noise chopped by an irregular 10–16 Hz
	 *   flutter ("blub-blub"), plus a few soft low bubble pops as it rises.
	 * Every breath varies a little so the loop never sounds mechanical.
	 */
	#breathe() {
		const ctx = this.#ctx;
		const t = ctx.currentTime;
		const vary = (v: number, by: number) => v * (1 + (Math.random() * 2 - 1) * by);

		// Inhale.
		const inLen = vary(1.25, 0.12);
		const hiss = ctx.createBufferSource();
		hiss.buffer = this.#noise;
		const hp = ctx.createBiquadFilter();
		hp.type = 'highpass';
		hp.frequency.value = 500;
		const bp = ctx.createBiquadFilter();
		bp.type = 'bandpass';
		bp.frequency.setValueAtTime(vary(1100, 0.1), t);
		bp.frequency.linearRampToValueAtTime(vary(1500, 0.1), t + inLen);
		bp.Q.value = 0.7;
		const lp = ctx.createBiquadFilter();
		lp.type = 'lowpass';
		lp.frequency.value = 3200;
		const flutter = this.#flutter(t, vary(38, 0.15), 0.25, inLen + 0.2);
		const hg = this.#gain(0, this.#master);
		hg.gain.setValueAtTime(0.0001, t);
		hg.gain.exponentialRampToValueAtTime(0.16, t + 0.3);
		hg.gain.setValueAtTime(0.16, t + inLen - 0.45);
		hg.gain.exponentialRampToValueAtTime(0.0001, t + inLen);
		hiss.connect(hp).connect(bp).connect(lp).connect(flutter).connect(hg);
		hiss.start(t, Math.random() * 2, inLen + 0.1);

		// Exhale: the regulator exhaust.
		const at = t + 2;
		const outLen = vary(1.6, 0.12);
		const rumble = ctx.createBufferSource();
		rumble.buffer = this.#noise;
		const low = ctx.createBiquadFilter();
		low.type = 'lowpass';
		low.frequency.setValueAtTime(vary(520, 0.15), at);
		low.frequency.linearRampToValueAtTime(320, at + outLen);
		low.Q.value = 2.5;
		const burble = this.#flutter(at, vary(13, 0.2), 0.85, outLen + 0.1, true);
		const eg = this.#gain(0, this.#master);
		eg.gain.setValueAtTime(0.0001, at);
		eg.gain.exponentialRampToValueAtTime(0.5, at + 0.12);
		eg.gain.setValueAtTime(0.5, at + outLen * 0.6);
		eg.gain.exponentialRampToValueAtTime(0.0001, at + outLen);
		rumble.connect(low).connect(burble).connect(eg);
		rumble.start(at, Math.random() * 2, outLen + 0.1);

		// A few soft bubble pops on top, low and muffled.
		const popFilter = ctx.createBiquadFilter();
		popFilter.type = 'lowpass';
		popFilter.frequency.value = 900;
		popFilter.connect(this.#master);
		const pops = 5 + Math.floor(Math.random() * 4);
		for (let i = 0; i < pops; i++) {
			const pt = at + 0.1 + Math.random() * outLen * 0.9;
			const f = 140 + Math.random() * 220;
			const o = ctx.createOscillator();
			o.frequency.setValueAtTime(f, pt);
			o.frequency.exponentialRampToValueAtTime(f * 1.6, pt + 0.04);
			const g = this.#gain(0, popFilter);
			g.gain.setValueAtTime(0.0001, pt);
			g.gain.exponentialRampToValueAtTime(0.035, pt + 0.008);
			g.gain.exponentialRampToValueAtTime(0.0001, pt + 0.07);
			o.connect(g);
			o.start(pt);
			o.stop(pt + 0.09);
		}
	}

	/**
	 * Amplitude flutter: a gain node whose level wobbles at `rate` Hz by `depth` (0–1).
	 * `irregular` adds a second, detuned wobble so it bubbles rather than buzzes.
	 */
	#flutter(at: number, rate: number, depth: number, seconds: number, irregular = false) {
		const node = this.#gain(1 - depth / 2);
		const lfos = irregular ? [rate, rate * 1.53] : [rate];
		for (const r of lfos) {
			const o = this.#ctx.createOscillator();
			o.frequency.value = r;
			o.connect(this.#gain(depth / 2 / lfos.length)).connect(node.gain);
			o.start(at);
			o.stop(at + seconds);
		}
		return node;
	}

	#beep(freq: number, duration: number, delay = 0, type: OscillatorType = 'square', level = 0.05) {
		const t = this.#ctx.currentTime + delay;
		const o = this.#ctx.createOscillator();
		o.type = type;
		o.frequency.value = freq;
		const g = this.#gain(0, this.#master);
		g.gain.setValueAtTime(level, t);
		g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
		o.connect(g);
		o.start(t);
		o.stop(t + duration + 0.02);
	}

	#gain(value: number, to?: AudioNode) {
		const g = this.#ctx.createGain();
		g.gain.value = value;
		if (to) g.connect(to);
		return g;
	}

	#ramp(param: AudioParam, value: number, seconds: number) {
		const t = this.#ctx.currentTime;
		param.cancelScheduledValues(t);
		param.setValueAtTime(param.value, t);
		param.linearRampToValueAtTime(value, t + seconds);
	}

	/** Brown noise: integrated white noise, heavy on the lows like water. */
	#brownNoise(seconds: number) {
		const buffer = this.#ctx.createBuffer(1, this.#ctx.sampleRate * seconds, this.#ctx.sampleRate);
		const data = buffer.getChannelData(0);
		let last = 0;
		for (let i = 0; i < data.length; i++) {
			last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
			data[i] = last * 3.5;
		}
		return buffer;
	}
}
