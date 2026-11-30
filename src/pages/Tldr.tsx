import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { api, useAuth } from "../lib/auth";
import { BULLET_PREFIX, HEADING_PREFIX, prefixLines, renderMarkdown, wrapSelection, type Edit } from "../lib/markdown";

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
  const [preview, setPreview] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);

  /** Apply a formatting edit to the textarea and keep the selection on the edited text. */
  const apply = (fn: (text: string, start: number, end: number) => Edit) => {
    const el = area.current;
    if (!el) return;
    const next = fn(body, el.selectionStart, el.selectionEnd);
    setBody(next.text);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(next.start, next.end);
    });
  };
  const bold = () => apply((t, a, b) => wrapSelection(t, a, b, "**", "bold text"));
  const italic = () => apply((t, a, b) => wrapSelection(t, a, b, "*", "italic text"));
  const heading = () => apply((t, a, b) => prefixLines(t, a, b, "## ", HEADING_PREFIX));
  const dots = () => apply((t, a, b) => prefixLines(t, a, b, "- ", BULLET_PREFIX));

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === "b") {
      e.preventDefault();
      bold();
    } else if (mod && e.key.toLowerCase() === "i") {
      e.preventDefault();
      italic();
    } else if (e.key === "Enter" && !e.shiftKey && !mod) {
      // Continue a dot list on Enter; Enter on an empty dot ends the list.
      const el = e.currentTarget;
      const lineStart = body.lastIndexOf("\n", el.selectionStart - 1) + 1;
      const line = body.slice(lineStart, el.selectionStart);
      const m = /^(\s*[-*•]\s+)/.exec(line);
      if (!m || el.selectionStart !== el.selectionEnd) return;
      e.preventDefault();
      if (line.trim() === m[1].trim()) {
        apply((t, a) => ({ text: t.slice(0, lineStart) + t.slice(a), start: lineStart, end: lineStart }));
      } else {
        apply((t, a, b) => {
          const ins = "\n" + m[1];
          return { text: t.slice(0, a) + ins + t.slice(b), start: a + ins.length, end: a + ins.length };
        });
      }
    }
  };

  return (
    <form
      className="card tldr__note tldr__note--edit"
      onSubmit={(e) => {
        e.preventDefault();
        props.onSave({ ...props.note, title: title.trim(), body, updatedAt: new Date().toISOString() });
      }}
    >
      <input className="tldr__titleinput" autoFocus value={title} maxLength={120} placeholder="Title" onChange={(e) => setTitle(e.target.value)} aria-label="Title" />
      <div className="fmtbar" role="toolbar" aria-label="Formatting">
        <button type="button" className="fmtbtn" onClick={bold} title="Bold (Ctrl+B)" aria-label="Bold" disabled={preview}>
          <strong>B</strong>
        </button>
        <button type="button" className="fmtbtn" onClick={italic} title="Italic (Ctrl+I)" aria-label="Italic" disabled={preview}>
          <em>I</em>
        </button>
        <button type="button" className="fmtbtn" onClick={heading} title="Heading" aria-label="Heading" disabled={preview}>
          H
        </button>
        <button type="button" className="fmtbtn fmtbtn--wide" onClick={dots} title="Dot list" aria-label="Dot list" disabled={preview}>
          <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
            <circle cx="4" cy="5" r="1.6" fill="currentColor" />
            <circle cx="4" cy="10" r="1.6" fill="currentColor" />
            <circle cx="4" cy="15" r="1.6" fill="currentColor" />
            <path d="M8 5h9M8 10h9M8 15h9" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
          Dots
        </button>
        <div className="minitabs fmtbar__mode" role="tablist">
          <button type="button" role="tab" aria-selected={!preview} onClick={() => setPreview(false)}>
            Write
          </button>
          <button type="button" role="tab" aria-selected={preview} onClick={() => setPreview(true)}>
            Preview
          </button>
        </div>
      </div>
      {preview ? (
        <div className="tldr__body tldr__preview">{body.trim() ? renderMarkdown(body) : <p className="muted">Nothing to preview.</p>}</div>
      ) : (
        <textarea
          ref={area}
          className="notepad notepad--editor"
          value={body}
          maxLength={10_000}
          placeholder={"Notes, links…\n\n- Use Dots for a dot list\n**bold**, *italic*, ## Heading"}
          onChange={(e) => setBody(e.target.value)}
          onKeyDown={onKey}
          aria-label="Note"
        />
      )}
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
    <section className="page page--narrow page--tldr">
      <header className="page__head">
        <h1>TL;DR of latest news</h1>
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
              {n.body && <div className="tldr__body">{renderMarkdown(n.body)}</div>}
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
