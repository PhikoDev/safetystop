import { describe, expect, it } from 'vitest';
import { PerspectiveCamera, Vector3 } from 'three';
import { mulberry32 } from '#lib/sim/prng.ts';
import { RULES } from '#lib/sim/constants.ts';
import { Octopus } from './octopus';
import { School } from './school';
import { Ray, SHARK_BITE_M, SHARK_WARN_M, sharkThreat } from './ray';
import { createCreatures } from './world';
import { evaluateShot } from './photo';
import { Resident } from './resident';
import { spawnTable } from '#lib/sim/spawns.ts';
import type { WorldContext } from './types';

function ctx(over: Partial<WorldContext> = {}): WorldContext {
	return {
		diverPosition: new Vector3(0, -5, 10),
		diverVelocity: new Vector3(),
		gameMs: 0,
		stopActive: false,
		stopElapsedMs: 0,
		time: 0,
		...over
	};
}

/** Diver 4 m away from the origin along +z, swimming toward it at `speed` m/s. */
function approaching(speed: number) {
	return ctx({ diverPosition: new Vector3(0, -5, 4), diverVelocity: new Vector3(0, 0, -speed) });
}

describe('octopus', () => {
	const make = () =>
		new Octopus('octopus-0', 'day-octopus', new Vector3(0, -5, 0), new Vector3(0, 0, 1), '#555');

	it('stays out for a slow, patient approach', () => {
		const o = make();
		for (let i = 0; i < 60; i++) o.update(1 / 60, approaching(0.6));
		expect(o.state).toBe('calm');
	});

	it('hides when the diver rushes in, then re-emerges once left alone', () => {
		const o = make();
		o.update(1 / 60, approaching(1.6));
		expect(o.state).toBe('hidden');
		const away = ctx({ diverPosition: new Vector3(0, -5, 20) });
		for (let i = 0; i < 60 * 9; i++) o.update(1 / 60, away);
		expect(o.state).toBe('calm');
	});

	it('ignores fast swimmers who are not coming toward it', () => {
		const o = make();
		const passing = ctx({
			diverPosition: new Vector3(0, -5, 4),
			diverVelocity: new Vector3(2, 0, 0)
		});
		o.update(1 / 60, passing);
		expect(o.state).toBe('calm');
	});
});

describe('school', () => {
	it('scatters when charged and settles again', () => {
		const s = new School('school-0', 'bigeye-trevally', 1, new Vector3(0, -8, 0), mulberry32(1));
		// At t = 0 the wander path puts the school centre at home + (0, 0, 7).
		const charge = ctx({
			diverPosition: new Vector3(0, -8, 11),
			diverVelocity: new Vector3(0, 0, -3)
		});
		s.update(1 / 60, charge);
		expect(s.state).toBe('fleeing');
		const away = ctx({ diverPosition: new Vector3(0, -8, 40), time: 1 });
		for (let i = 0; i < 60 * 6; i++) s.update(1 / 60, away);
		expect(s.state).toBe('calm');
	});
});

describe('rays', () => {
	it('the manta only shows up inside its spawn windows', () => {
		const m = new Ray('manta-0', 'reef-manta-ray', 'manta', [[120_000, 360_000]], mulberry32(3));
		m.update(1 / 60, ctx({ gameMs: 100_000 }));
		expect(m.present).toBe(false);
		m.update(1 / 60, ctx({ gameMs: 130_000 }));
		expect(m.present).toBe(true);
		m.update(1 / 60, ctx({ gameMs: 370_000 }));
		expect(m.present).toBe(false);
	});

	it('the eagle ray waits for the safety stop, and passes only once', () => {
		const r = new Ray('eagle-ray-0', 'spotted-eagle-ray', 'eagleRay', [], mulberry32(4));
		const bonusAt = RULES.spawns.bonusAfterStopElapsedMs;
		r.update(1 / 60, ctx({ gameMs: 500_000, stopActive: false, stopElapsedMs: bonusAt }));
		expect(r.present).toBe(false);
		r.update(1 / 60, ctx({ gameMs: 500_000, stopActive: true, stopElapsedMs: bonusAt - 3000 }));
		expect(r.present).toBe(false);
		r.update(1 / 60, ctx({ gameMs: 500_000, stopActive: true, stopElapsedMs: bonusAt }));
		expect(r.present).toBe(true);
		r.update(1 / 60, ctx({ gameMs: 700_000, stopActive: true, stopElapsedMs: bonusAt }));
		expect(r.present).toBe(false);
		r.update(1 / 60, ctx({ gameMs: 701_000, stopActive: true, stopElapsedMs: bonusAt }));
		expect(r.present).toBe(false);
	});
});

