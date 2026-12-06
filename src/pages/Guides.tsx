import { useEffect, useState, type SubmitEvent } from "react";
import { DEFAULT_GUIDES, NEXUS_ORIGIN, type PageGuideLink, type PageGuideSection } from "../data/guides";
import { api, useAuth } from "../lib/auth";

interface GuidesResponse {
  sections: PageGuideSection[] | null;
  updatedAt: string | null;
  canEdit: boolean;
}

/** Inline form for a new link in one section. */
function AddLink({ onAdd, onCancel }: { onAdd: (l: PageGuideLink) => void; onCancel: () => void }) {
  const [form, setForm] = useState({ title: "", url: "", blurb: "" });
  const url = form.url.trim();
  const fullUrl = url && !/^https?:\/\//i.test(url) ? `https://${url}` : url;
  const submit = (e: SubmitEvent) => {
    e.preventDefault();
    if (form.title.trim() && fullUrl) onAdd({ title: form.title.trim(), url: fullUrl, blurb: form.blurb.trim() });
  };
  return (
    <form className="guideform" onSubmit={submit}>
      <input autoFocus maxLength={60} placeholder="Title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} aria-label="Title" />
      <input maxLength={500} placeholder="https://link" value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} aria-label="Link" />
      <input
        maxLength={120}
        placeholder="Short description (optional)"
        value={form.blurb}
        onChange={(e) => setForm({ ...form, blurb: e.target.value })}
        aria-label="Description"
      />
      <div className="addform__buttons">
        <button className="btn" type="submit" disabled={!form.title.trim() || !fullUrl}>
          Add
        </button>
        <button className="btn btn--ghost" type="button" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

export function Guides() {
  const { status } = useAuth();
  const [sections, setSections] = useState<PageGuideSection[]>(DEFAULT_GUIDES);
  const [canEdit, setCanEdit] = useState(false);
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState<number | "section" | null>(null);
  const [newSection, setNewSection] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");

  // Show "Loading…" until your list arrives, so the built-in list never flashes first (no waiting outside a browser).
  const [loaded, setLoaded] = useState(typeof window === "undefined");

  // Load straight away (everyone sees the list); reload when sign-in settles so the owner gets edit controls.
  useEffect(() => {
    api<GuidesResponse>("/api/guides")
      .then((d) => {
        if (d.sections) setSections(d.sections);
        setCanEdit(d.canEdit);
      })
      .catch(() => undefined) // Keep the built-in list if the API isn't reachable.
      .finally(() => setLoaded(true));
  }, [status]);

  // Never leave the page on "Loading…" if the request hangs.
  useEffect(() => {
    const t = setTimeout(() => setLoaded(true), 8000);
    return () => clearTimeout(t);
  }, []);

  const save = async (next: PageGuideSection[]) => {
    const before = sections;
    setSections(next);
    setSaving(true);
    try {
      const d = await api<GuidesResponse>("/api/guides", { method: "PUT", body: JSON.stringify({ sections: next }) });
      if (d.sections) setSections(d.sections);
      setError(null);
    } catch (e) {
      setSections(before);
      setError(e instanceof Error ? e.message : "Couldn't save");
    } finally {
      setSaving(false);
    }
  };

  const edit = canEdit && editing;
  const needle = edit ? "" : q.trim().toLowerCase();
  const shown = sections
    .map((s, si) => ({
      ...s,
      si,
      links: s.links.map((l, li) => ({ ...l, li })).filter((l) => !needle || `${l.title} ${l.blurb} ${s.title}`.toLowerCase().includes(needle)),
    }))
    .filter((s) => edit || s.links.length);

  /** Move an item one place within a list (dir -1 = earlier, 1 = later). */
  const shift = <T,>(list: T[], i: number, dir: number) => {
    const j = i + dir;
    if (j < 0 || j >= list.length) return list;
    const next = [...list];
    [next[i], next[j]] = [next[j], next[i]];
    return next;
  };
  const moveSection = (si: number, dir: number) => void save(shift(sections, si, dir));
  const moveLink = (si: number, li: number, dir: number) => void save(sections.map((s, i) => (i === si ? { ...s, links: shift(s.links, li, dir) } : s)));

  const removeLink = (si: number, li: number) => save(sections.map((s, i) => (i === si ? { ...s, links: s.links.filter((_, j) => j !== li) } : s)));
  const removeSection = (si: number) => {
    if (window.confirm(`Delete the “${sections[si].title}” section and its ${sections[si].links.length} links?`))
      void save(sections.filter((_, i) => i !== si));
  };

  return (
    <section className="page">
      <header className="page__head guides__head">
        <div>
          <h1>Guides</h1>
          <p className="muted">
            System guides and tools, mostly collected by{" "}
            <a href={NEXUS_ORIGIN} target="_blank" rel="noopener noreferrer">
              Lost Ark Nexus
            </a>
            .
          </p>
        </div>
        {canEdit && (
          <button className={`btn ${editing ? "" : "btn--ghost"}`} onClick={() => setEditing((e) => !e)} aria-pressed={editing}>
            {editing ? "Done" : "Edit guides"}
          </button>
        )}
      </header>

      {!loaded ? (
        <p className="empty" aria-busy="true">
          Loading guides…
        </p>
      ) : (
        <>
          {error && <p className="roster__error">{error}</p>}
          {!edit && (
            <input className="search" type="search" placeholder="Search guides…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search guides" />
          )}
          {edit && <p className="muted small">{saving ? "Saving…" : "Changes are saved right away and everyone sees them."}</p>}

          {shown.length === 0 && <p className="empty">No guides match “{q}”.</p>}
          {shown.map((s) => (
            <section key={`${s.si}-${s.title}`} className="classgroup">
              <h2 className="classgroup__title">
                {s.title}
                {edit && (
                  <span className="guides__move" role="group" aria-label={`Move section ${s.title}`}>
                    <button onClick={() => moveSection(s.si, -1)} disabled={saving || s.si === 0} aria-label="Move section up" title="Move section up">
                      ↑
                    </button>
                    <button
                      onClick={() => moveSection(s.si, 1)}
                      disabled={saving || s.si === sections.length - 1}
                      aria-label="Move section down"
                      title="Move section down"
                    >
                      ↓
                    </button>
                  </span>
                )}
                {edit && (
                  <button
                    className="guides__del guides__del--section"
                    onClick={() => removeSection(s.si)}
                    disabled={saving}
                    aria-label={`Delete section ${s.title}`}
                  >
                    Delete section
                  </button>
                )}
              </h2>
              <div className="classgrid">
                {s.links.map((l) => (
                  <div key={`${l.li}-${l.url}`} className="guidetile">
                    <a className="classtile" href={l.url} target="_blank" rel="noopener noreferrer">
                      <span className="classtile__top">
                        <span className="classtile__name">{l.title}</span>
                      </span>
                      {l.blurb && <span className="classtile__engr">{l.blurb}</span>}
                      <span className="classtile__go" aria-hidden="true">
                        ↗
                      </span>
                    </a>
                    {edit && (
                      <span className="guides__move guides__move--tile" role="group" aria-label={`Move ${l.title}`}>
                        <button onClick={() => moveLink(s.si, l.li, -1)} disabled={saving || l.li === 0} aria-label="Move left" title="Move earlier">
                          ←
                        </button>
                        <button
                          onClick={() => moveLink(s.si, l.li, 1)}
                          disabled={saving || l.li === sections[s.si].links.length - 1}
                          aria-label="Move right"
                          title="Move later"
                        >
                          →
                        </button>
                      </span>
                    )}
                    {edit && (
                      <button
                        className="guides__del"
                        onClick={() => void removeLink(s.si, l.li)}
                        disabled={saving}
                        aria-label={`Delete ${l.title}`}
                        title="Delete"
                      >
                        ×
                      </button>
                    )}
                  </div>
                ))}
                {edit &&
                  (adding === s.si ? (
                    <AddLink
                      onCancel={() => setAdding(null)}
                      onAdd={(link) => {
                        setAdding(null);
                        void save(sections.map((x, i) => (i === s.si ? { ...x, links: [...x.links, link] } : x)));
                      }}
                    />
                  ) : (
                    <button className="guides__add" onClick={() => setAdding(s.si)}>
                      + Add link
                    </button>
                  ))}
              </div>
            </section>
          ))}

          {edit &&
            (adding === "section" ? (
              <form
                className="guideform guideform--section"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newSection.trim()) return;
                  void save([...sections, { title: newSection.trim(), links: [] }]);
                  setNewSection("");
                  setAdding(null);
                }}
              >
                <input
                  autoFocus
                  maxLength={60}
                  placeholder="Section name"
                  value={newSection}
                  onChange={(e) => setNewSection(e.target.value)}
                  aria-label="Section name"
                />
                <div className="addform__buttons">
                  <button className="btn" type="submit" disabled={!newSection.trim()}>
                    Add section
                  </button>
                  <button className="btn btn--ghost" type="button" onClick={() => setAdding(null)}>
                    Cancel
                  </button>
                </div>
              </form>
            ) : (
              <button className="addbtn" onClick={() => setAdding("section")}>
                + Add section
              </button>
            ))}
        </>
      )}
    </section>
  );
}
