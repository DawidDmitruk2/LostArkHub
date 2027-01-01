import { CloseIcon } from "../components/CloseIcon";
import { useState, type MouseEvent, type ReactNode, type SubmitEvent } from "react";
import { Category, LinkRow } from "../components/Category";
import { EntryEditor, EntryTools, toLines, type EntryField, type EntryValues } from "../components/EntryEditor";
import { GuideTabs } from "../components/GuideTabs";
import { ARCHETYPES, CLASSES, DEFAULT_BUILDS, NEXUS_TOOLS, classIcon, type Archetype, type BuildsPage } from "../data/classes";
import { moved, usePageContent } from "../lib/pageContent";
import { useStored } from "../lib/store";

const COLORS: Record<Archetype, string> = {
  Warrior: "red",
  "Guardian Knight": "gold",
  Mage: "blue",
  "Martial Artist": "teal",
  Assassin: "purple",
  Gunner: "green",
  Specialist: "pink",
};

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

function MyBuilds() {
  const [mine, setMine] = useStored<SavedBuild[]>("builds", () => [], (v) => (Array.isArray(v) ? (v as SavedBuild[]) : null));
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: "", className: CLASSES[0].name, url: "" });
  const [error, setError] = useState("");

  const submit = (e: SubmitEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return setError("Give the build a name.");
    if (!isHttpUrl(form.url.trim())) return setError("Enter a full link starting with https://");
    setError("");
    setMine((m) => [...m, { id: crypto.randomUUID(), name: form.name.trim(), className: form.className, url: form.url.trim() }]);
    setForm((f) => ({ ...f, name: "", url: "" }));
    setOpen(false);
  };

  return (
    <section className="mybuilds">
      <div className="mybuilds__head">
        <h2>My builds</h2>
        {!open && (
          <button className="btn btn--ghost" onClick={() => setOpen(true)}>
            + Save a link
          </button>
        )}
      </div>
      {open && (
        <form className="addform" onSubmit={submit}>
          <label className="field">
            <span className="small muted">Name</span>
            <input autoFocus value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Main: Igniter" />
          </label>
          <label className="field field--class">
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
          <div className="addform__buttons">
            <button className="btn" type="submit">
              Save
            </button>
            <button className="btn btn--ghost" type="button" onClick={() => setOpen(false)}>
              Cancel
            </button>
          </div>
          {error && <p className="error">{error}</p>}
        </form>
      )}
      {mine.length === 0 ? (
        !open && <p className="muted small">Save links to your own builds or planners. They stay in this browser.</p>
      ) : (
        <ul className="mybuilds__list">
          {mine.map((b) => (
            <li key={b.id}>
              <a href={b.url} target="_blank" rel="noopener noreferrer">
                {b.name}
              </a>
              <span className="muted small">{b.className}</span>
              <button className="iconbtn" onClick={() => setMine((m) => m.filter((x) => x.id !== b.id))} aria-label={`Remove ${b.name}`}>
                <CloseIcon />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Scroll up to the Tracer panel, which lights up and slowly fades. */
function showTracer(e: MouseEvent) {
  const panel = document.getElementById("tracer");
  if (!panel) return;
  e.preventDefault();
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  // Quick fade in from the click, held until the scroll arrives (about 0.7 s on a computer, 1 s on a phone), quick fade out.
  const easing = "ease-in-out";
  panel.animate([{ opacity: 0, easing }, { opacity: 1, offset: 0.3 }, { opacity: 1, offset: 0.53, easing }, { opacity: 0 }], { duration: 1500, pseudoElement: "::after" });
  panel.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "start" });
}

type Kind = keyof BuildsPage;
type Entry = BuildsPage[Kind][number];

const FIELDS: Record<Kind, EntryField[]> = {
  classes: [
    { key: "name", label: "Class", max: 40 },
    { key: "archetype", label: "Group", type: "select", options: ARCHETYPES },
    { key: "specs", label: "Specs, one per line (up to 4)", type: "lines" },
    { key: "url", label: "Guide link", type: "url", max: 1000, placeholder: "https://…" },
    { key: "support", label: "Can play support", type: "check" },
  ],
  guides: [
    { key: "title", label: "Title", max: 80 },
    { key: "blurb", label: "Short description", max: 160, optional: true },
    { key: "url", label: "Link", type: "url", max: 1000, placeholder: "https://…" },
  ],
  videos: [
    { key: "title", label: "Title", max: 80 },
    { key: "by", label: "Channel", max: 60, optional: true },
    { key: "id", label: "YouTube link", placeholder: "https://www.youtube.com/watch?v=…" },
  ],
};
const TRACER = "Tracer";
/** Tracer's tile leads to its panel, so it has no link of its own to edit. */
const fieldsFor = (kind: Kind, name: string) => FIELDS[kind].filter((f) => !(kind === "classes" && name === TRACER && f.key === "url"));
const videoUrl = (id: string) => `https://www.youtube.com/watch?v=${id}`;
const nameOf = (e: Entry) => ("name" in e ? e.name : e.title);
const toValues = (e: Entry): EntryValues => ("specs" in e ? { ...e, specs: e.specs.join("\n") } : "id" in e ? { ...e, id: videoUrl(e.id) } : { ...e });
const toEntry = (kind: Kind, v: EntryValues) =>
  kind === "classes" ? { ...v, specs: toLines(v.specs) } : kind === "videos" ? { ...v, id: /(?:v=|youtu\.be\/|\/shorts\/|\/live\/|\/embed\/|^)([\w-]{11})(?![\w-])/.exec(String(v.id))?.[1] ?? "" } : v;

/** Guides and videos for the class that arrives with Part 2. `tools` and `add` give the owner's edit buttons. */
function Tracer({ page, tools, add }: { page: BuildsPage; tools: (kind: Kind, i: number) => ReactNode; add: (kind: Kind, label: string) => ReactNode }) {
  return (
    <section className="tracer" id="tracer">
      <h2 className="tracer__title">
        <img src={classIcon(TRACER)!} alt="" width={32} height={32} />
        Tracer
        <span>New class in Part 2</span>
      </h2>
      <div className="tracer__guides">
        {page.guides.map((g, i) => (
          <div key={`${i}-${g.url}`} className="entry">
            <LinkRow href={g.url} title={g.title} blurb={g.blurb} />
            {tools("guides", i)}
          </div>
        ))}
        {add("guides", "+ Add guide")}
      </div>
      <div className="videogrid">
        {page.videos.map((v, i) => (
          <div key={`${i}-${v.id}`} className="entry">
            <a className="videotile" href={videoUrl(v.id)} target="_blank" rel="noopener noreferrer">
              <img src={`https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`} alt="" width={320} height={180} loading="lazy" />
              <span>{v.title}</span>
              <small>{v.by}</small>
            </a>
            {tools("videos", i)}
          </div>
        ))}
        {add("videos", "+ Add video")}
      </div>
    </section>
  );
}

/** Class builds. `part1` is the owner's copy of the old tab: no Tracer, no link to the system guides. */
export function Builds({ part1 = false }: { part1?: boolean }) {
  const { content: page, loaded, canEdit, saving, error, save, clearError } = usePageContent(part1 ? null : "builds", DEFAULT_BUILDS);
  const [editing, setEditing] = useState(false);
  /** The entry in the dialog: its list and place in it (the list's length for a new one). */
  const [form, setForm] = useState<{ kind: Kind; at: number; initial: EntryValues } | null>(null);
  const edit = canEdit && editing;
  const [query, setQuery] = useState("");
  const [arch, setArch] = useState<"All" | Archetype>("All");
  const q = query.trim().toLowerCase();

  const matches = page.classes
    .map((c, at) => ({ ...c, at }))
    .filter(
      (c) =>
        !(part1 && c.name === TRACER) &&
        (arch === "All" || c.archetype === arch) &&
        (!q || q === "dps" || c.name.toLowerCase().includes(q) || (q === "support" && c.support) || c.specs.some((e) => e.toLowerCase().includes(q))),
    );
  // Tracer has its own panel; its tile among the Gunners leads there.
  const tracer = matches.some((c) => c.name === TRACER);
  const groups = ARCHETYPES.map((a) => ({ a, list: matches.filter((c) => c.archetype === a) })).filter((g) => g.list.length || (edit && !q && (arch === "All" || arch === g.a)));

  const put = (kind: Kind, list: unknown[]) => save({ ...page, [kind]: list } as BuildsPage);
  const store = async (v: EntryValues) => {
    if (!form) return;
    const list: unknown[] = [...page[form.kind]];
    list[form.at] = toEntry(form.kind, v);
    if (await put(form.kind, list)) setForm(null);
  };
  const tools = (kind: Kind, i: number) => {
    if (!edit) return null;
    const list: Entry[] = page[kind];
    const entry = list[i];
    const shift = (dir: -1 | 1) => {
      const next = moved(list, i, dir, (x) => !("archetype" in x && "archetype" in entry) || x.archetype === entry.archetype);
      return next && (() => void put(kind, next));
    };
    return (
      <EntryTools
        name={nameOf(entry)}
        busy={saving}
        onEarlier={shift(-1)}
        onLater={shift(1)}
        onEdit={() => setForm({ kind, at: i, initial: toValues(entry) })}
        onDelete={() => void put(kind, list.filter((_, n) => n !== i))}
      />
    );
  };
  const add = (kind: Kind, label: string, start: EntryValues = {}) =>
    edit && (
      <button className="guides__add" onClick={() => setForm({ kind, at: page[kind].length, initial: start })}>
        {label}
      </button>
    );

  return (
    <section className="page">
      {part1 ? (
        <header className="page__head guides__head">
          <div>
            <h1>Builds</h1>
            <p className="muted">Community class guides from Lost Ark Nexus. Pick a class to open its guide.</p>
          </div>
          {canEdit && (
            <button className={`btn ${editing ? "" : "btn--ghost"}`} onClick={() => setEditing((e) => !e)} aria-pressed={editing}>
              {editing ? "Done" : "Edit classes"}
            </button>
          )}
        </header>
      ) : (
        <>
          <h1 className="sr-only">Guides</h1>
          <div className="page__row">
            <GuideTabs path="/builds" />
            {canEdit && (
              <button className={`btn page__edit ${editing ? "" : "btn--ghost"}`} onClick={() => setEditing((e) => !e)} aria-pressed={editing}>
                {editing ? "Done" : "Edit classes"}
              </button>
            )}
          </div>
        </>
      )}

      <div className="toolbar">
        <input
          className="search"
          type="search"
          placeholder="Search class, engraving or “support”"
          aria-label="Search classes"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className="chips chips--plain" role="group" aria-label="Filter by archetype">
          {(["All", ...ARCHETYPES] as const).map((a) => (
            <button key={a} className="chip" aria-pressed={arch === a} onClick={() => setArch(a)}>
              {a}
            </button>
          ))}
        </div>
      </div>

      {edit && <p className="muted small">{saving ? "Saving…" : "Changes are saved right away and everyone sees them."}</p>}
      {error && !form && <p className="roster__error">{error}</p>}
      {!loaded && (
        <p className="empty" aria-busy="true">
          Loading classes…
        </p>
      )}
      {loaded && tracer && <Tracer page={page} tools={tools} add={add} />}
      {loaded && tracer && groups.length > 0 && <h2 className="classes__title">All classes</h2>}

      {loaded && matches.length === 0 && <p className="empty">No classes match that search.</p>}
      <div className="classcols">
        {loaded && groups.map(({ a, list }) => (
          <Category key={a} title={a} color={COLORS[a]}>
            <div className="cat__grid cat__grid--tiles">
              {list.map((c) => (
                <div key={`${c.at}-${c.name}`} className="entry">
                  <LinkRow
                    href={c.name === TRACER ? "#tracer" : c.url}
                    onClick={c.name === TRACER ? showTracer : undefined}
                    icon={classIcon(c.name)}
                    title={c.name}
                    blurb={c.specs.join(" · ")}
                    tag={c.support ? "Support" : undefined}
                  />
                  {tools("classes", c.at)}
                </div>
              ))}
              {add("classes", "+ Add class", { archetype: a, support: false })}
            </div>
          </Category>
        ))}
      </div>

      <section className="tools">
        <h2>Nexus tools</h2>
        <div className="tools__list">
          {NEXUS_TOOLS.map((t) => (
            <a key={t.path} href={t.href} target="_blank" rel="noopener noreferrer" className="pill-link">
              {t.label} ↗
            </a>
          ))}
        </div>
      </section>

      <MyBuilds />
      {form && (
        <EntryEditor
          title={form.at < page[form.kind].length ? `Edit ${nameOf(page[form.kind][form.at])}` : { classes: "Add a class", guides: "Add a Tracer guide", videos: "Add a Tracer video" }[form.kind]}
          fields={fieldsFor(form.kind, String(form.initial.name ?? ""))}
          initial={form.initial}
          saving={saving}
          error={error}
          onSave={(v) => void store(v)}
          onClose={() => {
            setForm(null);
            clearError();
          }}
        />
      )}
    </section>
  );
}
