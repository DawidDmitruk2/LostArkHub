import { useEffect } from "react";
import type { PlannerState } from "./planner";
import { refreshFromRosters } from "./rosterSync";

export { refreshFromRosters };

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