describe('evaluateShot', () => {
	function cameraAt(position: Vector3, lookAt: Vector3) {
		const cam = new PerspectiveCamera(70, 16 / 9, 0.05, 200);
		cam.position.copy(position);
		cam.lookAt(lookAt);
		return cam;
	}

	it('credits the centred subject with distance and framing', () => {
		const o = new Octopus(
			'octopus-0',
			'day-octopus',
			new Vector3(0, -5.3, 0),
			new Vector3(),
			'#555'
		);
		const shot = evaluateShot(cameraAt(new Vector3(0, -5, 3), new Vector3(0, -5, 0)), [o]);
		expect(shot?.creature.id).toBe('octopus-0');
		expect(shot?.distanceCm).toBe(300);
		expect(shot?.centerOffsetPermille).toBeLessThan(50);
		expect(shot?.grade.points).toBe(60);
	});

	it('ignores subjects behind the camera or out of range', () => {
		const o = new Octopus(
			'octopus-0',
			'day-octopus',
			new Vector3(0, -5.3, 0),
			new Vector3(),
			'#555'
		);
		expect(evaluateShot(cameraAt(new Vector3(0, -5, 3), new Vector3(0, -5, 10)), [o])).toBeNull();
		expect(evaluateShot(cameraAt(new Vector3(0, -5, 30), new Vector3(0, -5, 0)), [o])).toBeNull();
	});

	it('cannot see through a coral head, but an octopus against its own rock is fine', () => {
		const o = new Octopus(
			'octopus-0',
			'day-octopus',
			new Vector3(0, -5.3, 0),
			new Vector3(),
			'#555'
		);
		const cam = cameraAt(new Vector3(0, -5, 4), new Vector3(0, -5, 0));
		const between = { x: 0, y: -5.1, z: 2, radius: 1 };
		const behind = { x: 0, y: -5.3, z: -1, radius: 1.3 };
		expect(evaluateShot(cam, [o], [between])).toBeNull();
		expect(evaluateShot(cam, [o], [behind])?.creature.id).toBe('octopus-0');
		const beside = { x: 3, y: -5, z: 2, radius: 1 };
		expect(evaluateShot(cam, [o], [beside])?.creature.id).toBe('octopus-0');
	});
});

describe('createCreatures', () => {
	it('builds one creature per spawn-table entry, deterministically', () => {
		const a = createCreatures(20261201);
		expect(a.map((c) => c.id)).toEqual(spawnTable(20261201).map((e) => e.id));
		expect(a.find((c) => c.id === 'shark-0')?.kind).toBe('shark');
		expect(a.find((c) => c.id === 'moray-1')?.kind).toBe('resident');
		const b = createCreatures(20261201);
		expect(a[3].subjects()[0]).toEqual(b[3].subjects()[0]);
	});
});

