import { useEffect, useState } from "react";
import { api, useAuth } from "../lib/auth";
import { applyRemote } from "../lib/store";
import { Modal } from "./Modal";
import { SignInNote } from "./SignInNote";

/** Opened from the bot (/planner?discord=<code>): connects the Discord user who asked to the signed-in account. */
export function DiscordConnect() {
  const { status, providers, startSignIn, saveNow } = useAuth();
  const [code, setCode] = useState(() => (typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("discord")));
  const [who, setWho] = useState<{ name: string; linked: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!code || status !== "signed-in") return;
    api<{ name: string; linked: boolean }>(`/api/discord/link?code=${encodeURIComponent(code)}`)
      .then((w) => {
        setWho(w);
        if (w.linked) setDone(true);
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Something went wrong"));
  }, [code, status]);

  if (!code || status === "loading" || status === "unavailable") return null;
  const close = () => {
    window.history.replaceState(null, "", window.location.pathname);
    setCode(null);
  };
  const connect = async () => {
    try {
      const { rosterCard } = await api<{ rosterCard: unknown }>("/api/discord/link", { method: "POST", body: JSON.stringify({ code }) });
      if (rosterCard) applyRemote({ rosterCard }); // May be what they wrote in Discord before.
      await saveNow();
      setDone(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    }
  };
  return (
    <Modal label="Connect Discord" eyebrow="Discord bot" title="Connect Discord" onClose={close}>
      <div className="sharebox">
        {error ? (
          <p className="roster__error">{error}</p>
        ) : status === "signed-out" ? (
          <>
            <p>Sign in, so the bot can find your roster.</p>
            <div className="sharebox__row">
              {providers.discord && (
                <button className="btn" onClick={() => startSignIn("discord")}>
                  Sign in with Discord
                </button>
              )}
              {providers.google && (
                <button className="btn btn--ghost" onClick={() => startSignIn("google")}>
                  Sign in with Google
                </button>
              )}
            </div>
            <SignInNote />
          </>
        ) : done ? (
          <p>
            Connected. Add your characters to the planner, then use <code>/roster</code> in Discord.
          </p>
        ) : who ? (
          <>
            <p>
              Connect the Discord account <strong>{who.name}</strong> to your account here? They'll be able to post and edit your roster in Discord.
            </p>
            <p className="muted small">Only continue if this is your own Discord account.</p>
            <div className="sharebox__row">
              <button className="btn" onClick={() => void connect()}>
                Connect
              </button>
              <button className="btn btn--ghost" onClick={close}>
                Cancel
              </button>
            </div>
          </>
        ) : (
          <p className="muted">Loading…</p>
        )}
      </div>
    </Modal>
  );
}
