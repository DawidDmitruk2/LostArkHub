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
3. `src/lib/planner.ts`, `combatPowerFor`: the API gives one combat power and no role. Show it for whichever role the character has, coloured by that role, without "≈". Drop `cpByRole` and `estimate`.
4. `src/components/Gold.tsx`: remove "estimated by lostark.bible".

## 3. Remove what the official API can't do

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

## 4. Text to update

- `src/pages/Legal.tsx`: lostark.bible is named three times. Name Smilegate's API instead, and remove the logs part.
- `src/App.tsx` footer, `README.md`, the example in `src/pages/Notepad.tsx`, comments in `planner.ts`.
- `src/data/guides.ts`: the Part 1 list links to LOA Logs.

## Limits and rules

- 100 requests a minute for the whole site. A roster costs 1 + one per character (at most 12), and answers are cached for 10 minutes.
- Terms: https://developer-lostark.game.onstove.com/agreement. Ads and donations need approval first. They also forbid storing the content; the usage guide asks for caching. Ask Smilegate (developer-lostark@smilegate.com) whether saving item level and combat power in the planner is fine.

## Also affected by the move to Smilegate

- News and server status are read from playlostark.com, and the website changes hands. Check `src/lib/news.ts` and `src/lib/serverStatus.ts` on the day.
- Part 2 pays gold for 2 raids a week per character; `GOLD_RAIDS` in `src/lib/planner.ts` is 3.
