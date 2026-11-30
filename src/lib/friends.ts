import { useCallback, useEffect, useState } from "react";
import { RESET_SCHEDULE } from "../data/resets";
import { api, useAuth } from "./auth";
import { loadPlanner, rollover, type PlannerState } from "./planner";
import { lastDailyReset, lastWeeklyReset } from "./resets";

export interface Friend {
  code: string;
  name: string;
  picture: string;
  /** Their planner with this week's progress (older progress is cleared), or null if they have none. */
  planner: PlannerState | null;
  updatedAt: string | null;
}

interface FriendsResponse {
  code: string;
  friends: { code: string; name: string; picture: string; planner: unknown; updatedAt: string | null }[];
}

export const periodsNow = () => {
  const now = new Date();
  return { daily: lastDailyReset(now, RESET_SCHEDULE).getTime(), weekly: lastWeeklyReset(now, RESET_SCHEDULE).getTime() };
};

function toFriends(r: FriendsResponse): Friend[] {
  const periods = periodsNow();
  return r.friends.map((f) => {
    const p = loadPlanner(f.planner);
    return { ...f, planner: p ? rollover(p, periods) : null };
  });
}

/** The signed-in user's friend code and friends. Does nothing while signed out. */
export function useFriends() {
  const { status } = useAuth();
  const [code, setCode] = useState<string | null>(null);
  const [friends, setFriends] = useState<Friend[]>([]);
  const [state, setState] = useState<{ loading: boolean; error: string | null }>({ loading: false, error: null });

  const apply = (r: FriendsResponse) => {
    setCode(r.code);
    setFriends(toFriends(r));
  };

  const run = useCallback(async (req: () => Promise<FriendsResponse>) => {
    setState({ loading: true, error: null });
    try {
      apply(await req());
      setState({ loading: false, error: null });
      return true;
    } catch (e) {
      setState({ loading: false, error: e instanceof Error ? e.message : "Something went wrong" });
      return false;
    }
  }, []);

  const refresh = useCallback(() => run(() => api<FriendsResponse>("/api/friends")), [run]);
  const add = useCallback((c: string) => run(() => api<FriendsResponse>("/api/friends", { method: "POST", body: JSON.stringify({ code: c }) })), [run]);
  const remove = useCallback(
    (c: string) => run(() => api<FriendsResponse>(`/api/friends?code=${encodeURIComponent(c)}`, { method: "DELETE" })),
    [run],
  );

  useEffect(() => {
    if (status === "signed-in") void refresh();
  }, [status, refresh]);

  return { signedIn: status === "signed-in", code, friends, ...state, refresh, add, remove };
}
