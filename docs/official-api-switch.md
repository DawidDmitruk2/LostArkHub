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
| Chosen raids, progress | Item level |
| Raid groups: titles, times, who's in them, role picked there | Combat power |
| | Role (support or DPS) |

An item level typed in by hand is the user's own input and can be saved. Mark it as typed (a separate field), so it can't be mixed up with one from the API.

1. **Lookup:** `/siblings` gives class and item level for a whole roster in one request. `fetchOfficialRoster` also asks for up to 12 profiles for combat power, so add a version without them and use that for the planner. Combat power only on request, if at all.
2. **Planner:** `Character` in `src/lib/planner.ts` loses `className`, `ilvl`, `combatPower` and `cpByRole`. Pages join the live answer by region and name. Without one (API down, maintenance), show names, raids and progress, and the typed item level if there is one.
3. **Raid groups:** the same for `GroupMember` in `src/lib/groups.ts`. Needs one request per different roster in the groups. Members need their region saved.
4. **Live links:** they show the owner's saved groups (`server/share.ts`), so once groups save only names, the shared page looks up class and item level itself.
5. **Clear old data:** remove the class, item level and combat power already saved from lostark.bible, when loading from the browser and when reading or saving an account (`server/api.ts`), so an old tab can't put them back. Imported and typed item levels look the same today, so both go. Old shared links expire by themselves after 180 days, or can be deleted.
6. **Cache:** 10 minutes on the server (`TTL` in `server/officialRoster.ts`), nothing longer.

### Support or DPS

Decided 2027-01-01: the planner shows no DPS/Support tag and the role isn't picked by hand there. It is detected. Until the switch it is what lostark.bible last saw.

The API's `CombatPower` is one number and doesn't say which kind it is. So for Paladin, Valkyrie, Bard and Artist, read the role from the build: the class engraving, or the Combat Style that replaced it in Part 2 (`Styles` in `/armories/characters/{name}/arkpassive`). Everyone else is DPS.

- Not checked yet: what the support styles are called in the answer, and in which language. Look at a real answer for each of the four classes first.
- It costs one more request per character of those classes, or none extra if `/armories/characters/{name}` with filters returns profile and Ark Passive together.
- If the style is unknown, show the combat power without a role instead of guessing.

## 4. Remove what the official API can't do

It has no clears, logs or damage.

| Feature | Where |
|---|---|
| Recent clears and Saved logs | `src/pages/Home.tsx` (`RecentLogs`, `useSavedLogs`), `.homelogs*` in `src/styles.css` |
| Planner "sync clears" | `src/pages/Planner.tsx` (`LOG_SYNC_KEY`, `AUTO_SYNC_KEY`, the sync button). Gates are ticked by hand |
| Logs endpoint | `functions/api/logs.ts`, `src/lib/logs.ts` + tests, `/api/logs` in `server/worker.ts` |
| lostark.bible lookups | the fetch and parse code in `src/lib/roster.ts`, `functions/api/roster.ts`, `functions/api/character.ts`. Keep the types and regions |
| Paste a roster | `src/pages/Planner.tsx` (`parsePastedRoster`, `rosterPageUrl`) |
| Links on character names | `characterPageUrl` in `Home.tsx` and `Planner.tsx`, `Shared.tsx`, text in `ShareDialog.tsx`. Names open the character profile instead (step 6); plain names until that is built |
| Tests | `src/lib/accounts.e2e.test.ts` fakes lostark.bible; point it at the official API |

`savedLogs` is also synced to accounts (`SYNC_FIELDS` in `server/api.ts`). Removing the field deletes people's saved logs, so decide that on purpose.

## 5. Text to update

- `src/pages/Legal.tsx`: lostark.bible is named three times. Name Smilegate's API instead, and remove the logs part. Update what is saved for accounts and shared links to match step 3.
- `src/App.tsx` footer, `README.md`, the example in `src/pages/Notepad.tsx`, comments in `planner.ts`.
- `src/data/guides.ts`: the Part 1 list links to LOA Logs.

## 6. Character profiles

Added 2026-12-31. Pressing a character's name opens their profile on our site. Build it after steps 1-3 work.

**Page:** `/character/<region>/<name>`, so it can be linked and the back button works. Names link to it on Home, Planner, Raid groups, Friends and shared rosters.

| Part | Shows | API field |
|---|---|---|
| Header | Character image, name, class, server, item level, combat power | `ArmoryProfile` |
| Gear | Every equipped piece: icon, grade, honing and other upgrade levels, full tooltip | `ArmoryEquipment` |
| Skills and gems | Skill levels, tripods, the gem on each skill | `ArmorySkills` (`DamageGem`, `HasteGem`) |
| Engravings | Levels and grades | `ArmoryEngraving` |
| Ark Passive | Combat styles and points | `ArkPassive` |
| Ark Grid | Cores, points, Astrogems, active effects | `ArkGrid` |

