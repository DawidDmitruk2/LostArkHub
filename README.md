# LostArkHub

A dark-themed Lost Ark hub built with React, TypeScript and Vite. It builds to a fully static site for Cloudflare Pages.

## Features

- **Reset timers**: live countdowns to the daily (10:00 UTC) and weekly (Wednesday 10:00 UTC) resets, shown in your local time. The daily and weekly checklists clear themselves when the period rolls over.
- **Raid guides**: Legion, Epic and Kazeros raids with item levels, player counts, gate-by-gate mechanic notes and guide links. Enter your item level to see which raids you can enter.
- **Character builds**: every class with its archetype and class engravings, filterable by search, archetype and supports, plus links to guides. Under "My builds" you can save your own build links; they stay in your browser's localStorage.

## Develop

Requires Node 20+.

```bash
npm install
npm run dev       # dev server
npm test          # unit + render tests (Vitest)
npm run build     # type-check + production build into dist/
npm run preview   # serve dist/ locally
```

## Deploy to Cloudflare Pages

Connect the repo in the Cloudflare dashboard (Workers & Pages → Create → Pages → Connect to Git) and use:

| Setting                | Value           |
| ---------------------- | --------------- |
| Framework preset       | None (or Vite)  |
| Build command          | `npm run build` |
| Build output directory | `dist`          |
| Environment variable   | `NODE_VERSION=20` (optional; `.nvmrc` is also read) |

Or deploy straight from your machine with `npx wrangler pages deploy dist`.

`public/_headers` sets long-lived caching on hashed assets and a few security headers.

## Editing content

All game data lives in plain TypeScript files under `src/data/`:

- `raids.ts`: raids, item levels, gate notes
- `classes.ts`: classes, engravings, build links
- `resets.ts`: reset schedule and checklist tasks

Item levels follow the global servers and can change between patches, so check them against current patch notes.

---

Fan-made project, not affiliated with Smilegate RPG or Amazon Games.
