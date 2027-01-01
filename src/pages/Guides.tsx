import { CloseIcon } from "../components/CloseIcon";
import { useCallback, useEffect, useState, type ReactNode, type SubmitEvent } from "react";
import { Category, LinkRow } from "../components/Category";
import type { CategoryIconName } from "../components/CategoryIcon";
import { GuideTabs } from "../components/GuideTabs";
import { Modal } from "../components/Modal";
import { isNewPlayerLink, NEW_PLAYER_VIDEOS, PART2_GUIDES } from "../data/part2Guides";
import { linkHandler } from "../lib/router";
import { DEFAULT_GUIDES, NEXUS_ORIGIN, type PageGuideLink, type PageGuideSection } from "../data/guides";
import { api, useAuth } from "../lib/auth";
import { englishUrl } from "../lib/feeds";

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

/** Sections shown as compact coloured to-do lists instead of tiles (matched by title, so the owner can still edit them). */
const TODO_KINDS: Record<string, string> = { daily: "daily", weekly: "weekly" };
const todoKind = (title: string) => TODO_KINDS[title.trim().toLowerCase()];

/** The Daily and Weekly sections side by side, one short row per activity. */
function TodoLists({ sections }: { sections: PageGuideSection[] }) {
  return (
    <div className="todos">
      {sections.map((s) => (
        <section key={s.title} className={`todo todo--${todoKind(s.title)}`}>
          <h2 className="todo__title">{s.title}</h2>
          <ul className="todo__list">
            {s.links.map((l) => (
              <li key={`${l.title}-${l.url}`}>
                <a className="todo__row" href={englishUrl(l.url)} target="_blank" rel="noopener noreferrer">
                  <span className="todo__name">{l.title}</span>
                  {l.blurb && <span className="todo__blurb">{l.blurb}</span>}
                </a>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** Accent colour, icon and an item icon (for links without their own) per section title; sections the owner adds get the last one. */
const SECTION_LOOKS: [RegExp, color: string, icon: CategoryIconName, item: string][] = [
  [/start/i, "blue", "flag", "adventure-seal"],
  [/growth/i, "red", "up", "great-ember"],
  [/companion|material/i, "teal", "people", "awakening-elixir"],
  [/calc/i, "green", "calculator", "tool-kit"],
  [/sim/i, "purple", "dice", "core-artifact"],
  [/./, "gold", "book", "growth-coin"],
];
/** Item icon for a link, by its title. */
const LINK_ICONS: [RegExp, string][] = [
  [/upgrade order/i, "growth-coin"],
  [/infusion/i, "core-artifact"],
  [/ark grid/i, "ark-core"],
  [/refining/i, "tuning-weapon"],
  [/honing/i, "great-ember"],
  [/gems?\b/i, "brilliant-gem"],
  [/engraving/i, "engraving-book"],
  [/cards?\b/i, "card"],
  [/sidereal/i, "sidereal-energy"],
  [/companion/i, "awakening-elixir"],
  [/materials/i, "life-destruction"],
  [/gold/i, "gold"],
];
const itemIcon = (icon: string) => `/items/${icon}.webp`;
const sectionLook = (title: string) => SECTION_LOOKS.find(([re]) => re.test(title)) ?? SECTION_LOOKS[SECTION_LOOKS.length - 1];
const linkIcon = (title: string) => LINK_ICONS.find(([re]) => re.test(title))?.[1];
/** Icons only where most links have one of their own; the rest of that section then uses the section's. */
const hasIcons = (s: PageGuideSection) => s.links.filter((l) => linkIcon(l.title)).length * 2 > s.links.length;

/** The "New & returning players" tile: opens a menu with its own link and Memorizer's videos. */
function NewPlayerTile({ link, icon }: { link: PageGuideLink; icon: string | null }) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <>
      <button type="button" className="linkrow" onClick={() => setOpen(true)} aria-haspopup="dialog">
        {icon && <img src={icon} alt="" width={32} height={32} loading="lazy" />}
        <span className="linkrow__text">
          <span className="linkrow__title">{link.title}</span>
          <span className="linkrow__blurb">Beginner guide and Memorizer's videos</span>
        </span>
        <span className="linkrow__go" aria-hidden="true">
          ⋯
        </span>
      </button>
      {open && (
        <Modal label={link.title} eyebrow="Start here" title={link.title} onClose={close} wide>
          <div className="newplayer">
            <h4>Written guide</h4>
            <LinkRow href={englishUrl(link.url)} title={link.blurb || link.title} />
            <h4>Memorizer guides</h4>
            <div className="newplayer__videos">
              {NEW_PLAYER_VIDEOS.map((v) => (
                <a key={v.id} className="linkrow" href={`https://www.youtube.com/watch?v=${v.id}`} target="_blank" rel="noopener noreferrer">
                  <img src={`https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`} alt="" width={112} height={63} />
                  <span className="linkrow__text">
                    <span className="linkrow__title">{v.title}</span>
                  </span>
                  <span className="linkrow__go" aria-hidden="true">
                    ↗
                  </span>
                </a>
              ))}
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
/** What a link is found by; the new player tile also by the videos in its menu. */
const searchText = (l: PageGuideLink) => [l.title, l.blurb, ...(isNewPlayerLink(l) ? ["Memorizer", ...NEW_PLAYER_VIDEOS.map((v) => v.title)] : [])].join(" ");

/** The lists already fetched during this visit, so coming back to the tab shows them at once. */
const fetched = new Map<string, PageGuideSection[]>();

/** An owner-editable list of guide links, stored at `endpoint`; `defaults` shows until the owner saves their own. */
function GuideList({ endpoint, defaults, intro, tabs, children }: { endpoint: string; defaults: PageGuideSection[]; intro?: ReactNode; tabs?: ReactNode; children?: ReactNode }) {
  const { status } = useAuth();
  const [sections, setSections] = useState<PageGuideSection[]>(() => fetched.get(endpoint) ?? defaults);
  const [canEdit, setCanEdit] = useState(false);
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState<number | "section" | null>(null);
  const [newSection, setNewSection] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");

  // Show "Loading…" until the list arrives, so the built-in list never flashes first and everything (simulators too)
  // appears together (no waiting outside a browser).
  const [loaded, setLoaded] = useState(typeof window === "undefined" || fetched.has(endpoint));

  // Load straight away (everyone sees the list); reload when sign-in settles so the owner gets edit controls.
  useEffect(() => {
    api<GuidesResponse>(endpoint)
      .then((d) => {
        if (d.sections) setSections(d.sections);
        fetched.set(endpoint, d.sections ?? defaults);
        setCanEdit(d.canEdit);
      })
      .catch(() => undefined) // Keep the built-in list if the API isn't reachable.
      .finally(() => setLoaded(true));
  }, [status, endpoint, defaults]);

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
      const d = await api<GuidesResponse>(endpoint, { method: "PUT", body: JSON.stringify({ sections: next }) });
      if (d.sections) setSections(d.sections);
      fetched.set(endpoint, d.sections ?? next);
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
      links: s.links.map((l, li) => ({ ...l, li })).filter((l) => !needle || `${searchText(l)} ${s.title}`.toLowerCase().includes(needle)),
    }))
    .filter((s) => edit || s.links.length);
  // Both to-do lists show together, where the first of them is.
  const todos = edit ? [] : shown.filter((s) => todoKind(s.title));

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
      {intro ? (
        <header className="page__head guides__head">
          <div>
            <h1>Guides</h1>
            <p className="muted">
              {intro}
            </p>
          </div>
          {canEdit && (
            <button className={`btn ${editing ? "" : "btn--ghost"}`} onClick={() => setEditing((e) => !e)} aria-pressed={editing}>
              {editing ? "Done" : "Edit guides"}
            </button>
          )}
        </header>
      ) : (
        <>
          <h1 className="sr-only">Guides</h1>
          <div className="page__row">
            {tabs}
            {canEdit && (
              <button className={`btn page__edit ${editing ? "" : "btn--ghost"}`} onClick={() => setEditing((e) => !e)} aria-pressed={editing}>
                {editing ? "Done" : "Edit guides"}
              </button>
            )}
          </div>
        </>
      )}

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
          <div className="cats">
          {shown.map((s) => todos.includes(s) ? (
            s === todos[0] && <TodoLists key="todos" sections={todos} />
          ) : (
            <Category
              key={`${s.si}-${s.title}`}
              title={s.title}
              color={sectionLook(s.title)[1]}
              icon={sectionLook(s.title)[2]}
              size={!edit && sections[s.si].links.length <= 2 ? "half" : undefined}
              actions={<>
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
              </>}
            >
              <div className="cat__grid">
                {s.links.map((l) => (
                  <div key={`${l.li}-${l.url}`} className="guidetile">
                    {!edit && isNewPlayerLink(l) ? (
                      <NewPlayerTile link={l} icon={hasIcons(sections[s.si]) ? itemIcon(sectionLook(s.title)[3]) : null} />
                    ) : (
                      <LinkRow href={englishUrl(l.url)} title={l.title} blurb={l.blurb} icon={hasIcons(sections[s.si]) ? itemIcon(linkIcon(l.title) ?? sectionLook(s.title)[3]) : null} />
                    )}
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
                        <CloseIcon />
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
            </Category>
          ))}
          {!edit && children}
          </div>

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

          {edit && children}
        </>
      )}
    </section>
  );
}

const SIMS = [
  { path: "/guides/infusion", icon: "controller-artifact", title: "Magick Infusion sim", blurb: "Official Korean odds" },
  { path: "/guides/refining", icon: "tuning-armor", title: "Refining sim", blurb: "Official Korean odds" },
];

/** Part 2 system guides and simulators. */
export function Guides() {
  return (
    <GuideList
      endpoint="/api/guides?set=part2"
      defaults={PART2_GUIDES}
      tabs={<GuideTabs path="/guides" />}
    >
      <Category title="Simulators" color="purple" icon="dice" size="half">
        <div className="cat__grid">
          {SIMS.map((s) => (
            <LinkRow key={s.path} href={s.path} onClick={linkHandler(s.path)} title={s.title} blurb={s.blurb} icon={itemIcon(s.icon)} />
          ))}
        </div>
      </Category>
    </GuideList>
  );
}

/** The Part 1 list, kept for the site owner under /old/guides. */
export function Part1Guides() {
  return (
    <GuideList
      endpoint="/api/guides"
      defaults={DEFAULT_GUIDES}
      intro={
        <>
          System guides and tools, mostly collected by{" "}
          <a href={NEXUS_ORIGIN} target="_blank" rel="noopener noreferrer">
            Lost Ark Nexus
          </a>
          .
        </>
      }
    />
  );
}