The schema (read 2026-12-31) has no cards and no separate gem list. A gem that isn't on a skill won't show.

Combat power is only the total from the API. Decided 2026-12-31: no calculated damage or combat power gains per system.

### Approved look

The design was approved on 2026-12-31 and is saved in [`character-profile/`](character-profile/): `Armory.tsx`, `armory.css`, `armorySample.json` and the screenshots `desktop.png` and `phone.png`. To see it again, put the first two in `src/pages`, the sample in `src/data`, and add a route in `App.tsx`.

Since 2027-01-01 a preview of it is on the live site as the Armory tab (`src/pages/Armory.tsx`), which is newer than the copy in `character-profile/`. It shows the planner's characters with their real systems from lostark.bible; only the gear is an example (`src/data/armoryGear.json`), covered as "Preview".

Before connecting the real data:

- Make `/api/profile` answer with the same `Profile` (`src/lib/profile.ts`) from the official API, and the page stays as it is. Then remove `server/profile.ts` with its tests, `/api/portrait` and `server/armoryTables.json` (names, icons and texts by game ID, taken from lostark.bible).
- `public/icons` and `public/ark` have copies of the game's icons, by file name. Ones that aren't there load from `cdn-lostark.game.onstove.com`; add new ones after a patch.
- Replace `src/data/armoryGear.json` with the real gear and remove the cover over it.
- Show the chosen T skill with its tripods and the chosen Awakening instead of the class preview (`src/data/awakenings.ts`, `Awakenings` in `Armory.tsx`). Not checked yet: whether the API says which are chosen.
- Crit Rate, Crit Damage and Additional Damage are totals from lostark.bible, with their sources on hover (`total` in `server/profile.ts`). The official API has no totals: add them up ourselves or remove them.
- Ark Passive descriptions: every node in `Styles` has a `Tooltip` and `IsLearned`.
- Portraits are framed by camera distance (`NEAR`, `FAR` and `measure` in `Armory.tsx`), which fits lostark.bible's pictures. Check it with the API's.
- Only the common engravings have a description (`ENGRAVING_TEXT` in `server/profile.ts`), and tripods have none. Use the API's own text.
- Ark Passive: a Combat Style is a fixed chain of six nodes (the style itself, then five) at combat levels 50, 52, 54, 56, 58 and 60. The list of every style's nodes is in `server/armoryTables.json`; keep that part if the API only returns selected ones.
- The number on an Order core (1 to 3) is `floor(id % 10000 / 1000) % 3 + 1` of the core's item ID. Not checked yet: whether the API gives that ID. Otherwise keep a list of core names.
- Title colours and icons are looked up by English title in `src/data/titles.ts`; the icons are in `public/titles`.
- The Ark Grid core names, the core, passive and stat descriptions, and the passive "Martial Arts Enhancement" are our translations. Use the official English ones.

### Getting the data

- `GET /armories/characters/{name}` returns everything above in one request. Add `fetchArmory` to `src/lib/officialApi.ts` and `/api/profile` to the server. Check the server's region, as `fetchOfficialCharacter` does.
- Load it only when a profile is opened. Use the same 10-minute cache and save nothing (step 3).
- Most details are inside `Tooltip` text, not separate fields. Parse it on the server, and test against real answers from Western characters: the language and wording are unknown until step 1 passes.
- The image comes from Smilegate's servers. The site's security header already allows that. Show the class icon if there is no image.

### Still to decide

- Can anyone open any character by name, or only characters already on the site? Open lookup uses up the 100 requests a minute faster.
- Does a Western answer have the same fields? Check a full one in step 1.
- Where does the skill code come from? The design has a copy button, but the API's schema has no skill code. The official Korean profile page makes one with its own button.

## Limits and rules

- 100 requests a minute for the whole site. A roster costs 1 request without combat power, or 1 + one per character (at most 12) with it. A character profile costs 1. Answers are cached for 10 minutes.
- Terms: https://developer-lostark.game.onstove.com/agreement. Ads and donations need approval first. They also forbid storing the content; the usage guide asks for caching. Step 3 avoids storing API content apart from names picked from a roster import. Ask Smilegate (developer-lostark@smilegate.com) to confirm that saving those names and the 10-minute cache are fine, and whether NA and CE characters will be in the API.

## Also affected by the move to Smilegate

- News and server status are read from playlostark.com, and the website changes hands. Check `src/lib/news.ts` and `src/lib/serverStatus.ts` on the day.
- The planner and raid groups move to Part 2 raids (Master, new item levels, 2 gold raids) by themselves when the transition maintenance starts: `part2Live` in `src/data/plannerRaids.ts`, dated by `TRANSITION_MAINTENANCE`. If the maintenance moves, change that date. See it early on the dev server with `/planner?part2`. Recheck the numbers in `src/data/part2Raids.ts` against the global notes.
