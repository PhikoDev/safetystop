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
          has reached bonusAfterStopElapsedMs; one pass of eagleRayPassMs (no PRNG draw)
for r in spawns.residents, for i in 0 until r.count:
          {r.prefix}-{i}  r.speciesId, always present      (no PRNG draw)
shark-0:  first = sharkFirstPassMinMs + pick(sharkFirstPassSlots) * sharkSlotMs
          passes = 1 + pick(sharkMaxPasses)
          windows[k] = [first + k * sharkPassIntervalMs, that + sharkPassDurationMs]
```

Residents are the reef's regulars (butterflyfish, groupers, morays, clams, ...): always
there, so only their instance id and species are checked. New entries are only ever
appended, and new PRNG draws come after the existing ones, so older instances keep their
species and windows when the table grows.

Every dive starts at `validation.startDepthCm`.

Fixture: `fixtures/spawns/tables.json`.

## Daily challenge

Everyone diving on the same UTC day gets the same reef:

```
dailySeed(year, month, day) = mulberry32((year * 10000 + month * 100 + day) XOR daily.seedXor).next()  // raw uint32
```

The API accepts a dive as a challenge entry only if its `seed` is the daily seed of the
`challenge` date it names, and that date is today or yesterday in UTC (a dive can start
just before midnight). Fixture: `fixtures/daily/seeds.json`.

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

The camera holds `photo.maxShots` (36) exposures, like a roll of film. Every shutter press
uses one, misses included (the client enforces this), so a dive log never holds more than
`maxShots` photos.

## Dive score

```
photoTotal      = Σ best photoPoints per instance
ascentPenalty   = score.ascentViolationPenalty × ascentViolations
stopAdjustment  = endReason = surfaced and stopCompleted        → +stopCompletedBonus
                  endReason = surfaced and stopRequired (skipped) → −stopSkippedPenalty
                  otherwise                                      → 0
logbookBonus    = endReason = surfaced and not stopSkipped and logbookComplete
                    → logbookCompleteBonus
                      + speedBonusPerGameMinute × max(0, trunc((speedParGameMs − tMs) / 60000))
                  otherwise → 0
