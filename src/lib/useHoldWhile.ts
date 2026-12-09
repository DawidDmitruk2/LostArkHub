import { useEffect, useState } from "react";

/** How long a page waits on lostark.bible before showing what it has; the check keeps running and updates the page later. */
export const HOLD_MAX_MS = 15_000;

/** True while `waiting` is true, but for at most `maxMs`, so a slow request never hides the page for long. */
export function useHoldWhile(waiting: boolean, maxMs = HOLD_MAX_MS): boolean {
  const [timedOut, setTimedOut] = useState(false);
  useEffect(() => {
    if (!waiting) return;
    const t = setTimeout(() => setTimedOut(true), maxMs);
    return () => clearTimeout(t);
  }, [waiting, maxMs]);
  return waiting && !timedOut;
}
