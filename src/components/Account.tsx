import { useEffect, useRef, useState } from "react";
import { useAuth } from "../lib/auth";
import { Modal } from "./Modal";
import { SignInNote } from "./SignInNote";
import { linkHandler } from "../lib/router";

const timeFmt = new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit" });

function GoogleLogo() {
  return (
    <svg viewBox="0 0 48 48" width="16" height="16" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

function DiscordLogo() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
      <path
        fill="#5865F2"
        d="M20.3 4.4A19.6 19.6 0 0 0 15.4 3l-.6 1.3a18.2 18.2 0 0 0-5.6 0L8.6 3a19.5 19.5 0 0 0-4.9 1.5C.6 9.1-.3 13.6.1 18a19.8 19.8 0 0 0 6 3l1.3-2.1a12.8 12.8 0 0 1-2-1l.5-.4a14 14 0 0 0 12.2 0l.5.4c-.6.4-1.3.7-2 1l1.3 2.1a19.7 19.7 0 0 0 6-3c.5-5.1-.8-9.6-3.6-13.6ZM8 15.3c-1.2 0-2.2-1.1-2.2-2.4S6.8 10.5 8 10.5s2.2 1.1 2.2 2.4-1 2.4-2.2 2.4Zm8 0c-1.2 0-2.2-1.1-2.2-2.4s1-2.4 2.2-2.4 2.2 1.1 2.2 2.4-1 2.4-2.2 2.4Z"
      />
    </svg>
  );
}

/** "Sign in" opens a small menu: continue with Google or with Discord. */
function SignInButton({ disabled }: { disabled?: boolean }) {
  const { startSignIn, providers } = useAuth();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  return (
    <div className="signinbox" ref={box}>
      <button
        className="signin"
        onClick={() => setOpen((o) => !o)}
        disabled={disabled}
        aria-haspopup="menu"
        aria-expanded={open}
        title={disabled ? "Sign-in isn't set up on this server yet" : "Sign in to save your characters across devices"}
      >
        Sign in
        <svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true">
          <path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open && (
        <div className="menu signinmenu" role="menu">
          <p className="muted small">Save your characters and planner across devices.</p>
          <button role="menuitem" className="signinmenu__item" onClick={() => startSignIn("google")} disabled={!providers.google}>
            <span className="signinmenu__logo">
              <GoogleLogo />
            </span>
            Continue with Google
          </button>
          <button
            role="menuitem"
            className="signinmenu__item"
            onClick={() => startSignIn("discord")}
            disabled={!providers.discord}
            title={providers.discord ? undefined : "Discord sign-in isn't set up yet"}
          >
            <span className="signinmenu__logo">
              <DiscordLogo />
            </span>
            Continue with Discord
          </button>
          <SignInNote onNavigate={() => setOpen(false)} />
        </div>
      )}
    </div>
  );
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
  const { status, user, signOut, deleteAccount, error, sync } = useAuth();
  const [open, setOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const onDelete = async () => {
    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteAccount();
      setConfirmDelete(false);
    } catch (e) {
      setDeleteError(e instanceof Error ? e.message : "Couldn't delete the account");
    } finally {
      setDeleting(false);
    }
  };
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
        <SignInButton disabled />
      </div>
    );
  }

  if (status === "signed-out" || !user) {
    return (
      <div className="account">
        <SignInButton />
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
          <a
            role="menuitem"
            href="/friends"
            className="menu__item"
            onClick={(e) => {
              linkHandler("/friends")(e);
              setOpen(false);
            }}
          >
            <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
              <circle cx="7.5" cy="7" r="3" fill="none" stroke="currentColor" strokeWidth="1.6" />
              <path d="M2 16.5c.6-2.8 2.8-4.3 5.5-4.3s4.9 1.5 5.5 4.3" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
              <path d="M13.5 4.6a2.6 2.6 0 0 1 0 5M15 12.6c1.6.5 2.6 1.8 3 3.9" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
            Friends
            <span className="muted small menu__hint">See raids they have left</span>
          </a>
          <button role="menuitem" className="btn btn--ghost menu__signout" onClick={() => void signOut()}>
            Sign out
          </button>
          <button
            role="menuitem"
            className="menu__delete"
            onClick={() => {
              setDeleteError(null);
              setConfirmDelete(true);
              setOpen(false);
            }}
          >
            Delete account
          </button>
        </div>
      )}
      {confirmDelete && (
        <Modal label="Delete account" eyebrow="Account" title="Delete your account?" onClose={() => !deleting && setConfirmDelete(false)} danger>
          <div className="delacct">
            <p>
              This permanently deletes the account <strong>{user.email || user.name}</strong>. It can't be undone.
            </p>
            <div>
              <p className="delacct__label">Deleted from our servers</p>
              <ul>
                <li>Your synced planner, builds, raid groups, notes and saved logs</li>
                <li>Your friend code and friends list, so friends no longer see your planner</li>
                <li>Every sign-in, so you're signed out on all your devices</li>
              </ul>
            </div>
            <div>
              <p className="delacct__label">Not deleted</p>
              <ul>
                <li>Shared raid group links. They expire on their own after 180 days.</li>
                <li>
                  The copy saved in this browser. If you sign in again later, it is uploaded to a new account. To remove it,
                  clear this site's data: click the icon left of the address bar, then <em>Cookies and site data</em> (or{" "}
                  <em>Site settings → Delete data</em>) in Chrome and Edge, or <em>Clear cookies and site data</em> in
                  Firefox. Clearing all cookies and site data in your browser settings works too.
                </li>
              </ul>
            </div>
            {deleteError && <p className="delacct__error">{deleteError}</p>}
            <div className="delacct__actions">
              <button className="btn btn--ghost" onClick={() => setConfirmDelete(false)} disabled={deleting}>
                Cancel
              </button>
              <button className="btn btn--delete" onClick={() => void onDelete()} disabled={deleting}>
                {deleting ? "Deleting…" : "Delete forever"}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
