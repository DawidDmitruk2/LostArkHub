# LostArkHub

A dark-themed Lost Ark hub built with React, TypeScript and Vite, with a slowly drifting star field in the background. It deploys to Cloudflare Pages.

## Pages

- **Home**: daily (10:00 UTC) and weekly (Wednesday 10:00 UTC) reset countdowns in your local time.
- **Planner**: weekly raid checklist with per-gate tracking and multiple characters. You can add your own activities (weekly or daily, 1–4 gates). Progress clears itself at each reset and is saved in your browser.
- **Raids**: guides for the three newest raids (Belgardin, Horizon Cathedral, Serca). Each has a Hard guide plus a separate list of what changes on Nightmare. Deep links work, e.g. `/raids/serca`.
- **Builds**: every class grouped by archetype, linking to its Lost Ark Nexus community guide, plus Nexus tools and your own saved build links.
- **News**: latest posts from the official site (playlostark.com).

## Develop

Requires Node 20+.

```bash
npm install
npm run dev          # dev server (also serves /api/news)
npm test             # Vitest: reset maths, planner logic, news parser, page rendering
npm run build        # type-check + production build into dist/
npm run preview      # serve dist/ locally
npm run news:update  # refresh the bundled news fallback (src/data/news-snapshot.json)
```

## Deploy to Cloudflare Pages

Connect the repo in the Cloudflare dashboard (Workers & Pages → Create → Pages → Connect to Git) and use:

| Setting                | Value           |
| ---------------------- | --------------- |
| Framework preset       | None (or Vite)  |
| Build command          | `npm run build` |
| Build output directory | `dist`          |
| Environment variable   | `NODE_VERSION=20` (optional; `.nvmrc` is also read) |

- The `functions/` folder is deployed automatically as a Pages Function. `functions/api/news.ts` fetches the official news page, parses it and caches the JSON at the edge for 30 minutes.
- If the function is unavailable, the News page falls back to the snapshot bundled at build time.
- Tab URLs (`/planner`, `/raids/serca`, …) use Cloudflare Pages' built-in SPA fallback, so no redirect rules are needed.
- `public/_headers` sets long-lived caching on hashed assets and a few security headers.

To test the production setup locally, including the function, run `npx wrangler pages dev dist`.

## Editing content

- `src/data/raids.ts`: raid guides (summarised from the Maxroll gate guides; re-check them after balance patches)
- `src/data/classes.ts`: classes, engravings, Lost Ark Nexus slugs and tools
- `src/data/resets.ts`: reset schedule
- `src/lib/planner.ts`: default planner activities

---

Fan-made project, not affiliated with Smilegate RPG or Amazon Games.