quizBonus       = quiz.correctBonus × (answers whose choice = the question's answer)
subtotal        = max(0, photoTotal − ascentPenalty + stopAdjustment + logbookBonus + quizBonus)
total           = endReason = outOfAir ? trunc(subtotal / outOfAirDivisor) : subtotal
outOfAirPenalty = subtotal − total
```

**The reef's logbook.** `reefSpecies(seed)` is the distinct `speciesId`s of the seed's spawn
table, in table order. The logbook is complete when every one of them has an **accepted**
photo worth more than 0 points. Completing it and surfacing (without skipping a required
stop) earns `logbookCompleteBonus`, plus `speedBonusPerGameMinute` for every whole game
minute left before `speedParGameMs`, measured at the final `tMs`: find everything, then
come up early.

While the dive is still running (`endReason = null`) the same formula gives the live score.
Fixture: `fixtures/scoring/cases.json`. Each case gives the `dive` outcome (with `tMs`) and the
`reefSpecies` list it is scored against.

## Safety-stop quiz

During the safety stop the client asks a few multiple-choice questions from
[`quiz.json`](quiz.json): about a species the diver photographed on this dive, or about
diving itself. An answer is `{ tMs, questionId, choice }`, with `choice` the index of the
chosen option; the dive log carries them in `quiz` (in the order given). Each correct
answer adds `quiz.correctBonus` to the score (§ Dive score); a wrong one costs nothing.

- At most `quiz.maxAnswers` answers per dive, each to a different question.
- Answers are given **during the stop**: from the `tMs` of the first replayed state with
  `stopElapsedMs > 0` (the timer started) up to the `tMs` of the first state with
  `stopCompleted`, or the dive's end if the stop never completed. Both ends included.
- A question with a `speciesId` is **earned** by an accepted photo of that species worth
  more than 0 points (§ Photo scoring), taken at or before the answer. Questions without
  one can always be asked.

The answers are in `quiz.json`, so a modified client can always answer correctly; the
checks only make sure it answered the questions a real dive could have asked, when it
could have asked them. The bonus is small by design.

## Diver handles

Players are named `<Adjective><Animal><NN>` (e.g. `SilentGrouper42`) from the lists in
[`handles.json`](handles.json), with `NN` in `10..99`. The client generates and rerolls
them; the server accepts nothing else, so the leaderboard can never show free text.

## Dive-log validation

The client submits a **dive log** when the dive ends:

```jsonc
{
  "rulesVersion": 8,              // constants.json "version" the client was built with
  "seed": 20261201,               // uint32 reef seed
  "handle": "SilentGrouper42",
  "samplesCm": [300, 312, ...],   // every depth sample, starting at t = 0
  "photos": [ /* photo events, log order */ ],
  "quiz": [ { "tMs": 2410500, "questionId": "pressure-10m", "choice": 1 } ],
  "claimed": { "score": 412, "ascentViolations": 0, "airBar": 61.25, "endReason": "surfaced" }
}
```

The server never trusts a number it can derive itself. It **replays** the samples through
`step` and the photos through the scoring rules, then compares the result with `claimed`.
A log is accepted only if it produces no errors. Errors are `{ code, at? }`, where `at` is
the index of the first offending sample or photo. Each code is reported once (first
occurrence). Checks run in this order:

**1. Envelope** (an error here stops validation)

| Code | Rule |
|---|---|
| `rulesVersionMismatch` | `rulesVersion ≠ version` |

**2. Handle** (validation continues)

| Code | Rule |
|---|---|
| `invalidHandle` | not a handle per § Diver handles |

**3. Samples.** Any error here stops validation, since a replay of an impossible profile means nothing.

| Code | Rule |
|---|---|
| `tooFewSamples` | fewer than 2 samples |
| `tooManySamples` | more than `validation.maxSamples` |
| `badStartDepth` | `samplesCm[0] ≠ validation.startDepthCm` (every dive starts at the same point) |
| `depthOutOfRange` | a sample `< 0` or `> validation.maxDepthCm` (deeper than the reef) |
| `impossibleDepthChange` | `abs(samplesCm[i] − samplesCm[i−1]) > validation.maxStepCm` (faster than the diver can swim) |
| `samplesAfterEnd` | the replay ends (surfaced / out of air) before the last sample; `at` = first extra sample |
| `diveNotEnded` | the replay hasn't ended after the last sample |

The first five checks each look at all samples before stopping. The replay only runs if
they all pass.

**4. Photos** (each photo is checked, validation continues). `endMs` is the replayed
dive's final `tMs`.

| Code | Rule |
|---|---|
| `tooManyPhotos` | the photo's index is `≥ photo.maxShots` (more exposures than the roll holds; reported first for that photo) |
| `photoFieldOutOfRange` | `distanceCm` not in `0..validation.maxSubjectDistanceCm` or `centerOffsetPermille` not in `0..1000` |
| `photoOutsideDive` | `tMs < 0` or `tMs > endMs` |
| `strobeNotRecycled` | `tMs − previous.tMs < photo.recycleGameMs` (the client enforces the recycle on every shutter press, so logged photos are always far enough apart; this also rejects photos out of order) |
| `unknownInstance` | `instanceId` is not in the seed's spawn table |
| `speciesMismatch` | `speciesId` differs from the spawn table's species for that instance |
| `creatureNotPresent` | the instance wasn't on the reef at `tMs` (see below) |

Presence, with `tol = validation.presenceToleranceMs` to cover the frame between the
creature leaving and the shutter firing:

- Instances without `windows` or `safetyStopOnly` are always present.
- **Manta:** `start ≤ tMs < end + tol` for one of its windows.
- **Eagle ray:** let `bonusMs` be the `tMs` of the first replayed state with
  `stopElapsedMs ≥ spawns.bonusAfterStopElapsedMs`, and `doneMs` the `tMs` of the first
  state with `stopCompleted` (or `endMs` if none). It is present if `bonusMs` exists and
  `bonusMs ≤ tMs < doneMs + spawns.eagleRayPassMs + tol`. Its single pass starts while the
  stop is still running and lasts `eagleRayPassMs`.

**5. Quiz** (each answer is checked, validation continues). A log without `quiz` has no
answers. Each answer's codes, in this order (§ Safety-stop quiz):

| Code | Rule |
|---|---|
| `tooManyAnswers` | the answer's index is `≥ quiz.maxAnswers` |
| `invalidAnswer` | `questionId` isn't in `quiz.json`, or `choice` isn't an index of its choices |
| `repeatedQuestion` | an earlier answer has the same `questionId` |
| `answerOutsideStop` | `tMs` is outside the stop (or the stop timer never started) |
| `questionNotEarned` | the question has a `speciesId` and no accepted photo of it worth more than 0 points was taken at or before `tMs` (only checked when every photo passed step 4: acceptance depends on them) |

**6. Claims** (validation continues). The client's claims, compared with the replay:

| Code | Rule |
|---|---|
| `ascentViolationsMismatch` | `claimed.ascentViolations ≠ ascentViolations` (e.g. a fast ascent hidden from the score) |
| `airMismatch` | `abs(claimed.airBar − airBar) > validation.airToleranceBar` (air use that doesn't match the depth) |
| `endReasonMismatch` | `claimed.endReason ≠ endReason` |
| `scoreMismatch` | `claimed.score ≠ total` of § Dive score over the submitted photos and quiz answers (only checked when every photo and answer passed steps 4 and 5) |

Steps 4, 5 and 6 always all run, so a tampered log reports every inconsistency at once.
The result of a valid log is the server's score breakdown. It is the score that goes on
the leaderboard.

Fixture: `fixtures/validation/cases.json`, a valid base log and one mutation per rule.
Each case gives the expected `errors` and, where the replay completed, the `total`.

**Limits of the check.** A client is free to submit a fabricated log that obeys every
rule. Validation makes cheating *expensive*: the fake profile has to be physically
swimmable, every photo has to name a creature that existed at that moment, and the score
has to follow from both. It cannot prove that a human played.
