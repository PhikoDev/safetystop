# Safety Stop — rules spec

This document is the contract between the TypeScript client (`web/src/lib/sim`) and the
C# server (`api/src/SafetyStop.Domain`). Both implementations must produce **identical**
results for every fixture in `spec/fixtures/`. Change a rule here first, then update
`constants.json`, the fixtures, and both implementations in the same commit.

## Conventions

- **Units:** metres, bar, game-milliseconds. 1 world unit = 1 m; the surface is `y = 0`, depth = `-y`.
- **Game time:** 1 real second = `time.gameSecondsPerRealSecond` (6) game seconds.
  A 3-minute safety stop therefore takes 30 real seconds.
- **Integers at boundaries:** timestamps are integer game-ms; scores are integers.
  Rounding happens only where this spec says so.

## PRNG

`mulberry32` over uint32 state. Both sides expose the raw uint32 stream (fixtures compare
integers) and `next() / 2^32` as a double in `[0, 1)`.
Fixture: `fixtures/prng/mulberry32.json`.

## Pressure and air  *(Phase 2)*

Ambient pressure `P(d) = surfaceBar + barPerMetre × d`. Air consumption scales with `P`.
Exact integration rule and SAC rate to be specified in Phase 2.

## Ascent rate  *(Phase 2)*

## Safety stop  *(Phase 2)*

Continuous `requiredGameSeconds` within `depthM ± toleranceM` before surfacing.

## Photo scoring  *(Phase 3)*

## Dive-log validation  *(Phase 4)*