describe('Resident', () => {
	const spot = { x: 0, y: -10, z: 0, rotY: 0 };

	it('a grouper flees when charged, then calms down and drifts home', () => {
		const g = new Resident('grouper-0', 'brown-marbled-grouper', 'grouper', spot, 0);
		const charge = ctx({
			diverPosition: new Vector3(0, -10, 3),
			diverVelocity: new Vector3(0, 0, -2.5)
		});
		g.update(1 / 60, charge);
		expect(g.state).toBe('fleeing');
		for (let i = 0; i < 60 * 8; i++)
			g.update(1 / 60, ctx({ diverPosition: new Vector3(0, -10, 30) }));
		expect(g.state).toBe('calm');
	});

	it('a moray retreats when rushed instead of swimming off', () => {
		const m = new Resident('moray-0', 'giant-moray', 'moray', spot, 0);
		m.update(
			1 / 60,
			ctx({ diverPosition: new Vector3(0, -10, 2), diverVelocity: new Vector3(0, 0, -1.5) })
		);
		expect(m.state).toBe('hidden');
		for (let i = 0; i < 30; i++) m.update(1 / 60, ctx({ diverPosition: new Vector3(0, -10, 2) }));
		expect(m.hideAmount).toBeGreaterThan(0.5);
	});

	it('anemones and sea stars never react', () => {
		const a = new Resident('anemone-0', 'magnificent-sea-anemone', 'anemone', spot, 0);
		a.update(
			1 / 60,
			ctx({ diverPosition: new Vector3(0, -10, 0.5), diverVelocity: new Vector3(0, 0, -4) })
		);
		expect(a.state).toBe('calm');
	});
});

describe('shark', () => {
	const WINDOW: [number, number] = [60_000, 210_000];

	it('warns inside 4 m and bites inside 1.6 m', () => {
		expect(sharkThreat(Infinity)).toBe('none');
		expect(sharkThreat(SHARK_WARN_M + 0.1)).toBe('none');
		expect(sharkThreat(3)).toBe('warning');
		expect(sharkThreat(SHARK_BITE_M - 0.1)).toBe('bite');
	});

	it('never bites a diver who holds still, even right in its path', () => {
		for (const seed of [1, 2, 3, 4, 5, 6]) {
			for (const ahead of [3, 6, 12]) {
				const shark = new Ray(
					'shark-0',
					'whitetip-reef-shark',
					'shark',
					[WINDOW],
					mulberry32(seed)
				);
				const start = ctx({ gameMs: WINDOW[0] });
				shark.update(1 / 60, start);
				// The diver drops into the shark's course, `ahead` metres in front of it, and waits.
				const diver = shark.position.clone().addScaledVector(shark.heading, ahead);
				let closest = Infinity;
				for (let f = 1; f < 60 * 30; f++) {
					const gameMs = WINDOW[0] + (f / 60) * 6000;
					shark.update(1 / 60, ctx({ gameMs, diverPosition: diver }));
					closest = Math.min(closest, shark.distanceToDiver);
				}
				expect(closest, `seed ${seed}, ${ahead} m ahead`).toBeGreaterThan(SHARK_BITE_M);
			}
		}
	});

	it('passes deeper than the diver but never through the seabed', () => {
		const floor = () => -8;
		const shark = new Ray(
			'shark-0',
			'whitetip-reef-shark',
			'shark',
			[WINDOW],
			mulberry32(5),
			floor
		);
		const diver = new Vector3(0, -3, 10);
		shark.update(1 / 60, ctx({ gameMs: WINDOW[0], diverPosition: diver }));
		expect(shark.position.y).toBeLessThan(-4.5);
		const low = ctx({ gameMs: WINDOW[0] + 5000, diverPosition: new Vector3(0, -7.5, 10) });
		const deep = new Ray('shark-0', 'whitetip-reef-shark', 'shark', [WINDOW], mulberry32(5), floor);
		for (let f = 0; f < 120; f++) deep.update(1 / 60, low);
		expect(deep.position.y).toBeGreaterThanOrEqual(-8 + 1.2);
	});

	it('bites a diver who chases it down', () => {
		const shark = new Ray('shark-0', 'whitetip-reef-shark', 'shark', [WINDOW], mulberry32(9));
		shark.update(1 / 60, ctx({ gameMs: WINDOW[0] }));
		let bitten = false;
		for (let f = 1; f < 60 * 10 && !bitten; f++) {
			// Swimming straight at it, faster than it can swerve.
			const diver = shark.position.clone().addScaledVector(shark.heading, 1);
			shark.update(1 / 60, ctx({ gameMs: WINDOW[0] + f * 100, diverPosition: diver }));
			bitten = sharkThreat(shark.distanceToDiver) === 'bite';
		}
		expect(bitten).toBe(true);
	});
});
