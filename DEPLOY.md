# Deploying Safety Stop

| Piece | Where | URL |
|---|---|---|
| Game (SvelteKit) | Vercel | https://safetystop.phiko.dev |
| API (.NET container) | Fly.io, region `fra` | https://api.safetystop.phiko.dev |
| Database | Neon (serverless Postgres) | — |

Both free tiers are enough for a portfolio project. The API scales to zero when idle,
so the first request after a quiet spell takes a second or two.

## 1. Database: Neon

1. Create a project at [neon.tech](https://neon.tech), region **AWS Frankfurt** (close to Fly's `fra`).
2. Copy the connection details and turn them into an Npgsql connection string:

   ```
   Host=<endpoint>.eu-central-1.aws.neon.tech;Database=neondb;Username=<user>;Password=<password>;SSL Mode=Require
   ```

   The schema is created by the first deploy's release step; nothing to run by hand.

## 2. API: Fly.io

From the **repo root** (the image embeds `spec/`):

```sh
fly auth login
fly launch --no-deploy --copy-config --name safetystop-api   # uses ./fly.toml
fly secrets set 'ConnectionStrings__Postgres=Host=...;SSL Mode=Require'
fly deploy                                                   # builds api/Dockerfile, runs --migrate, starts
curl https://safetystop-api.fly.dev/health/ready             # → Healthy
```

Custom domain:

```sh
fly certs add api.safetystop.phiko.dev
# DNS: CNAME api.safetystop → safetystop-api.fly.dev
```

**Continuous deployment:** create a deploy token (`fly tokens create deploy`) and add it
to the GitHub repo as the `FLY_API_TOKEN` secret. From then on,
[`deploy-api.yml`](.github/workflows/deploy-api.yml) deploys every green CI run on `main`.

What the config does ([`fly.toml`](fly.toml)):
- `release_command` applies EF Core migrations once per release, before new machines
  start, so instances never race to migrate at boot.
- `/health` (liveness, no database) is Fly's health check; `/health/ready` also pings Postgres.
- `RateLimits__ClientIpHeader=Fly-Client-IP`: behind Fly's proxy every request comes from
  the proxy, so the rate limiter keys on the real client IP from that header.
- CORS allows `https://safetystop.phiko.dev` and `https://phiko.dev`
  ([`appsettings.json`](api/src/SafetyStop.Api/appsettings.json)).

## 3. Game: Vercel

1. Import the GitHub repo in Vercel.
2. **Root Directory:** `web`. Framework: SvelteKit (detected). Keep "Include files outside
   the root directory" on: the game imports the shared rules from `spec/`.
3. **Environment variable:** `PUBLIC_API_URL = https://api.safetystop.phiko.dev`
   (optional; production builds default to it).
4. Domain: add `safetystop.phiko.dev`, then DNS `CNAME safetystop → cname.vercel-dns.com`.

[`web/vercel.json`](web/vercel.json) sets the security headers. `frame-ancestors` allows
embedding only on phiko.dev.

## 4. Embedding on phiko.dev

```html
<iframe
  src="https://safetystop.phiko.dev/play?embed=1"
  allow="fullscreen; autoplay"
  style="width: 100%; aspect-ratio: 16 / 9; border: 0"
></iframe>
<script>
  window.addEventListener('message', (e) => {
    if (e.origin !== 'https://safetystop.phiko.dev') return;
    if (e.data?.type === 'safetystop:ended') console.log('Score', e.data.score);
  });
  // Pause the dive, e.g. when the visitor scrolls away from Neptune:
  // iframe.contentWindow.postMessage({ type: 'safetystop:pause' }, 'https://safetystop.phiko.dev');
</script>
```

Messages: `safetystop:ready` `{ seed, challenge }` and `safetystop:ended`
`{ score, seed, challenge }` from the game; `safetystop:pause` to it
([`bridge.ts`](web/src/lib/embed/bridge.ts)).

## Checklist after the first deploy

- [ ] `https://api.safetystop.phiko.dev/health/ready` → `Healthy`
- [ ] `https://api.safetystop.phiko.dev/species` lists 19 species
- [ ] Play a dive on https://safetystop.phiko.dev/play, submit it, see it on https://safetystop.phiko.dev/leaderboard
- [ ] Embed works from phiko.dev, and is refused from any other site
