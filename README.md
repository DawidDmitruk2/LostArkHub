<div align="center">

<img src="docs/banner.svg" alt="Lost Ark Hub" width="100%" />

<br />

**A fast, dark, no-nonsense companion site for Lost Ark players.**<br />
Reset countdowns, a weekly raid planner that follows you across devices, compact raid guides, class builds and the latest official news, all in one place.

<br />

![React](https://img.shields.io/badge/React_19-20232a?style=for-the-badge&logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-1b2333?style=for-the-badge&logo=typescript&logoColor=3178C6)
![Vite](https://img.shields.io/badge/Vite-1b1b26?style=for-the-badge&logo=vite&logoColor=FFD62E)
![Cloudflare Pages](https://img.shields.io/badge/Cloudflare_Pages-1f1a14?style=for-the-badge&logo=cloudflarepages&logoColor=F38020)
![Google Sign-In](https://img.shields.io/badge/Google_Sign--In-1a1f2b?style=for-the-badge&logo=google&logoColor=white)

[What's inside](#whats-inside) · [Screens](#screens) · [Your data](#your-data) · [Run it yourself](#run-it-yourself)

</div>

---

## What's inside

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>⏳ Home: reset timers</h3>
      Live countdowns to the <b>daily</b> (10:00 UTC) and <b>weekly</b> (Wednesday) reset for NA &amp; EU, with progress rings, shown in your own timezone.
    </td>
    <td width="50%" valign="top">
      <h3>✅ Planner: raid checklist</h3>
      Tick off raids gate by gate for every character on your roster. Add your own weekly or daily activities. Everything <b>clears itself at reset</b>.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>⚔️ Raids: newest raid guides</h3>
      <b>Belgardin</b>, <b>Horizon Cathedral</b> and <b>Serca</b>. Read the Hard guide gate by gate, then flip to <b>Nightmare</b> to see exactly what changes.
    </td>
    <td width="50%" valign="top">
      <h3>🛡️ Builds: every class</h3>
      All 30 classes grouped by archetype, each linking straight to its <b>Lost Ark Nexus</b> community guide. You can also save links to your own builds.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>📰 News: straight from the source</h3>
      The latest posts from <b>playlostark.com</b>: release notes, events and updates, refreshed automatically.
    </td>
    <td width="50%" valign="top">
      <h3>🔐 Sign in with Google</h3>
      Optional. Sign in once and your <b>characters, planner progress and saved builds</b> sync between your PC, laptop and phone.
    </td>
  </tr>
</table>

Plus a slow, drifting **star-field background**, and a layout that works on phones. No ads.

## Screens

<div align="center">

<img src="docs/screenshots/home.png" alt="Home: daily and weekly reset countdowns" width="49%" />
<img src="docs/screenshots/planner.png" alt="Planner: raid checklist per character" width="49%" />

<img src="docs/screenshots/raids-hard.png" alt="Raid guide: Hard mode" width="49%" />
<img src="docs/screenshots/raids-nightmare.png" alt="Raid guide: Nightmare changes" width="49%" />

<img src="docs/screenshots/builds.png" alt="Builds: all classes linking to Lost Ark Nexus" width="70%" />

</div>

## Your data

| | Not signed in | Signed in with Google |
| --- | --- | --- |
| **Where it's saved** | This browser only | Your account (Cloudflare KV) + this browser |
| **Across devices** | ✗ | ✓ synced automatically |
| **What's stored** | Planner, characters, saved builds | Same, plus your Google name, email and picture |

- Sign-in uses Google's ID token, which is verified on the server. The site never sees your Google password, and sessions use an HttpOnly cookie.
- Signing out keeps a local copy on that device.

## Run it yourself

<details>
<summary><b>Local development</b></summary>

<br />

Requires Node 20+.

```bash
npm install
npm run dev          # http://localhost:5173 (no sign-in: the backend isn't running)
npm test             # Vitest: reset maths, planner, sync store, auth API, news parser, pages
npm run build        # type-check + production build into dist/
npm run news:update  # refresh the bundled news fallback
```

To run the full site with the Cloudflare functions and sign-in, build first and then:

```bash
npx wrangler pages dev dist --kv LAH_KV --binding GOOGLE_CLIENT_ID=<your-client-id>
```

</details>

<details>
<summary><b>Deploy to Cloudflare Pages</b></summary>

<br />

1. **Create the Pages project:** Workers & Pages → Create → Pages → Connect to Git → pick this repo.
   - Build command: `npm run build`
   - Output directory: `dist`
2. **Create a KV namespace** (Workers & Pages → KV), e.g. `lost-ark-hub`. In the Pages project go to Settings → Bindings → add a **KV namespace** binding named **`LAH_KV`**.
3. **Create a Google OAuth client** in Google Cloud Console (APIs & Services → Credentials → Create credentials → OAuth client ID → *Web application*).
   - Authorised JavaScript origins: your site, e.g. `https://lostarkhub.pages.dev` (add `http://localhost:8788` for local testing).
   - No client secret or redirect URI is needed.
4. In the Pages project go to Settings → Variables, add **`GOOGLE_CLIENT_ID`** = the client ID, and redeploy.

The **Sign in** button only appears once both `LAH_KV` and `GOOGLE_CLIENT_ID` are set; the rest of the site works without them.

</details>

<details>
<summary><b>Project layout</b></summary>

<br />

```
src/pages/        Home, Planner, Raids, Builds, News
src/data/         raid guides, classes & Nexus links, reset schedule, news snapshot
src/lib/          reset maths, planner logic, sync store, auth client, router, news parser
server/           Google token verification + auth/data handlers (shared with tests)
functions/api/    Cloudflare Pages Functions: /auth/*, /data, /news
```

</details>

---

<div align="center">
<sub>Fan-made, not affiliated with Smilegate RPG or Amazon Games. Guides summarised from Maxroll and Lost Ark Nexus; news from playlostark.com.</sub>
</div>
