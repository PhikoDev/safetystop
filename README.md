# Safety Stop

> Shoot the reef. Watch your air. Don't skip the stop.

An underwater photo-safari minigame with real dive physics: air consumption that scales with
depth, ascent-rate limits and a mandatory safety stop. Scores are re-validated server-side
from a compact dive log.

🚧 Work in progress. The recruiter-friendly write-up (GIF, architecture diagram) lands with Phase 5.

## Stack

| | |
|---|---|
| `web/` | SvelteKit 3 · Svelte 5 · Threlte 8 / Three.js · Vitest |
| `api/` | .NET 10 (LTS) · ASP.NET Core minimal APIs · EF Core + PostgreSQL · xUnit v3 |
| `spec/` | Shared rules + JSON fixtures that both test suites run against |

## Quickstart

Requirements: Node 22, pnpm (via corepack), Docker, and optionally the .NET 10 SDK for running API tests outside Docker.

```sh
pnpm install
pnpm stack      # Postgres on :5433, migrations, API on :5080 (Docker Compose)
pnpm dev        # game on http://localhost:5173
```

- `http://localhost:5173/play?seed=20261201`: a reproducible reef; add `&embed=1` for iframe mode
- `http://localhost:5080/openapi/v1.json`: the API description

## API

| | |
|---|---|
| `POST /dives` | Submit a finished dive log. The server replays it ([rules](spec/RULES.md#dive-log-validation)) and stores its own score: `201` with rank, or `422` with every reason it was rejected |
| `GET /dives/{id}` | A logged dive, for sharing |
| `GET /leaderboard?seed=&limit=` | Best dive per diver, on one reef or globally |
| `GET /species`, `GET /species/{id}` | The field guide, seeded from [`spec/species.json`](spec/species.json) |
| `GET /health`, `GET /health/ready` | Liveness, and readiness (checks Postgres) |

## Tests

```sh
pnpm --filter web test                     # Vitest
python3 spec/reference/reference.py --check  # fixtures match the Python reference
pnpm test:api                              # xUnit (needs the .NET 10 SDK)
```

The API's database tests need a Postgres they may create databases on, e.g. the compose one:
`SAFETYSTOP_TEST_POSTGRES="Host=localhost;Port=5433;Username=safetystop;Password=safetystop;Database=postgres" pnpm test:api`.
Without it they're skipped locally (CI always runs them).

## Credits

3D models: the [Polyfork Coral Reef kit](https://polyfork.dev/kit/coral-reef-a7128a) (CC BY 4.0) and a manta ray by [Quaternius](https://quaternius.com) (CC0), compressed and in places simplified for the web. Per-model credits and changes: [`web/static/models/CREDITS.md`](web/static/models/CREDITS.md).
