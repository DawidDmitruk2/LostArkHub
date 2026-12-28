import { useState, type SubmitEvent } from "react";
import { Modal } from "./Modal";

export interface EntryField {
  key: string;
  label: string;
  /** `lines`: one entry per line. `icon`: picks from `options`, shown as item icons. */
  type?: "text" | "url" | "lines" | "area" | "select" | "check" | "icon";
  options?: readonly string[];
  max?: number;
  optional?: boolean;
  placeholder?: string;
}
export type EntryValues = Record<string, string | boolean>;

/** Lines of a `lines` field, trimmed and without empty ones. */
export const toLines = (v: string | boolean) => String(v).split("\n").map((l) => l.trim()).filter(Boolean);

/** Owner-only dialog to add or change one entry. Stays open, with what was typed, if saving fails. */
export function EntryEditor({ title, fields, initial, saving, error, onSave, onClose }: { title: string; fields: EntryField[]; initial: EntryValues; saving: boolean; error: string | null; onSave: (v: EntryValues) => void; onClose: () => void }) {
  const [v, setV] = useState<EntryValues>(initial);
  const set = (key: string, value: string | boolean) => setV((cur) => ({ ...cur, [key]: value }));
  const missing = fields.some((f) => !f.optional && f.type !== "check" && !String(v[f.key] ?? "").trim());

  const submit = (e: SubmitEvent) => {
    e.preventDefault();
    if (missing || saving) return;
    const out = { ...v };
    for (const f of fields) {
      const s = out[f.key];
      if (typeof s !== "string") continue;
      const t = s.trim();
      out[f.key] = f.type === "url" && t && !/^https?:\/\//i.test(t) ? `https://${t}` : t;
    }
    onSave(out);
  };

  const input = (f: EntryField, i: number) => {
    const text = String(v[f.key] ?? "");
    if (f.type === "select")
      return (
        <select value={text} onChange={(e) => set(f.key, e.target.value)}>
          {f.options?.map((o) => (
            <option key={o}>{o}</option>
          ))}
        </select>
      );
    if (f.type === "area" || f.type === "lines")
      return <textarea rows={f.type === "lines" ? 5 : 3} maxLength={f.max} placeholder={f.placeholder} value={text} onChange={(e) => set(f.key, e.target.value)} />;
    return <input autoFocus={i === 0} maxLength={f.max} placeholder={f.placeholder} value={text} onChange={(e) => set(f.key, e.target.value)} />;
  };

  return (
    <Modal label={title} title={title} onClose={onClose}>
      <form className="entryform" onSubmit={submit}>
        {fields.map((f, i) =>
          f.type === "check" ? (
            <label key={f.key} className="entryform__check">
              <input type="checkbox" checked={v[f.key] === true} onChange={(e) => set(f.key, e.target.checked)} />
              {f.label}
            </label>
          ) : f.type === "icon" ? (
            <fieldset key={f.key} className="entryform__icons">
              <legend className="small muted">{f.label}</legend>
              <div>
                {/* The icon it already has comes first, so it's in view. */}
                {[...(f.options ?? [])].sort((a, b) => Number(b === initial[f.key]) - Number(a === initial[f.key])).map((o) => (
                  <button key={o} type="button" aria-pressed={v[f.key] === o} aria-label={o.replace(/-/g, " ")} title={o.replace(/-/g, " ")} onClick={() => set(f.key, o)}>
                    <img src={`/items/${o}.webp`} alt="" width={32} height={32} loading="lazy" />
                  </button>
                ))}
              </div>
            </fieldset>
          ) : (
            <label key={f.key} className="field">
              <span className="small muted">
                {f.label}
                {f.optional && " (optional)"}
              </span>
              {input(f, i)}
            </label>
          ),
        )}
        {error && <p className="error">{error}</p>}
        <div className="addform__buttons">
          <button className="btn" type="submit" disabled={missing || saving}>
            {saving ? "Saving…" : "Save"}
          </button>
          <button className="btn btn--ghost" type="button" onClick={onClose}>
            Cancel
          </button>
        </div>
      </form>
    </Modal>
  );
}

/** Owner-only buttons on one entry: earlier, later, edit and delete. A move that isn't possible is null. */
export function EntryTools({ name, busy, onEarlier, onLater, onEdit, onDelete }: { name: string; busy: boolean; onEarlier: (() => void) | null; onLater: (() => void) | null; onEdit: () => void; onDelete: () => void }) {
  return (
    <span className="entrytools" role="group" aria-label={`Edit ${name}`}>
      <button type="button" onClick={onEarlier ?? undefined} disabled={busy || !onEarlier} aria-label={`Move ${name} earlier`} title="Move earlier">
        ←
      </button>
      <button type="button" onClick={onLater ?? undefined} disabled={busy || !onLater} aria-label={`Move ${name} later`} title="Move later">
        →
      </button>
      <button type="button" onClick={onEdit} disabled={busy} aria-label={`Edit ${name}`}>
        Edit
      </button>
      <button type="button" className="entrytools__del" onClick={() => window.confirm(`Delete “${name}”?`) && onDelete()} disabled={busy} aria-label={`Delete ${name}`}>
        Delete
      </button>
    </span>
  );
}
