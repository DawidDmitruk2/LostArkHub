import { useEffect, useState, type FormEvent } from "react";
import { ARCHETYPES, CLASSES, buildLinks, type Archetype } from "../data/classes";
import { load, save } from "../lib/storage";

interface SavedBuild {
  id: string;
  name: string;
  className: string;
  url: string;
}

function isHttpUrl(s: string) {
  try {
    const u = new URL(s);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}

export function Builds() {
  const [query, setQuery] = useState("");
  const [arch, setArch] = useState<"All" | Archetype>("All");
  const [supportOnly, setSupportOnly] = useState(false);
  const [mine, setMine] = useState<SavedBuild[]>(() => load<SavedBuild[]>("lah.builds", []));
  const [form, setForm] = useState({ name: "", className: CLASSES[0].name, url: "" });
  const [error, setError] = useState("");

  useEffect(() => save("lah.builds", mine), [mine]);

  const q = query.trim().toLowerCase();
  const classes = CLASSES.filter(
    (c) =>
      (arch === "All" || c.archetype === arch) &&
      (!supportOnly || c.roles.includes("Support")) &&
      (!q || c.name.toLowerCase().includes(q) || c.engravings?.some((e) => e.toLowerCase().includes(q))),
  );

  const addBuild = (e: FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return setError("Give the build a name.");
    if (!isHttpUrl(form.url.trim())) return setError("Enter a full link starting with https://");
    setError("");
    setMine((m) => [...m, { id: crypto.randomUUID(), name: form.name.trim(), className: form.className, url: form.url.trim() }]);
    setForm((f) => ({ ...f, name: "", url: "" }));
  };

  return (
    <section id="builds" className="section">
      <div className="section__head">
        <h2>Character builds</h2>
        <p className="muted">
          Find build guides for every class, or save links to your own builds (Lost Ark Bible, Maxroll planner, spreadsheets,
          and so on). Saved links stay in this browser.
        </p>
      </div>

      <div className="toolbar">
        <label className="field field--grow">
          <span className="small muted">Search class or engraving</span>
          <input type="search" placeholder="e.g. Sorceress, Igniter" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <div className="chips" role="group" aria-label="Filter by archetype">
          {(["All", ...ARCHETYPES] as const).map((a) => (
            <button key={a} className="chip" aria-pressed={arch === a} onClick={() => setArch(a)}>
              {a}
            </button>
          ))}
          <button className="chip" aria-pressed={supportOnly} onClick={() => setSupportOnly((v) => !v)}>
            Supports
          </button>
        </div>
      </div>

      {classes.length === 0 ? (
        <p className="empty">No classes match that search.</p>
      ) : (
        <div className="grid grid--4">
          {classes.map((c) => (
            <article key={c.name} className="card class">
              <header className="raid__head">
                <span className="small muted">{c.archetype}</span>
                {c.roles.includes("Support") && <span className="tag tag--support">Support</span>}
              </header>
              <h3>{c.name}</h3>
              {c.engravings && (
                <ul className="engr">
                  {c.engravings.map((e) => (
                    <li key={e}>{e}</li>
                  ))}
                </ul>
              )}
              <footer className="links">
                {buildLinks(c).map((l) => (
                  <a key={l.label} href={l.href} target="_blank" rel="noopener noreferrer">
                    {l.label} ↗
                  </a>
                ))}
              </footer>
            </article>
          ))}
        </div>
      )}

      <div className="card mybuilds">
        <h3>My builds</h3>
        <form className="mybuilds__form" onSubmit={addBuild}>
          <label className="field">
            <span className="small muted">Name</span>
            <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Main: Igniter Sorc" />
          </label>
          <label className="field">
            <span className="small muted">Class</span>
            <select value={form.className} onChange={(e) => setForm({ ...form, className: e.target.value })}>
              {CLASSES.map((c) => (
                <option key={c.name}>{c.name}</option>
              ))}
            </select>
          </label>
          <label className="field field--grow">
            <span className="small muted">Link</span>
            <input value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} placeholder="https://…" />
          </label>
          <button className="btn" type="submit">
            Add
          </button>
        </form>
        {error && <p className="error">{error}</p>}
        {mine.length === 0 ? (
          <p className="empty">No saved builds yet.</p>
        ) : (
          <ul className="mybuilds__list">
            {mine.map((b) => (
              <li key={b.id}>
                <a href={b.url} target="_blank" rel="noopener noreferrer">
                  {b.name}
                </a>
                <span className="muted small">{b.className}</span>
                <button className="btn btn--ghost" onClick={() => setMine((m) => m.filter((x) => x.id !== b.id))} aria-label={`Remove ${b.name}`}>
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
