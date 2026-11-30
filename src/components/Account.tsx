import { useEffect, useRef, useState } from "react";
import { loadGoogleScript, useAuth } from "../lib/auth";

const timeFmt = new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit" });

function GoogleButton() {
  const { clientId, signInWithCredential } = useAuth();
  const ref = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!clientId) return;
    let alive = true;
    loadGoogleScript()
      .then(() => {
        if (!alive || !ref.current || !window.google) return;
        window.google.accounts.id.initialize({
          client_id: clientId,
          callback: (r) => void signInWithCredential(r.credential),
          ux_mode: "popup",
        });
        window.google.accounts.id.renderButton(ref.current, {
          type: "standard",
          theme: "filled_black",
          size: "medium",
          shape: "pill",
          text: "signin",
          logo_alignment: "left",
          locale: "en",
        });
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [clientId, signInWithCredential]);

  if (failed) return <span className="muted small">Sign-in unavailable</span>;
  return <div ref={ref} className="gbutton" aria-label="Sign in with Google" />;
}

function SyncBadge() {
  const { sync, lastSynced } = useAuth();
  const label =
    sync === "syncing"
      ? "Saving…"
      : sync === "error"
        ? "Couldn't sync. Changes are kept on this device."
        : lastSynced
          ? `Saved to your account · ${timeFmt.format(lastSynced)}`
          : "Saved to your account";
  return (
    <p className={`sync sync--${sync}`}>
      <span className="sync__dot" />
      {label}
    </p>
  );
}

export function Account() {
  const { status, user, signOut, error, sync } = useAuth();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  if (status === "loading") return <div className="account" aria-hidden="true" />;
  if (status === "unavailable") {
    return (
      <div className="account">
        <button className="btn btn--ghost signin-off" disabled title="Google sign-in isn't set up on this server yet">
          Sign in with Google
        </button>
      </div>
    );
  }

  if (status === "signed-out" || !user) {
    return (
      <div className="account">
        <GoogleButton />
        {error && <span className="account__error">{error}</span>}
      </div>
    );
  }

  const initial = (user.name || user.email || "?").charAt(0).toUpperCase();
  return (
    <div className="account" ref={box}>
      <button className="avatarbtn" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)} title={user.name}>
        {user.picture ? <img src={user.picture} alt="" referrerPolicy="no-referrer" /> : <span>{initial}</span>}
        <span className={`avatarbtn__status avatarbtn__status--${sync}`} aria-hidden="true" />
      </button>
      {open && (
        <div className="menu" role="menu">
          <div className="menu__user">
            <strong>{user.name || "Signed in"}</strong>
            {user.email && <span className="muted small">{user.email}</span>}
          </div>
          <SyncBadge />
          <p className="muted small">Your characters, planner and saved builds are kept in sync across devices.</p>
          <button role="menuitem" className="btn btn--ghost menu__signout" onClick={() => void signOut()}>
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}
