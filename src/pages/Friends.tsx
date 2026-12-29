import { CloseIcon } from "../components/CloseIcon";
import { SignInNote } from "../components/SignInNote";
import { useState, type SubmitEvent } from "react";
import { useAuth } from "../lib/auth";
import { useFriends, type Friend } from "../lib/friends";
import { raidsLeft } from "../lib/planner";

const ago = (iso: string | null) => {
  if (!iso) return "never";
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const h = Math.round(mins / 60);
  return h < 48 ? `${h} h ago` : `${Math.round(h / 24)} days ago`;
};

/** A colour picked from the friend's code: looks random, but each friend always keeps the same one. */
export function avatarColor(seed: string): string {
  let h = 0;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  // 12 well-separated hues so neighbouring friends rarely look alike.
  return `hsl(${(h % 12) * 30 + 8} 55% 42%)`;
}

function FriendCard({ friend, onRemove, onRename }: { friend: Friend; onRemove: () => void; onRename: (name: string) => void }) {
  const [editing, setEditing] = useState(false);
  const p = friend.planner;
  const chars = p?.characters ?? [];
  const rows = p ? chars.map((c) => ({ char: c, left: raidsLeft(p, c) })) : [];
  const totalLeft = rows.reduce((n, r) => n + r.left.length, 0);

  return (
    <article className="charcard friendcard">
      <header className="charcard__head">
        <span className="friendcard__avatar" aria-hidden="true" style={{ background: avatarColor(friend.code) }}>
          {(friend.displayName.trim().charAt(0) || "?").toUpperCase()}
        </span>
        <div className="charcard__title">
          {editing ? (
            <input
              className="charcard__rename"
              autoFocus
              defaultValue={friend.renamed ? friend.displayName : ""}
              placeholder={friend.displayName}
              maxLength={32}
              aria-label="Friend's name"
              onBlur={(e) => {
                onRename(e.target.value);
                setEditing(false);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.currentTarget.blur();
                if (e.key === "Escape") setEditing(false);
              }}
            />
          ) : (
            <h2 className="friendcard__name" onDoubleClick={() => setEditing(true)} title="Double-click to rename">
              {friend.displayName}
              <button className="friendcard__edit" onClick={() => setEditing(true)} aria-label={`Rename ${friend.displayName}`} title="Rename">
                <svg viewBox="0 0 20 20" width="13" height="13" aria-hidden="true">
                  <path d="M13.5 3.5l3 3L7 16H4v-3z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
                </svg>
              </button>
            </h2>
          )}
          <p className="muted small">
            {editing ? "Leave empty to use their top character's name" : `Updated ${ago(friend.updatedAt)}`}
          </p>
        </div>
        <span className={`charcard__count ${chars.length && totalLeft === 0 ? "is-done" : ""}`} title="Raids left this week">
          {totalLeft} left
        </span>
        <button className="iconbtn" onClick={onRemove} aria-label={`Remove ${friend.displayName}`} title="Remove friend">
          <CloseIcon />
        </button>
      </header>
      {chars.length === 0 ? (
        <p className="empty">No characters in their planner yet.</p>
      ) : (
        <ul className="friendchars">
          {rows.map(({ char, left }) => (
            <li key={char.id}>
              <div className="friendchars__who">
                <strong>{char.name}</strong>
                <span className="muted small">{[char.className, char.ilvl].filter(Boolean).join(" · ")}</span>
              </div>
              {left.length === 0 ? (
                <span className="friendchars__done small">All done</span>
              ) : (
                <ul className="friendchars__raids">
                  {left.map((r) => (
                    <li key={r.raidId} className="leftchip" title={`${r.name} ${r.mode}: gate ${r.left.map((g) => g + 1).join(", ")} left`}>
                      {r.name} <small>{r.mode}</small>
                      <small className="leftchip__gates">{r.left.map((g) => `G${g + 1}`).join(" ")}</small>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}

export function Friends() {
  const { status, startSignIn, providers } = useAuth();
  const { code, friends, loading, error, add, remove, refresh, rename } = useFriends();
  const [input, setInput] = useState("");
  const [copied, setCopied] = useState(false);

  if (status !== "signed-in") {
    return (
      <section className="page page--center">
        <h1>Friends</h1>
        <p className="muted">Sign in to add friends and see which raids they still have left this week.</p>
        {status === "signed-out" && (
          <div className="addform__buttons">
            {providers.google && (
              <button className="btn" onClick={() => startSignIn("google")}>
                Sign in with Google
              </button>
            )}
            {providers.discord && (
              <button className="btn btn--ghost" onClick={() => startSignIn("discord")}>
                Sign in with Discord
              </button>
            )}
          </div>
        )}
        {status === "signed-out" && <SignInNote />}
      </section>
    );
  }

  const submit = async (e: SubmitEvent) => {
    e.preventDefault();
    if (await add(input)) setInput("");
  };

  const copy = async () => {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard blocked: the code is on screen anyway */
    }
  };

  return (
    <section className="page">
      <header className="page__head">
        <h1>Friends</h1>
        <p className="muted">See which raids your friends still have left this week, from their own planner.</p>
      </header>

      <div className="friendbar">
        <div className="card friendcode">
          <span className="small muted">Your friend code</span>
          <div className="friendcode__row">
            <code>{code ?? "········"}</code>
            <button className="btn btn--ghost" onClick={() => void copy()} disabled={!code}>
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
          <span className="small muted">Anyone with this code can see your planner (not your account name).</span>
        </div>
        <form className="card friendadd" onSubmit={submit}>
          <label className="field field--grow">
            <span className="small muted">Add a friend by their code</span>
            <input
              value={input}
              maxLength={12}
              placeholder="e.g. K7M2QX9P"
              onChange={(e) => setInput(e.target.value.toUpperCase())}
              autoCapitalize="characters"
              spellCheck={false}
            />
          </label>
          <button className="btn" type="submit" disabled={loading || input.replace(/[^A-Z0-9]/gi, "").length !== 8}>
            Add friend
          </button>
        </form>
      </div>
      {error && <p className="roster__error">{error}</p>}

      {friends.length === 0 ? (
        <div className="card planner__empty">
          <p>{loading ? "Loading friends…" : "No friends added yet."}</p>
          <p className="muted small">Share your code with a friend, and add theirs above.</p>
        </div>
      ) : (
        <>
          <div className="friends__tools">
            <button className="linkbtn small" onClick={() => void refresh()} disabled={loading}>
              {loading ? "Refreshing…" : "↻ Refresh"}
            </button>
          </div>
          <div className="charcards">
            {friends.map((f) => (
              <FriendCard
                key={f.code}
                friend={f}
                onRename={(name) => rename(f.code, name)}
                onRemove={() => {
                  rename(f.code, "");
                  void remove(f.code);
                }}
              />
            ))}
          </div>
        </>
      )}
    </section>
  );
}
