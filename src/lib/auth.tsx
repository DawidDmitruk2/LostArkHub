import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { applyRemote, onChange, snapshot, type UserData } from "./store";
import { hasUnsaved, markDirty, markSynced } from "./syncState";

export interface User {
  name: string;
  email: string;
  picture: string;
  /** May edit site-wide content such as the TL;DR notes. */
  admin?: boolean;
}

export type SyncStatus = "idle" | "syncing" | "synced" | "error";
export type Provider = "google" | "discord";

interface AuthState {
  /** "unavailable" when the backend isn't configured (e.g. plain `vite dev`). */
  status: "loading" | "unavailable" | "signed-out" | "signed-in";
  user: User | null;
  sync: SyncStatus;
  lastSynced: Date | null;
  clientId: string | null;
  /** Which sign-in providers this server offers. */
  providers: { google: boolean; discord: boolean };
  /** Go to Google's or Discord's sign-in page; the browser comes back to /auth/callback. */
  startSignIn: (provider?: Provider) => void;
  /** Saves waiting edits to the account right away; false if that didn't work. */
  saveNow: () => Promise<boolean>;
  signOut: () => Promise<void>;
  /** Permanently deletes the account and its synced data on the server, then signs out. Throws if it fails. */
  deleteAccount: () => Promise<void>;
  error: string | null;
}

const CALLBACK_PATH = "/auth/callback";
const RETURN_KEY = "lah.signin.return";
/** Edits are saved to the account after this long without another one (or when the tab is hidden or closed). */
const SAVE_DELAY = 5000;
/** Browsers refuse bigger bodies for requests that outlive the page. */
const KEEPALIVE_MAX = 60_000;

const AuthContext = createContext<AuthState | null>(null);

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    credentials: "same-origin",
    ...init,
    headers: { "content-type": "application/json", ...init?.headers },
  });
  if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? `HTTP ${res.status}`);
  return res.json() as Promise<T>;
}

interface AuthConfig {
  enabled: boolean;
  googleClientId: string | null;
  discord?: boolean;
}

interface Stored {
  data: UserData | null;
  updatedAt: string | null;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthState["status"]>("loading");
  const [user, setUser] = useState<User | null>(null);
  const [clientId, setClientId] = useState<string | null>(null);
  const [providers, setProviders] = useState({ google: false, discord: false });
  const [sync, setSync] = useState<SyncStatus>("idle");
  const [lastSynced, setLastSynced] = useState<Date | null>(null);
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** When the account data this tab loaded or saved last was written. */
  const base = useRef<string | null>(null);
  /** What the account holds, as far as this tab knows: an edit that changes nothing isn't saved again. */
  const lastSaved = useRef<string | null>(null);
  /** Whether the account's data has been loaded; before that, saving could overwrite it. */
  const loaded = useRef(false);

