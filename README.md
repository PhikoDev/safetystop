# Safety Stop

> Shoot the reef. Watch your air. Don't skip the stop.

An underwater photo-safari game for the browser. You're a diver over a sunken Greek city
with one cylinder of air: photograph as many animals as you can, the rare ones up close
and centred, surface slowly with a three-minute safety stop on the way up, and find your
way back to the boat.

**[Play it → safetystop.phiko.dev](https://safetystop.phiko.dev)** · today's shared reef:
[`/play`](https://safetystop.phiko.dev/play)

![Looking down the colonnaded avenue through the city gate](docs/media/hero.jpg)

I'm a frontend developer and a PADI Divemaster with 500+ dives. This project combines both,
and it's also where I learned C# and .NET properly: the backend's comments explain each
.NET idea next to its TypeScript equivalent.

|                                                                                                |                                                                                  |
| ---------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| ![A ruined Greek temple on a stepped platform](docs/media/temple.jpg)                          | ![A day octopus beside fallen masonry and Neptune grass](docs/media/octopus.jpg) |
| The temple on the high ground: modelled in code, decayed differently on every reef.            | 19 species, each with its own behaviour. Rush a shy octopus and it hides.        |
| ![The dive boat seen from below through the water surface](docs/media/boat.jpg)                | ![The ribs of an ancient ship among scattered amphorae](docs/media/wreck.jpg)    |
| Follow the anchor line up to the boat; the surface is shaded from the optics (Snell's window). | An ancient merchant wreck with its cargo of amphorae, and a modern one nearby.   |

## What's interesting technically

**One rule set, three implementations, identical results.** Air consumption, ascent
rates, the safety stop, the spawn table and scoring are written down once in
[`spec/RULES.md`](spec/RULES.md). The game (TypeScript) and the API (C#) implement them
independently. A third implementation in [Python](spec/reference/reference.py) generates
the shared test fixtures, so a bug in either product can't quietly become the
"expected" result. Both test suites run the same fixtures, down to bit-identical
floating-point air values.

**Scores can't simply be claimed.** The client submits a compact dive log: one depth
sample per 3 game-seconds, plus every photo. The server replays the whole dive and
rejects anything impossible. That includes depth changes faster than a diver can swim, a
fast ascent hidden from the score, air use that doesn't match the depth, or a manta
photographed outside the minutes it was on the reef. A rejection lists every reason with
a stable code, and the game turns those codes into plain messages for the player.
Validation makes cheating expensive, not impossible, and the [spec](spec/RULES.md#dive-log-validation)
is explicit about that.

**A deterministic world.** A seeded PRNG (mulberry32, bit-identical in all three
languages) decides which animals live on a reef and when the manta and shark pass.
That's how the server can check a photo of `manta-0` at 6:13 game time, and how the
**daily challenge** gives every player the same reef. The spawn table is append-only, so
adding species never changes old reefs.

**Real-time 3D that runs on a phone.**

- **Rendering:** Three.js via Threlte. Thousands of corals are merged into one mesh per
  24 m tile, so the whole reef is a few dozen draw calls. Schools are instanced.
- **Shaders:** caustics, plant sway in the surge, and rippled sand are computed in
  shaders, with no textures to download.
- **Models:** compressed with meshopt from about 28 MB of source glTF to 2.1 MB.
- **Speed:** an adaptive governor lowers the render resolution when the frame rate drops.
- **Phones:** touch controls with a virtual joystick and drag-to-look. Audio is fully
  synthesized with the Web Audio API.

**Dive physics a diver would recognize.** Pressure is 1 bar plus 1 bar per 10 m, and air
use scales with it. The dive computer warns above 9 m/min and counts a violation above
18 m/min. The safety-stop timer _pauses_ outside the 4–6 m band instead of resetting. And
an eagle ray glides past during the stop, because the stop should feel like a moment.

**A field guide you fill in by diving.** Every species you photograph well enough to score
goes into a [field guide](https://safetystop.phiko.dev/guide) with your best shot of it:
size, range, IUCN Red List status, how to recognise it and how a diver approaches it.
Missing species show a hint where to look on the reef, and milestones reward the habits
that make good photos and good divers: get close, centre it, approach calmly, and find the
threatened species. The guide is client-only reading material and never touches a score.

**The .NET side.**

- **API:** ASP.NET Core minimal APIs with typed results, RFC 9457 problem responses,
  built-in rate limiting (proxy-aware behind Fly.io) and generated OpenAPI.
- **Data:** EF Core on PostgreSQL. The species catalog is seeded through migrations, and
  migrations run as a release step rather than at boot.
- **Tests:** xUnit v3. Integration tests run against a real Postgres, one throwaway
  database per test class, in CI too.

## Architecture

```mermaid
flowchart LR
    subgraph Browser
        game["SvelteKit + Threlte game<br/>dive model · scoring (TS)"]
    end
    subgraph Vercel
        static["static app + models"]
    end
    subgraph Fly.io
        api["ASP.NET Core API<br/>replay validator (C#)"]
    end
    db[("Neon Postgres<br/>dives · species")]
    spec["spec/<br/>RULES.md · constants.json<br/>species.json · fixtures"]
    ref["Python reference"]

    static --> game
    game -- "POST /dives (dive log)" --> api
    game -- "GET /leaderboard" --> api
    api --> db
    spec -. "imported at build" .-> game
    spec -. "embedded in the DLL" .-> api
    ref -. "generates fixtures" .-> spec
```

|         |                                                                                              |
| ------- | -------------------------------------------------------------------------------------------- |
| `web/`  | SvelteKit 3 · Svelte 5 runes · Threlte 8 / Three.js · Vitest                                 |
| `api/`  | .NET 10 (LTS) · ASP.NET Core minimal APIs · EF Core + PostgreSQL · xUnit v3                  |
| `spec/` | The rules, the species catalog, and the JSON fixtures both test suites run                   |
| Infra   | Docker Compose locally · GitHub Actions CI · Vercel · Fly.io · Neon ([DEPLOY.md](DEPLOY.md)) |

## Run it locally

Requirements: Node 22, pnpm (via corepack), Docker. The .NET 10 SDK is optional and only
needed to run the API tests outside Docker.

```sh
pnpm install
pnpm stack      # Postgres on :5433, migrations, API on :5080 (Docker Compose)
pnpm dev        # game on http://localhost:5173
```

- `http://localhost:5173/play`: today's reef (everyone dives the same one, new at 00:00 UTC); `?embed=1` for iframe mode. In dev only, `?seed=42` loads any reef
- `http://localhost:5080/openapi/v1.json`: the API description

Controls: mouse to look, WASD to swim, click or F for a photo, Alt for a slow approach,
Space/C to rise and sink, M to mute. On a phone: left thumb to swim, drag to look.

### Tests

```sh
pnpm --filter web test                       # Vitest
python3 spec/reference/reference.py --check  # fixtures match the Python reference
pnpm test:api                                # xUnit (needs the .NET 10 SDK)
```

The API's database tests need a Postgres they're allowed to create databases on, for
example the Compose one:
`SAFETYSTOP_TEST_POSTGRES="Host=localhost;Port=5433;Username=safetystop;Password=safetystop;Database=postgres" pnpm test:api`.
Without it they're skipped locally. CI always runs them.

## API

|                                            |                                                                                                                                                                                      |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `POST /dives`                              | Submit a finished dive log. The server replays it ([rules](spec/RULES.md#dive-log-validation)) and stores its own score: `201` with rank, or `422` with every reason it was rejected |
| `GET /dives/{id}`                          | A logged dive, for sharing                                                                                                                                                           |
| `GET /leaderboard?seed=&challenge=&limit=` | Best dive per diver: on one reef, in one daily challenge, or overall                                                                                                                 |
| `GET /challenge/today`                     | Today's challenge date and reef seed (UTC)                                                                                                                                           |
| `GET /species`, `GET /species/{id}`        | The field guide, seeded from [`spec/species.json`](spec/species.json)                                                                                                                |
| `GET /health`, `GET /health/ready`         | Liveness, and readiness (checks Postgres)                                                                                                                                            |

## Embedding

The game is built to be embedded, as it will be on [phiko.dev](https://phiko.dev). With
`?embed=1` it posts `safetystop:ready` and `safetystop:ended` (with the score) to the
parent page and accepts `safetystop:pause`. Only trusted origins are allowed, both for
framing and for messages. See [DEPLOY.md](DEPLOY.md#4-embedding-on-phikodev).

<p align="center"><img src="docs/media/mobile.jpg" alt="The game on a phone in landscape, with touch controls" width="560"></p>

## Credits

3D models: the [Polyfork Coral Reef kit](https://polyfork.dev/kit/coral-reef-a7128a)
(CC BY 4.0) and a manta ray by [Quaternius](https://quaternius.com) (CC0), compressed and
in places simplified for the web. Per-model credits and changes are in
[`web/static/models/CREDITS.md`](web/static/models/CREDITS.md).
