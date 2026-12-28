/**
 * Does the official Lost Ark API have a Western character? Run after the Part 2 update:
 *   LOSTARK_API_KEY=… node scripts/check-official-api.ts CharacterName
 */
import { fetchProfile, fetchSiblings, regionOfServer } from "../src/lib/officialApi.ts";

const key = process.env.LOSTARK_API_KEY;
const name = process.argv[2];
if (!key || !name) {
  console.error("Usage: LOSTARK_API_KEY=… node scripts/check-official-api.ts CharacterName");
  process.exit(1);
}
try {
  const roster = await fetchSiblings(name, key);
  if (!roster.length) console.log(`The API doesn't know "${name}".`);
  for (const m of roster) console.log(`${m.name} | ${m.className} | ${m.ilvl} | ${m.server} -> ${regionOfServer(m.server) ?? "not a Western server we know"}`);
  if (roster.length) {
    console.log(`Combat power of ${name}: ${(await fetchProfile(name, key))?.combatPower?.score ?? "none"}`);
    console.log(roster.some((m) => regionOfServer(m.server)) ? "OK: Western characters are in the API." : "Only other servers: this may be a Korean character with the same name.");
  }
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
}