  // Discover whether sign-in exists and whether we already have a session.
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        // On the sign-in callback, the redirect has to set the session cookie first.
        if (window.location.pathname === CALLBACK_PATH) await finishRedirect();
        const me = await api<{ user: User | null; config?: AuthConfig }>("/api/auth/me");
        if (!alive) return;
        // While a new version rolls out, an older server may still answer without the config.
        const cfg = me.config ?? (await api<AuthConfig>("/api/auth/config"));
        if (!alive) return;
        if (!cfg.enabled || (!cfg.googleClientId && !cfg.discord)) return setStatus("unavailable");
        setClientId(cfg.googleClientId);
        setProviders({ google: !!cfg.googleClientId, discord: !!cfg.discord });
        setUser(me.user);
        setStatus(me.user ? "signed-in" : "signed-out");
      } catch {
        if (alive) setStatus("unavailable");
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const push = useCallback(async (closing = false): Promise<boolean> => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const body = JSON.stringify({ data: snapshot() });
    if (body === lastSaved.current) {
      markSaved();
      setSync("synced");
      return true;
    }
    setSync("syncing");
    try {
      const saved = await api<Stored>("/api/data", { method: "PUT", body, keepalive: closing && new TextEncoder().encode(body).length < KEEPALIVE_MAX });
      lastSaved.current = body;
      base.current = saved.updatedAt;
      // Someone edited their roster in Discord while this tab was open: show that version here too.
      const edited = (d: UserData | null | undefined) => (d?.rosterCard as { editedAt?: number } | undefined)?.editedAt ?? 0;
      if (edited(saved.data) > edited(snapshot())) {
        applyRemote({ rosterCard: saved.data!.rosterCard });
        if (!timer.current) lastSaved.current = JSON.stringify({ data: snapshot() });
      }
      markSaved();
      setLastSynced(saved.updatedAt ? new Date(saved.updatedAt) : new Date());
      setSync(timer.current ? "syncing" : "synced");
      return true;
    } catch {
      setSync("error");
      return false;
    }

    /** Edits made while the save was running are still waiting. */
    function markSaved() {
      markSynced(base.current, timer.current !== null);
    }
  }, []);

  // When signed in: pull account data once (account wins, unless this browser has edits it couldn't save last time; if
  // it's empty, upload what's here), then push local edits after a short pause.
  useEffect(() => {
    if (status !== "signed-in") return;
    let alive = true;
    lastSaved.current = null;
    loaded.current = false;
    setSync("syncing");
    api<Stored>("/api/data")
      .then((stored) => {
        if (!alive) return;
        base.current = stored.updatedAt;
        loaded.current = true;
        if (hasUnsaved(stored.updatedAt)) {
          void push();
        } else if (stored.data && Object.keys(stored.data).length) {
          if (timer.current) clearTimeout(timer.current);
          timer.current = null;
          applyRemote(stored.data);
          lastSaved.current = JSON.stringify({ data: snapshot() });
          markSynced(stored.updatedAt);
          setLastSynced(stored.updatedAt ? new Date(stored.updatedAt) : null);
          setSync("synced");
        } else {
          void push();
        }
      })
      .catch(() => alive && setSync("error"));

    const off = onChange((_key, origin) => {
      if (origin !== "local") return;
      if (timer.current) clearTimeout(timer.current);
      setSync("syncing");
      markDirty();
      timer.current = setTimeout(() => void push(), SAVE_DELAY);
    });
    // Don't wait when the tab is hidden or closed.
    const onHide = () => document.visibilityState === "hidden" && timer.current && void push(true);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      alive = false;
      off();
      document.removeEventListener("visibilitychange", onHide);
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
    };
  }, [status, push]);

  /**
   * Back from sign-in, then return to the page sign-in started on. Google: post the ID token from the URL fragment.
   * Discord: the server already started the session; the fragment only carries an error, if any.
   */
  async function finishRedirect() {
    const params = new URLSearchParams(window.location.hash.slice(1));
    const back = sessionStorage.getItem(RETURN_KEY) || "/";
    sessionStorage.removeItem(RETURN_KEY);
    window.history.replaceState(null, "", back);
    window.dispatchEvent(new PopStateEvent("popstate"));
    if (params.get("provider") === "discord") {
      if (params.get("error")) setError(params.get("error"));
      return;
    }
    const credential = params.get("id_token");
    if (!credential) {
      if (params.get("error") && params.get("error") !== "access_denied") setError("Google sign-in failed");
      return;
    }
    try {
      await api("/api/auth/google", { method: "POST", body: JSON.stringify({ credential, state: params.get("state") ?? "" }) });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Sign-in failed");
    }
  }

  const startSignIn = useCallback((provider: Provider = "google") => {
    sessionStorage.setItem(RETURN_KEY, window.location.pathname + window.location.search);
    window.location.assign(provider === "discord" ? "/api/auth/discord/start" : "/api/auth/google/start");
  }, []);

  const saveNow = useCallback(async () => loaded.current && (await push()), [push]);

  const signOut = useCallback(async () => {
    if (timer.current) await push();
    await api("/api/auth/logout", { method: "POST" }).catch(() => undefined);
    setUser(null);
    setSync("idle");
    setLastSynced(null);
    setStatus("signed-out");
  }, [push]);

  const deleteAccount = useCallback(async () => {
    // Drop any pending upload: it would recreate the data we're about to delete.
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    await api("/api/account", { method: "DELETE" });
    setUser(null);
    setSync("idle");
    setLastSynced(null);
    setStatus("signed-out");
  }, []);

  return (
    <AuthContext.Provider value={{ status, user, sync, lastSynced, clientId, providers, startSignIn, saveNow, signOut, deleteAccount, error }}>
      {children}
    </AuthContext.Provider>
  );
}
