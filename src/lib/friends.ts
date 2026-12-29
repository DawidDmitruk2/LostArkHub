import { useCallback, useEffect, useState } from "react";
import { RESET_SCHEDULE } from "../data/resets";
import { api, useAuth } from "./auth";
import { loadPlanner, rollover, type PlannerState } from "./planner";
import { lastDailyReset, lastWeeklyReset } from "./resets";
import { useStored } from "./store";

export interface Friend {
  code: string;
  /** Not shared by the server any more (account names stay private); kept for older responses. */
  name: string;
  /** What to call them: your nickname for them, else their highest item level character, else "Friend <code>". */
  displayName: string;
  /** True when `displayName` is a nickname you set. */
  renamed: boolean;
  picture: string;
  /** Their planner with this week's progress (older progress is cleared), or null if they have none. */
  planner: PlannerState | null;
  updatedAt: string | null;
}

export interface FriendsResponse {
  code: string;
  friends: { code: string; name: string; picture: string; planner: unknown; updatedAt: string | null }[];
}

export const periodsNow = () => {
  const now = new Date();
  return { daily: lastDailyReset(now, RESET_SCHEDULE).getTime(), weekly: lastWeeklyReset(now, RESET_SCHEDULE).getTime() };
};

/** Name of the planner's highest item level character, if any. */
export function topCharacterName(p: PlannerState | null): string | null {
  const best = [...(p?.characters ?? [])].sort((a, b) => (b.ilvl ?? 0) - (a.ilvl ?? 0))[0];
  return best?.name ?? null;
}

type Nicknames = Record<string, string>;
const loadNicknames = (v: unknown): Nicknames | null =>
  v && typeof v === "object" && !Array.isArray(v)
    ? Object.fromEntries(Object.entries(v).filter((e): e is [string, string] => typeof e[1] === "string"))
    : null;

export function toFriends(r: FriendsResponse, nicknames: Nicknames): Friend[] {
  const periods = periodsNow();
  return r.friends.map((f) => {
    const p = loadPlanner(f.planner);
    const planner = p ? rollover(p, periods) : null;
    const nick = nicknames[f.code]?.trim();
    return { ...f, planner, displayName: nick || topCharacterName(planner) || `Friend ${f.code.slice(0, 4)}`, renamed: !!nick };
  });
}

const FRIENDS_POLL = 120_000;

/** The signed-in user's friend code and friends. Does nothing while signed out. */
export function useFriends() {
  const { status } = useAuth();
  const [code, setCode] = useState<string | null>(null);
  const [raw, setRaw] = useState<FriendsResponse["friends"]>([]);
  const [nicknames, setNicknames] = useStored<Nicknames>("friendNames", () => ({}), loadNicknames);
  const friends = toFriends({ code: code ?? "", friends: raw }, nicknames);
  const [state, setState] = useState<{ loading: boolean; error: string | null }>({ loading: false, error: null });

  const apply = (r: FriendsResponse) => {
    setCode(r.code);
    setRaw(r.friends);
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

  // Keep friends' progress current: re-check quietly every 2 minutes while the tab is visible, and when you come back to it.
  useEffect(() => {
    if (status !== "signed-in") return;
    let last = Date.now();
    const quiet = () => {
      if (document.visibilityState !== "visible") return;
      last = Date.now();
      api<FriendsResponse>("/api/friends")
        .then(apply)
        .catch(() => undefined);
    };
    const id = setInterval(quiet, FRIENDS_POLL);
    // Coming back to the tab: refresh unless we just did.
    const onShow = () => Date.now() - last > 10_000 && quiet();
    document.addEventListener("visibilitychange", onShow);
    window.addEventListener("focus", onShow);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onShow);
      window.removeEventListener("focus", onShow);
    };
  }, [status]);

  /** Set a nickname for a friend; an empty name goes back to their top character's name. */
  const rename = useCallback(
    (c: string, name: string) =>
      setNicknames((n) => {
        const next = { ...n };
        if (name.trim()) next[c] = name.trim().slice(0, 32);
        else delete next[c];
        return next;
      }),
    [setNicknames],
  );

  return { signedIn: status === "signed-in", code, friends, ...state, refresh, add, remove, rename };
}
