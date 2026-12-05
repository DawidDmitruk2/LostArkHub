import { useEffect } from "react";
import { refreshCharacters, regionOf, type PlannerState } from "./planner";
import type { RosterPayload } from "./roster";

/** Roster lookups per region on one refresh (lookups are rate limited to 20 a minute per IP). */
const MAX_LOOKUPS_PER_REGION = 3;

/**
 * Re-read the planner's characters from lostark.bible rosters and update their item level and combat power.
 * One roster lookup usually covers every character of a region; characters it didn't contain (another roster)
 * get a lookup of their own, up to a few per region.
 */
export async function refreshFromRosters(
  state: PlannerState,
  apply: (fn: (s: PlannerState) => PlannerState) => void,
  f: typeof fetch = fetch,
): Promise<void> {
  const byRegion = new Map<string, string[]>();
  for (const c of state.characters) {
    if (!c.name) continue;
    const r = regionOf(state, c);
    byRegion.set(r, [...(byRegion.get(r) ?? []), c.name]);
  }
  await Promise.all(
    [...byRegion].map(async ([region, names]) => {
      const left = new Set(names.map((n) => n.toLowerCase()));
      for (let i = 0; i < MAX_LOOKUPS_PER_REGION && left.size; i++) {
        const name = names.find((n) => left.has(n.toLowerCase()))!;
        left.delete(name.toLowerCase());
        try {
          const res = await f(`/api/roster?region=${region}&name=${encodeURIComponent(name)}`, { cache: "no-cache" });
          if (!res.ok) continue;
          const data = (await res.json()) as RosterPayload;
          for (const m of data.members) left.delete(m.name.toLowerCase());
          apply((s) => refreshCharacters(s, data.members, data.region));
        } catch {
          /* keep the stored values */
        }
      }
    }),
  );
}

let refreshedThisLoad = false;

/** On a page load (or refresh) of the site, update item level and combat power once from lostark.bible. */
export function useRosterRefresh(state: PlannerState, setState: (fn: (s: PlannerState) => PlannerState) => void) {
  const hasChars = state.characters.some((c) => c.name);
  useEffect(() => {
    if (!hasChars || refreshedThisLoad) return;
    refreshedThisLoad = true;
    void refreshFromRosters(state, setState);
  }, [hasChars]); // eslint-disable-line react-hooks/exhaustive-deps
}
