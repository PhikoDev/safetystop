# Safety Stop — rules spec

This document is the contract between the TypeScript client (`web/src/lib/sim`) and the
C# server (`api/src/SafetyStop.Domain`). Both implementations must produce **identical**
results for every fixture in `spec/fixtures/`. Change a rule here first, then update
`constants.json`, the fixtures, and both implementations in the same commit.

All numbers below refer to keys in [`constants.json`](constants.json).

## Conventions

- **Units:** metres, bar, litres, game-milliseconds. 1 world unit = 1 m; the surface is `y = 0`,
  depth = `-y`.
- **Game time:** 1 real second = `time.gameSecondsPerRealSecond` (6) game seconds.
  A 3-minute safety stop therefore takes 30 real seconds. All rates in this spec are per
  **game** minute, which makes real-world limits (e.g. 18 m/min) directly usable.
- **Integers at boundaries:** sample timestamps are integer game-ms, depths are integer
  centimetres, scores are integers. Floating-point values (air, rates) are IEEE-754 doubles
  computed with the exact operation order given here, so both languages agree bit-for-bit.
- **Integer division / interpolation** truncates toward zero (JS `Math.trunc`, C# `/` on ints).

## PRNG

`mulberry32` over uint32 state. Both sides expose the raw uint32 stream (fixtures compare
integers) and `next() / 2^32` as a double in `[0, 1)`.
Fixture: `fixtures/prng/mulberry32.json`.

## Dive model

The dive is a **pure state machine stepped once per sample**. The client samples the diver's
depth every `time.sampleIntervalGameMs` (3000 game-ms = 0.5 real s) and feeds it to `step`.
The server replays the same `step` over the submitted samples. Rendering, input and
interpolation for display are client-only and never affect the model.

### State

| Field | Type | Initial |
|---|---|---|
| `tMs` | int, game-ms since dive start | `0` |
| `depthCm` | int, last sampled depth | the first sample |
| `recentDepthsCm` | int[], last `ascent.windowSamples + 1` samples, newest last | `[first]` |
| `airBar` | double | `air.startBar` |
| `maxDepthCm` | int | the first sample |
| `ascentRate` | double, m/min, positive = ascending | `0` |
| `ascentLevel` | `ok` \| `caution` \| `violation` | `ok` |
| `ascentViolations` | int | `0` |
| `stopRequired` | bool | `false` |
| `stopElapsedMs` | int | `0` |
| `stopCompleted` | bool | `false` |
| `endReason` | `null` \| `surfaced` \| `outOfAir` | `null` |

### `step(state, depthCm)`

Stepping an ended dive is an error. Otherwise, in this order:

1. **Time.** `dt = sampleIntervalGameMs`; `tMs += dt`.
2. **Air.** Mean depth over the interval, then ambient pressure, then consumption
   (trapezoid rule):
   ```
   meanDepthM = (prevDepthCm + depthCm) / 200
   pressureBar = surfaceBar + barPerMetre * meanDepthM
   usedBar = (sacLitresPerMinute / cylinderLitres) * pressureBar * (dt / 60000)
   airBar = airBar - usedBar
   ```
3. **Depth bookkeeping.** `depthCm = depthCm`; append to `recentDepthsCm` (keep the newest
   `windowSamples + 1`); `maxDepthCm = max(maxDepthCm, depthCm)`.
4. **Ascent rate** over the window `n = len(recentDepthsCm) - 1` (0 on the first sample):
   ```
   ascentRate = (oldest - newest) / 100 / (n * dt / 60000)      // m/min; 0 if n = 0
   ```
   `ascentLevel` = `violation` if `ascentRate > violationMetresPerMinute`, else `caution` if
   `> cautionMetresPerMinute`, else `ok`. Entering `violation` from another level increments
   `ascentViolations` (a sustained fast ascent counts once).
5. **Safety stop.** If `maxDepthCm >= requiredAfterMaxDepthCm`, `stopRequired = true`.
   If required and not completed and `minDepthCm <= depthCm <= maxDepthCm`:
   `stopElapsedMs += dt`; if `stopElapsedMs >= requiredGameMs`, `stopCompleted = true`.
   Time outside the band pauses the timer; it never resets.
6. **End.** If `airBar <= 0`: `airBar = 0`, `endReason = outOfAir`. Otherwise if
   `depthCm <= surfacedAtDepthCm`: `endReason = surfaced`.

Derived: `stopSkipped = endReason = surfaced && stopRequired && !stopCompleted`.

Fixtures: `fixtures/dive/*.json`. Each case gives a depth **profile** as segments that both
test suites expand into samples:

```jsonc
{ "start": 200, "segments": [ { "to": 1500, "samples": 10 }, { "hold": 20 } ] }
```

- `start`: first sample (depth cm).
- `{ "to": d, "samples": n }`: n samples, linear from the previous depth to `d`;
  sample `i` (1..n) = `prev + trunc((d - prev) * i / n)`.
- `{ "hold": n }`: n samples at the previous depth.

A case may set `initialAirBar` (default `air.startBar`). Expectations give `airBar`
(compared within `1e-9`) and every other state field exactly, plus the derived `stopSkipped`.

## Species

[`species.json`](species.json) is the catalog: id, names, rarity, `points`, depth band and a
field-guide fact. Ids are stable; scoring and the spawn table refer to them.

## Spawn table

Which creature instances exist on a reef, derived only from the seed so the server can check
that a photographed instance existed. **Where** creatures swim is client-only and not part of
the contract. All randomness comes from one PRNG, consumed in exactly this order:

```
rng = mulberry32((seed XOR spawns.seedXor) as uint32)
pick(n) = floor(rng() * n)

for i in 0 until spawns.schools:            school-{i}   species = schoolSpecies[pick(len)]
turtle-0: species = rng() < hawksbillChance ? hawksbill-turtle : green-sea-turtle
for i in 0 until spawns.octopuses:          octopus-{i}  day-octopus     (no PRNG draw)
manta-0:  first = mantaFirstPassMinMs + pick(mantaFirstPassSlots) * mantaSlotMs
          passes = 1 + pick(mantaMaxPasses)
          windows[k] = [first + k * mantaPassIntervalMs, that + mantaPassDurationMs]
eagle-ray-0: spotted-eagle-ray, appears only during the safety stop, once the stop timer
          has reached bonusAfterStopElapsedMs (no PRNG draw)
```

Fixture: `fixtures/spawns/tables.json`.

## Photo scoring

A photo event is `{ tMs, instanceId, speciesId, distanceCm, centerOffsetPermille, state }`.
`centerOffsetPermille` is `round(1000 × max(|ndcX|, |ndcY|))` of the subject in the frame
(0 = dead centre, 1000 = frame edge); `state` is `calm`, `fleeing` or `hidden`.

```
photoPoints(e):
  if e.state != calm: 0                               // fleeing or hidden never counts
  d = e.distanceCm
  distPct  = d < tooCloseCm  ? tooClosePct
           : d <= idealMaxCm ? 100
           : d <= maxCm      ? 100 - trunc((d - idealMaxCm) * (100 - farMinPct) / (maxCm - idealMaxCm))
           : 0
  o = e.centerOffsetPermille
  framePct = o <= centeredPermille ? 100 : o <= goodFramingPermille ? goodFramingPct : poorFramingPct
  trunc(species.points * distPct * framePct / 10000)
```

Photos are processed in log order. A photo taken less than `photo.recycleGameMs` after the
previous **accepted** photo is ignored (the strobe is recycling). Only the best photo of each
instance counts.

## Dive score

```
photoTotal      = Σ best photoPoints per instance
ascentPenalty   = score.ascentViolationPenalty × ascentViolations
stopAdjustment  = endReason = surfaced and stopCompleted        → +stopCompletedBonus
                  endReason = surfaced and stopRequired (skipped) → −stopSkippedPenalty
                  otherwise                                      → 0
subtotal        = max(0, photoTotal − ascentPenalty + stopAdjustment)
total           = endReason = outOfAir ? trunc(subtotal / outOfAirDivisor) : subtotal
outOfAirPenalty = subtotal − total
```

While the dive is still running (`endReason = null`) the same formula gives the live score.
Fixture: `fixtures/scoring/cases.json`.

## Dive-log validation  *(Phase 4)*
