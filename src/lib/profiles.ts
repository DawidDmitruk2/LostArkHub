import { useEffect, useState } from "react";
import { PROFILE_VERSION, type Profile } from "./profile";
import type { RosterRegion } from "./roster";

/** A character's systems, or why there are none: not on lostark.bible, or the lookup failed. */
export type ProfileState = Profile | "missing" | "error";

const key = (c: { name: string; region: RosterRegion }) => `${c.region}/${c.name.toLowerCase()}`;
/** Kept until the page is closed, so switching tabs or characters doesn't look anyone up again. Never saved. */
const found = new Map<string, ProfileState>();
const asked = new Set<string>();
const listeners = new Set<() => void>();
/** lostark.bible refuses lookups that come too fast. */
const AT_ONCE = 2;
/** Seconds to wait after a refusal before trying that character again. */
const WAITS = [8, 15, 30];
const sleep = (seconds: number) => new Promise((done) => setTimeout(done, seconds * 1000));
const queue: { name: string; region: RosterRegion }[] = [];
let running = 0;

async function lookUp(c: { name: string; region: RosterRegion }): Promise<ProfileState> {
  try {
    let res: Response;
    for (let tries = 0; ; tries++) {
      res = await fetch(`/api/profile?region=${c.region}&name=${encodeURIComponent(c.name)}&v=${PROFILE_VERSION}`);
      if (res.status !== 429 || tries === WAITS.length) break;
      await sleep(WAITS[tries]);
    }
    if (res.status === 404) return "missing";
    const body = (await res.json()) as { profile?: Profile };
    return res.ok && body.profile ? body.profile : "error";
  } catch {
    return "error";
  }
}

function next() {
  while (running < AT_ONCE && queue.length) {
    const c = queue.shift()!;
    running++;
    void lookUp(c).then((state) => {
      running--;
      found.set(key(c), state);
      // Coming back to the Armory tries a failed one again.
      if (state === "error") asked.delete(key(c));
      listeners.forEach((tell) => tell());
      next();
    });
  }
}

/** Everyone's systems, in the same order; undefined while they're being looked up. `first` is the name to start with. */
export function useProfiles(roster: { name: string; region: RosterRegion }[], first: string | null): (ProfileState | undefined)[] {
  const [, redraw] = useState(0);
  useEffect(() => {
    const tell = () => redraw((n) => n + 1);
    listeners.add(tell);
    return () => void listeners.delete(tell);
  }, []);
  const who = roster.map(key).join();
  useEffect(() => {
    for (const { name, region } of roster) {
      const k = key({ name, region });
      if (asked.has(k)) continue;
      asked.add(k);
      queue.push({ name, region });
    }
    const at = queue.findIndex((c) => c.name === first);
    if (at > 0) queue.unshift(...queue.splice(at, 1));
    next();
  }, [who, first]); // eslint-disable-line react-hooks/exhaustive-deps
  return roster.map((c) => found.get(key(c)));
}
