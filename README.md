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
pnpm stack      # Postgres on :5433, API on :5080 (Docker Compose)
pnpm dev        # game on http://localhost:5173
```

- `GET http://localhost:5080/health`: liveness
- `GET http://localhost:5080/health/ready`: readiness (checks Postgres)
- `http://localhost:5173/play?seed=20261201`: a reproducible reef; add `&embed=1` for iframe mode

## Tests

```sh
pnpm --filter web test   # Vitest
pnpm test:api            # xUnit (needs the .NET 10 SDK)
```
