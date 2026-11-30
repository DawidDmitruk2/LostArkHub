import { useState, type FormEvent } from "react";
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

function FriendCard({ friend, onRemove }: { friend: Friend; onRemove: () => void }) {
  const p = friend.planner;
  const chars = p?.characters ?? [];
  const rows = p ? chars.map((c) => ({ char: c, left: raidsLeft(p, c) })) : [];
  const totalLeft = rows.reduce((n, r) => n + r.left.length, 0);

  return (
    <article className="charcard friendcard">
      <header className="charcard__head">
        <span className="friendcard__avatar" aria-hidden="true">
          {friend.picture ? <img src={friend.picture} alt="" referrerPolicy="no-referrer" /> : (friend.name || "?").charAt(0)}
        </span>
        <div className="charcard__title">
          <h2>{friend.name || "Friend"}</h2>
          <p className="muted small">Updated {ago(friend.updatedAt)}</p>
        </div>
        <span className={`charcard__count ${chars.length && totalLeft === 0 ? "is-done" : ""}`} title="Raids left this week">
          {totalLeft} left
        </span>
        <button className="iconbtn" onClick={onRemove} aria-label={`Remove ${friend.name}`} title="Remove friend">
          ×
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
  const { status, startSignIn } = useAuth();
  const { code, friends, loading, error, add, remove, refresh } = useFriends();
  const [input, setInput] = useState("");
  const [copied, setCopied] = useState(false);

  if (status !== "signed-in") {
    return (
      <section className="page page--center">
        <h1>Friends</h1>
        <p className="muted">Sign in to add friends and see which raids they still have left this week.</p>
        {status === "signed-out" && (
          <button className="btn" onClick={startSignIn}>
            Sign in with Google
          </button>
        )}
      </section>
    );
  }

  const submit = async (e: FormEvent) => {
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
          <span className="small muted">Anyone with this code can see your name and planner.</span>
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
              <FriendCard key={f.code} friend={f} onRemove={() => void remove(f.code)} />
            ))}
          </div>
        </>
      )}
    </section>
  );
}
