import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { applyRemote, onChange, snapshot, type UserData } from "./store";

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
  signOut: () => Promise<void>;
  /** Permanently deletes the account and its synced data on the server, then signs out. Throws if it fails. */
  deleteAccount: () => Promise<void>;
  error: string | null;
}

const CALLBACK_PATH = "/auth/callback";
const RETURN_KEY = "lah.signin.return";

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

  // Discover whether sign-in exists and whether we already have a session.
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        // Ask for the session alongside the config instead of after it (one round trip less per page load).
        // On the sign-in callback it has to wait until the redirect has set the cookie.
        const onCallback = window.location.pathname === CALLBACK_PATH;
        const early = onCallback ? null : api<{ user: User | null }>("/api/auth/me");
        early?.catch(() => {});
        const cfg = await api<{ enabled: boolean; googleClientId: string | null; discord?: boolean }>("/api/auth/config");
        if (!alive) return;
        if (!cfg.enabled || (!cfg.googleClientId && !cfg.discord)) return setStatus("unavailable");
        setClientId(cfg.googleClientId);
        setProviders({ google: !!cfg.googleClientId, discord: !!cfg.discord });
        if (onCallback) await finishRedirect();
        if (!alive) return;
        const me = await (early ?? api<{ user: User | null }>("/api/auth/me"));
        if (!alive) return;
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

  const push = useCallback(async () => {
    setSync("syncing");
    try {
      const saved = await api<Stored>("/api/data", { method: "PUT", body: JSON.stringify({ data: snapshot() }) });
      setLastSynced(saved.updatedAt ? new Date(saved.updatedAt) : new Date());
      setSync("synced");
    } catch {
      setSync("error");
    }
  }, []);

  // When signed in: pull account data once (account wins; if it's empty, upload what's here),
  // then push local edits after a short pause.
  useEffect(() => {
    if (status !== "signed-in") return;
    let alive = true;
    setSync("syncing");
    api<Stored>("/api/data")
      .then((stored) => {
        if (!alive) return;
        if (stored.data && Object.keys(stored.data).length) {
          applyRemote(stored.data);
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
      timer.current = setTimeout(() => void push(), 800);
    });
    return () => {
      alive = false;
      off();
      if (timer.current) clearTimeout(timer.current);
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
    sessionStorage.setItem(RETURN_KEY, window.location.pathname);
    window.location.assign(provider === "discord" ? "/api/auth/discord/start" : "/api/auth/google/start");
  }, []);

  const signOut = useCallback(async () => {
    if (timer.current) {
      clearTimeout(timer.current);
      await push();
    }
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
    <AuthContext.Provider value={{ status, user, sync, lastSynced, clientId, providers, startSignIn, signOut, deleteAccount, error }}>
      {children}
    </AuthContext.Provider>
  );
}
