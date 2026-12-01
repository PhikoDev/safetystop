# Project: Safety Stop — an underwater photo-safari minigame

> Shoot the reef. Watch your air. Don't skip the stop.

## About me
I'm a frontend developer with 5+ years of experience in TypeScript, SvelteKit, Vue/Nuxt and Three.js. I'm also a PADI Divemaster with 500+ dives and an underwater photographer. I'm building this as a portfolio showcase while job hunting. A second goal is to learn C# / .NET properly, so I can honestly list it on my CV.

**Teach me the C# side as we go.** When you write C# code, briefly explain the .NET concepts and idioms involved, such as dependency injection, records, async/await, EF Core and minimal APIs. Compare them to the TypeScript/Node equivalents I already know. Don't explain the frontend basics.

## The game
The player is a diver on a small 3D reef with a limited air supply. The goal is to photograph as many sea creatures as possible, with rare species worth more points, and surface safely.

Realistic dive mechanics should make it feel authentic to real divers:
- Air consumption increases with depth: pressure is 1 bar at the surface plus 1 bar per 10 m.
- Ascending too fast triggers a warning and a score penalty.
- Surfacing without a 3-minute safety stop at 5 m (shortened in game time) costs points. The game is named after this, so make the stop feel like a real moment: a countdown, ambient calm, maybe a bonus creature passing by.
- Running out of air ends the dive with a reduced score.

Photo scoring considers the species' rarity, the distance to the subject, and whether the creature is centered in frame. Don't count a photo of a creature that is fleeing.

Creatures have simple behaviors: schooling fish, a turtle that drifts, a shy octopus that hides when you approach quickly, and a rare manta that appears occasionally.

Style: stylized low-poly visuals with fog, caustics, light rays and bubbles. It should run smoothly in the browser on a mid-range laptop and be playable on mobile.

## Tech stack
- **Monorepo** `safetystop` with two apps: `web/` and `api/`.
- **Frontend (`web/`):** SvelteKit + TypeScript + Three.js (Threlte is fine if you recommend it), Vite and Vitest.
- **Backend (`api/`):** C# with ASP.NET Core minimal APIs on the current .NET LTS. Use EF Core with PostgreSQL and xUnit for tests. The solution is named `SafetyStop`, with projects like `SafetyStop.Api` and `SafetyStop.Tests`.
- **Local dev:** Docker Compose for Postgres and the API.
- **CI:** GitHub Actions to lint, test and build both apps.

## Backend features
1. **Species catalog API:** name, scientific name, rarity, points and a short fact. The game shows each fact after a photo, like a field guide.
2. **Daily challenge:** a deterministic seed per day, so every player gets the same reef layout and creature spawns.
3. **Leaderboard:** global and per daily challenge, with simple player names and no full auth for now.
4. **Server-side score validation:** the client submits a compact dive log (depth samples, photo events, timestamps). The API recomputes the score and rejects impossible runs, such as a too-fast ascent hidden from the score or air use that doesn't match the depth. This is the most interesting C# part, so give it thorough unit tests.

## Deployment
- **Frontend:** safetystop.phiko.dev, likely on Vercel.
- **API:** api.safetystop.phiko.dev, as a Docker container on a container host such as DigitalOcean App Platform or Fly.io. Recommend one and set up CORS for the frontend origin.

## How to work
1. Start by proposing a short plan: the folder structure, the domain model (Dive, DiveSample, PhotoEvent, Species, DailyChallenge, Score) and the API endpoints. Wait for my OK before writing code.
2. Then build it in phases, each ending in something runnable:
   - **Phase 1:** repo scaffold, Docker Compose, an API health endpoint, and the SvelteKit app rendering an empty underwater scene.
   - **Phase 2:** diver movement, the depth and air model, and a HUD showing depth, air, time and ascent rate.
   - **Phase 3:** creatures and the photo mechanic with client-side scoring.
   - **Phase 4:** the C# species catalog, dive-log submission, server-side validation and the leaderboard.
   - **Phase 5:** the daily challenge, polish, mobile controls, performance and the deploy setup.
3. Keep the dive physics and scoring rules in one shared, well-documented spec. The TypeScript client and the C# server must compute identical results, so add test cases with the same fixtures on both sides.
4. Write a README aimed at recruiters: what it is, a screenshot or GIF, the architecture diagram, and what's interesting technically.

Later, this game will be linked from my portfolio at phiko.dev, which is a Three.js solar-system site. It will launch from the "Neptune" chapter, so keep the game embeddable and its URL shareable.
