import { useState, type MouseEvent, type SubmitEvent } from "react";
import { Category, LinkRow } from "../components/Category";
import { GuideTabs } from "../components/GuideTabs";
import { ARCHETYPES, CLASSES, NEXUS_TOOLS, buildUrl, classIcon, type Archetype } from "../data/classes";
import { TRACER_GUIDES, TRACER_VIDEOS } from "../data/tracer";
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
                ×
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

/** Guides and videos for the class that arrives with Part 2. */
function Tracer() {
  return (
    <section className="tracer" id="tracer">
      <h2 className="tracer__title">
        <img src={classIcon("Tracer")!} alt="" width={32} height={32} />
        Tracer
        <span>New class in Part 2</span>
      </h2>
      <div className="tracer__guides">
        {TRACER_GUIDES.map((g) => (
          <LinkRow key={g.url} href={g.url} title={g.title} blurb={g.blurb} />
        ))}
      </div>
      <div className="videogrid">
        {TRACER_VIDEOS.map((v) => (
          <a key={v.id} className="videotile" href={`https://www.youtube.com/watch?v=${v.id}`} target="_blank" rel="noopener noreferrer">
            <img src={`https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`} alt="" width={320} height={180} loading="lazy" />
            <span>{v.title}</span>
            <small>{v.by}</small>
          </a>
        ))}
      </div>
    </section>
  );
}

/** Class builds. `part1` is the owner's copy of the old tab: no Tracer, no link to the system guides. */
export function Builds({ part1 = false }: { part1?: boolean }) {
  const [query, setQuery] = useState("");
  const [arch, setArch] = useState<"All" | Archetype>("All");
  const q = query.trim().toLowerCase();

  const matches = CLASSES.filter(
    (c) =>
      !(part1 && c.href) &&
      (arch === "All" || c.archetype === arch) &&
      (!q ||
        c.name.toLowerCase().includes(q) ||
        c.roles.some((r) => r.toLowerCase() === q) ||
        c.engravings.some((e) => e.toLowerCase().includes(q))),
  );
  // Tracer has its own panel; its tile among the Gunners leads there.
  const tracer = matches.some((c) => c.href);
  const groups = ARCHETYPES.map((a) => ({ a, list: matches.filter((c) => c.archetype === a) })).filter((g) => g.list.length);

  return (
    <section className="page">
      <header className="page__head">
        <h1>{part1 ? "Builds" : "Guides"}</h1>
        <p className="muted">Community class guides from Lost Ark Nexus. Pick a class to open its guide.</p>
      </header>
      {!part1 && <GuideTabs path="/builds" />}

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

      {tracer && <Tracer />}
      {tracer && groups.length > 0 && <h2 className="classes__title">All classes</h2>}

      {matches.length === 0 && <p className="empty">No classes match that search.</p>}
      <div className="classcols">
        {groups.map(({ a, list }) => (
          <Category key={a} title={a} color={COLORS[a]}>
            <div className="cat__grid cat__grid--tiles">
              {list.map((c) => (
                <LinkRow
                  key={c.name}
                  href={c.href ? "#tracer" : buildUrl(c)}
                  onClick={c.href ? showTracer : undefined}
                  icon={classIcon(c.name)}
                  title={c.name}
                  blurb={c.engravings.join(" · ")}
                  tag={c.roles.includes("Support") ? "Support" : undefined}
                />
              ))}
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
    </section>
  );
}
