import { useEffect, useState } from "react";
import { api, useAuth } from "../lib/auth";
import { linkify } from "../lib/linkify";

interface Note {
  id: string;
  title: string;
  body: string;
  updatedAt: string;
}

interface TldrResponse {
  notes: Note[];
  updatedAt: string | null;
  canEdit: boolean;
}

const dateFmt = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" });
const uid = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Math.random()).slice(2));

function NoteEditor(props: { note: Note; onSave: (n: Note) => void; onCancel: () => void; saving: boolean }) {
  const [title, setTitle] = useState(props.note.title);
  const [body, setBody] = useState(props.note.body);
  return (
    <form
      className="card tldr__note tldr__note--edit"
      onSubmit={(e) => {
        e.preventDefault();
        props.onSave({ ...props.note, title: title.trim(), body, updatedAt: new Date().toISOString() });
      }}
    >
      <input className="tldr__titleinput" autoFocus value={title} maxLength={120} placeholder="Title" onChange={(e) => setTitle(e.target.value)} aria-label="Title" />
      <textarea className="notepad notepad--short" value={body} maxLength={10_000} placeholder="Notes, links…" onChange={(e) => setBody(e.target.value)} aria-label="Note" />
      <div className="addform__buttons">
        <button className="btn" type="submit" disabled={props.saving || (!title.trim() && !body.trim())}>
          {props.saving ? "Saving…" : "Save"}
        </button>
        <button className="btn btn--ghost" type="button" onClick={props.onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

export function Tldr() {
  const { status } = useAuth();
  const [data, setData] = useState<TldrResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<Note | null>(null);
  const [saving, setSaving] = useState(false);

  // Reload when sign-in settles so the owner gets edit controls.
  useEffect(() => {
    if (status === "loading") return;
    api<TldrResponse>("/api/tldr")
      .then(setData)
      .catch((e) => setError(e instanceof Error ? e.message : "Couldn't load notes"));
  }, [status]);

  const save = async (notes: Note[]) => {
    setSaving(true);
    try {
      setData(await api<TldrResponse>("/api/tldr", { method: "PUT", body: JSON.stringify({ notes }) }));
      setEditing(null);
      setDraft(null);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save");
    } finally {
      setSaving(false);
    }
  };

  const notes = data?.notes ?? [];
  const canEdit = !!data?.canEdit;
  const move = (i: number, d: number) => {
    const next = [...notes];
    const [n] = next.splice(i, 1);
    next.splice(i + d, 0, n);
    void save(next);
  };

  return (
    <section className="page page--narrow">
      <header className="page__head">
        <h1>TL;DR</h1>
        <p className="muted">Short notes on what matters right now.</p>
      </header>

      {error && <p className="roster__error">{error}</p>}
      {!data && !error && <p className="empty">Loading…</p>}
      {data && notes.length === 0 && !draft && <p className="empty">Nothing here yet.</p>}

      {canEdit && !draft && (
        <button className="addbtn" onClick={() => setDraft({ id: uid(), title: "", body: "", updatedAt: "" })}>
          + Add note
        </button>
      )}
      {draft && <NoteEditor note={draft} saving={saving} onCancel={() => setDraft(null)} onSave={(n) => void save([n, ...notes])} />}

      <div className="tldr">
        {notes.map((n, i) =>
          editing === n.id ? (
            <NoteEditor key={n.id} note={n} saving={saving} onCancel={() => setEditing(null)} onSave={(next) => void save(notes.map((x) => (x.id === n.id ? next : x)))} />
          ) : (
            <article key={n.id} className="card tldr__note">
              <header className="tldr__head">
                {n.title && <h2>{n.title}</h2>}
                <time className="muted small" dateTime={n.updatedAt}>
                  {n.updatedAt ? dateFmt.format(new Date(n.updatedAt)) : ""}
                </time>
              </header>
              {n.body && <p className="tldr__body">{linkify(n.body)}</p>}
              {canEdit && (
                <div className="tldr__tools">
                  <button className="linkbtn small" onClick={() => setEditing(n.id)}>
                    Edit
                  </button>
                  <button className="linkbtn small" disabled={i === 0 || saving} onClick={() => move(i, -1)}>
                    Move up
                  </button>
                  <button className="linkbtn small" disabled={i === notes.length - 1 || saving} onClick={() => move(i, 1)}>
                    Move down
                  </button>
                  <button className="linkbtn small tldr__delete" disabled={saving} onClick={() => void save(notes.filter((x) => x.id !== n.id))}>
                    Delete
                  </button>
                </div>
              )}
            </article>
          ),
        )}
      </div>
    </section>
  );
}
