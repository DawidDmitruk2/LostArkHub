# Switching from lostark.bible to the official API

Plan for after the Part 2 update in the West. Nothing here is live: the site still uses lostark.bible.

## Ready, not connected

| File | What it is |
|---|---|
| `src/lib/officialApi.ts` | Reads rosters and characters from the official API |
| `server/officialRoster.ts` | Replacements for `/api/roster` and `/api/character`, same answers as today |
| `server/officialRoster.test.ts` | Tests with made-up answers built from the API's schema |
| `scripts/check-official-api.ts` | Checks whether a Western character is in the API |

## 1. Check that it works for the West

It is not confirmed that the API has Western characters. Don't start step 2 before this passes.

1. Create a key at https://developer-lostark.game.onstove.com/clients/create (STOVE account).
2. `LOSTARK_API_KEY=… node scripts/check-official-api.ts YourCharacter`
3. It should end with "OK". If it shows the right characters but an unknown server, add the server's spelling to `WESTERN_SERVERS`.

Never commit the key; this repo is public.

## 2. Turn the official lookup on

1. `npx wrangler secret put LOSTARK_API_KEY`
2. `server/worker.ts`: point `/api/roster` and `/api/character` at `handleOfficialRoster` and `handleOfficialCharacter` (pass `env` and `ctx`), and add `LOSTARK_API_KEY?: string` to `WorkerEnv`.
3. Leave combat power out of the planner at first (see step 3). Drop `cpByRole`, `estimate` and `combatPowerFor`.
4. `src/components/Gold.tsx`: remove "estimated by lostark.bible".

## 3. Save names, load the rest live

Decided 2026-12-29: don't save what the API returns. Save what people enter or choose, and look up the rest when a page opens.

| Save | Load live, never save |
|---|---|
| Character name and region | Class |
| Chosen raids, progress, role | Item level |
| Raid groups: titles, times, who's in them | Combat power |

An item level typed in by hand is the user's own input and can be saved. Mark it as typed (a separate field), so it can't be mixed up with one from the API.

1. **Lookup:** `/siblings` gives class and item level for a whole roster in one request. `fetchOfficialRoster` also asks for up to 12 profiles for combat power, so add a version without them and use that for the planner. Combat power only on request, if at all.
2. **Planner:** `Character` in `src/lib/planner.ts` loses `className`, `ilvl`, `combatPower` and `cpByRole`. Pages join the live answer by region and name. Without one (API down, maintenance), show names, raids and progress, and the typed item level if there is one.
3. **Raid groups:** the same for `GroupMember` in `src/lib/groups.ts`. Needs one request per different roster in the groups. Members need their region saved.
4. **Shared links:** `server/share.ts` stops saving `className` and `ilvl` (`SharedMember`, `cleanMember`); the shared page looks them up. The preview picture (`src/lib/shareImage.ts`) is a saved copy too, so it shows only names, roles, raids and times.
5. **Clear old data:** remove the class, item level and combat power already saved from lostark.bible, when loading from the browser and when reading or saving an account (`server/api.ts`), so an old tab can't put them back. Imported and typed item levels look the same today, so both go. Old shared links expire by themselves after 180 days, or can be deleted.
6. **Cache:** 10 minutes on the server (`TTL` in `server/officialRoster.ts`), nothing longer.

## 4. Remove what the official API can't do

It has no clears, logs or damage.

| Feature | Where |
|---|---|
| Recent clears and Saved logs | `src/pages/Home.tsx` (`RecentLogs`, `useSavedLogs`), `.homelogs*` in `src/styles.css` |
| Planner "sync clears" | `src/pages/Planner.tsx` (`LOG_SYNC_KEY`, `AUTO_SYNC_KEY`, the sync button). Gates are ticked by hand |
| Logs endpoint | `functions/api/logs.ts`, `src/lib/logs.ts` + tests, `/api/logs` in `server/worker.ts` |
| lostark.bible lookups | the fetch and parse code in `src/lib/roster.ts`, `functions/api/roster.ts`, `functions/api/character.ts`. Keep the types and regions |
| Paste a roster | `src/pages/Planner.tsx` (`parsePastedRoster`, `rosterPageUrl`) |
| Links on character names | `characterPageUrl` in `Home.tsx` and `Planner.tsx`, `Shared.tsx`, text in `ShareDialog.tsx`. Plain names instead |
| Tests | `src/lib/accounts.e2e.test.ts` fakes lostark.bible; point it at the official API |

`savedLogs` is also synced to accounts (`SYNC_FIELDS` in `server/api.ts`). Removing the field deletes people's saved logs, so decide that on purpose.

## 5. Text to update

- `src/pages/Legal.tsx`: lostark.bible is named three times. Name Smilegate's API instead, and remove the logs part. Update what is saved for accounts and shared links to match step 3.
- `src/App.tsx` footer, `README.md`, the example in `src/pages/Notepad.tsx`, comments in `planner.ts`.
- `src/data/guides.ts`: the Part 1 list links to LOA Logs.

## Limits and rules

- 100 requests a minute for the whole site. A roster costs 1 request without combat power, or 1 + one per character (at most 12) with it. Answers are cached for 10 minutes.
- Terms: https://developer-lostark.game.onstove.com/agreement. Ads and donations need approval first. They also forbid storing the content; the usage guide asks for caching. Step 3 avoids storing API content apart from names picked from a roster import. Ask Smilegate (developer-lostark@smilegate.com) to confirm that saving those names and the 10-minute cache are fine, and whether NA and CE characters will be in the API.

## Also affected by the move to Smilegate

- News and server status are read from playlostark.com, and the website changes hands. Check `src/lib/news.ts` and `src/lib/serverStatus.ts` on the day.
- Part 2 pays gold for 2 raids a week per character; `GOLD_RAIDS` in `src/lib/planner.ts` is 3.
