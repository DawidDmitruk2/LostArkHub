import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { applyRemote, onChange, snapshot, type UserData } from "./store";

export interface User {
  name: string;
  email: string;
  picture: string;
}

export type SyncStatus = "idle" | "syncing" | "synced" | "error";

interface AuthState {
  /** "unavailable" when the backend isn't configured (e.g. plain `vite dev`). */
  status: "loading" | "unavailable" | "signed-out" | "signed-in";
  user: User | null;
  sync: SyncStatus;
  lastSynced: Date | null;
  clientId: string | null;
  signInWithCredential: (credential: string) => Promise<void>;
  signOut: () => Promise<void>;
  error: string | null;
}

const AuthContext = createContext<AuthState | null>(null);

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}

async function api<T>(path: string, init?: RequestInit): Promise<T> {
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
  const [sync, setSync] = useState<SyncStatus>("idle");
  const [lastSynced, setLastSynced] = useState<Date | null>(null);
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Discover whether sign-in exists and whether we already have a session.
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const cfg = await api<{ enabled: boolean; googleClientId: string | null }>("/api/auth/config");
        if (!alive) return;
        if (!cfg.enabled || !cfg.googleClientId) return setStatus("unavailable");
        setClientId(cfg.googleClientId);
        const me = await api<{ user: User | null }>("/api/auth/me");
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

  const signInWithCredential = useCallback(async (credential: string) => {
    setError(null);
    try {
      const res = await api<{ user: User }>("/api/auth/google", { method: "POST", body: JSON.stringify({ credential }) });
      setUser(res.user);
      setStatus("signed-in");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Sign-in failed");
    }
  }, []);

  const signOut = useCallback(async () => {
    if (timer.current) {
      clearTimeout(timer.current);
      await push();
    }
    await api("/api/auth/logout", { method: "POST" }).catch(() => undefined);
    window.google?.accounts.id.disableAutoSelect();
    setUser(null);
    setSync("idle");
    setLastSynced(null);
    setStatus("signed-out");
  }, [push]);

  return (
    <AuthContext.Provider value={{ status, user, sync, lastSynced, clientId, signInWithCredential, signOut, error }}>
      {children}
    </AuthContext.Provider>
  );
}

/* ---- Google Identity Services script ---- */

interface GsiButtonOptions {
  type?: "standard" | "icon";
  theme?: "outline" | "filled_blue" | "filled_black";
  size?: "large" | "medium" | "small";
  shape?: "pill" | "rectangular" | "circle" | "square";
  text?: "signin_with" | "signin" | "continue_with";
  logo_alignment?: "left" | "center";
  locale?: string;
}

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize(opts: { client_id: string; callback: (r: { credential: string }) => void; ux_mode?: "popup"; use_fedcm_for_prompt?: boolean }): void;
          renderButton(el: HTMLElement, opts: GsiButtonOptions): void;
          disableAutoSelect(): void;
        };
      };
    };
  }
}

let gsiPromise: Promise<void> | null = null;

export function loadGoogleScript(): Promise<void> {
  if (window.google?.accounts) return Promise.resolve();
  gsiPromise ??= new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://accounts.google.com/gsi/client";
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => {
      gsiPromise = null;
      reject(new Error("Couldn't load Google sign-in"));
    };
    document.head.appendChild(s);
  });
  return gsiPromise;
}
