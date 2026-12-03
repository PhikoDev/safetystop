import { describe, expect, it } from 'vitest';
import { DiveSession } from './session.svelte';
import { RULES, SAMPLE_MS } from '#lib/sim/constants.ts';

/** Feeds one sample's worth of real time (0.5 s at 1:6) as 60 fps frames. */
function advanceOneSample(s: DiveSession, depthM: number) {
	for (let i = 0; i < 30; i++) s.update(1 / 60, depthM);
}

/** Sessions in tests skip asset loading. */
function ready(s: DiveSession) {
	s.assetsReady = true;
	return s;
}

describe('DiveSession', () => {
	it('ignores frames until the dive starts, and while paused', () => {
		const s = ready(new DiveSession(1));
		s.update(1, 10);
		expect(s.dive.tMs).toBe(0);
		s.start();
		s.pause();
		s.update(1, 10);
		expect(s.samplesCm).toHaveLength(1);
	});

	it('turns variable frames into fixed samples', () => {
		const s = ready(new DiveSession(1));
		s.start();
		// 60 frames of 1/60 s = 1 real s = 6 game s = 2 samples
		for (let i = 0; i < 60; i++) s.update(1 / 60, 12.345);
		expect(s.samplesCm).toEqual([300, 1235, 1235]);
		expect(s.dive.tMs).toBe(2 * SAMPLE_MS);
	});

	it('clamps long frames so a background tab does not fast-forward', () => {
		const s = ready(new DiveSession(1));
		s.start();
		s.update(30, 10);
		expect(s.dive.tMs).toBeLessThanOrEqual(SAMPLE_MS);
	});

	it('ends when the diver surfaces', () => {
		const s = ready(new DiveSession(1));
		s.start();
		advanceOneSample(s, 0.2);
		expect(s.status).toBe('ended');
		expect(s.dive.endReason).toBe('surfaced');
		advanceOneSample(s, 5);
		expect(s.samplesCm).toHaveLength(2);
	});
});

describe('DiveSession photos', () => {
	const subject = {
		instanceId: 'manta-0',
		speciesId: 'reef-manta-ray',
		distanceCm: 300,
		centerOffsetPermille: 0,
		state: 'calm' as const
	};

	it('logs photos with game time and enforces the strobe recycle, misses included', () => {
		const s = ready(new DiveSession(1));
		s.start();
		advanceOneSample(s, 10);
		const miss = s.takePhoto(null, 'thumb');
		expect(miss?.event).toBeNull();
		expect(s.takePhoto(subject, 'thumb')).toBeNull(); // still recycling
		advanceOneSample(s, 10);
		advanceOneSample(s, 10);
		const hit = s.takePhoto(subject, 'thumb');
		expect(hit?.grade.points).toBe(150);
		expect(s.photos).toHaveLength(1);
		expect(s.photos[0].tMs).toBe(hit?.tMs);
		expect(s.shots).toHaveLength(2);
		expect(s.score.total).toBe(150);
	});

	it('holds one roll of film: every press uses a shot, and the last one empties it', () => {
		const s = ready(new DiveSession(1));
		s.start();
		for (let i = 0; i < RULES.photo.maxShots; i++) {
			expect(s.takePhoto(i % 2 ? subject : null, 'thumb'), `shot ${i + 1}`).not.toBeNull();
			advanceOneSample(s, 10);
			advanceOneSample(s, 10);
		}
		expect(s.shotsLeft).toBe(0);
		expect(s.canShoot()).toBe(false);
		expect(s.takePhoto(subject, 'thumb')).toBeNull();
		expect(s.photos).toHaveLength(RULES.photo.maxShots / 2);
	});

	it('cannot shoot before the dive starts', () => {
		expect(ready(new DiveSession(1)).takePhoto(subject, 'thumb')).toBeNull();
	});

	it('does not start before the reef has loaded', () => {
		const s = new DiveSession(1);
		s.start();
		expect(s.status).toBe('ready');
		s.assetsReady = true;
		s.start();
		expect(s.status).toBe('diving');
	});
});
