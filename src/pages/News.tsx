import { useEffect, useRef, useState, type CSSProperties } from "react";
import snapshot from "../data/news-snapshot.json";
import { KR_YOUTUBE_STREAMS, MAXROLL_NEWS, type BalancePatch, type FeedPayload, type LiveStream, type Video } from "../lib/feeds";
import { formatDuration } from "../lib/resets";
import { useNow } from "../lib/useNow";
import { NEWS_SOURCE, type NewsItem, type NewsPayload } from "../lib/news";
import { linkHandler } from "../lib/router";
import { loadOfficialNews, type NewsDots, type NewsSection } from "../lib/newsAlerts";
import { Tldr } from "./Tldr";
import { NEWS_TABS } from "../lib/newsTabs";
import { NEWS_TLDR, type NewsTldr } from "../data/newsTldr";
import { GLOBAL_BALANCE } from "../data/globalBalance";
import { api, useAuth } from "../lib/auth";
import { textToTldr, tldrToText } from "../lib/newsTldrText";

const dateFmt = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" });
const fmtDate = (iso: string) => (iso ? dateFmt.format(new Date(`${iso}T12:00:00Z`)) : "");

type Status = "loading" | "live" | "fallback";

function NewsCard({ item, featured }: { item: NewsItem; featured?: boolean }) {
  return (
    <a className={`newscard ${featured ? "newscard--featured" : ""}`} href={item.url} target="_blank" rel="noopener noreferrer">
      {item.image && (
        <div className="newscard__img">
          <img src={item.image} alt="" loading={featured ? "eager" : "lazy"} />
        </div>
      )}
      <div className="newscard__body">
        <p className="newscard__meta">
          {item.category && <span className="newscard__cat">{item.category}</span>}
          <time dateTime={item.date}>{fmtDate(item.date)}</time>
        </p>
        <h2 className="newscard__title">{item.title}</h2>
        {item.summary && <p className="newscard__summary">{item.summary}</p>}
      </div>
    </a>
  );
}

interface NewsTldrEdits {
  tldrs: Record<string, NewsTldr>;
  /** Written automatically for new posts (server/autoTldr.ts). */
  auto: Record<string, NewsTldr>;
  canEdit: boolean;
}

/** Edited TL;DRs saved by the site owner (/api/newstldr); reloads once sign-in settles to learn whether you may edit. */
function useNewsTldrEdits() {
  const { status } = useAuth();
  const [edits, setEdits] = useState<NewsTldrEdits>({ tldrs: {}, auto: {}, canEdit: false });
  useEffect(() => {
    api<NewsTldrEdits>("/api/newstldr")
      .then((d) => setEdits({ tldrs: d.tldrs ?? {}, auto: d.auto ?? {}, canEdit: !!d.canEdit }))
      .catch(() => undefined); // Fall back to the built-in TL;DRs if the API isn't reachable.
  }, [status]);
  const save = async (url: string, tldr: NewsTldr | null) => {
    const d = await api<NewsTldrEdits>("/api/newstldr", { method: "PUT", body: JSON.stringify({ url, tldr }) });
    setEdits((e) => ({ ...e, tldrs: d.tldrs ?? {}, canEdit: !!d.canEdit }));
  };
  return { ...edits, save };
}

function TldrEditor({
  initial,
  edited,
  onSave,
  onCancel,
}: {
  initial: NewsTldr | undefined;
  edited: boolean;
  onSave: (t: NewsTldr | null) => Promise<void>;
  onCancel: () => void;
}) {
  const [text, setText] = useState(() => (initial ? tldrToText(initial) : "## TL;DR\n- "));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (t: NewsTldr | null) => {
    setBusy(true);
    setError(null);
    try {
      await onSave(t);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save");
      setBusy(false);
    }
  };
  const parsed = textToTldr(text);
  return (
    <div className="newstldr__editor">
      <p className="muted small">
        Start a section with <code>## Heading</code> and each point with <code>- </code>.
      </p>
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={18} spellCheck aria-label="TL;DR text" autoFocus />
      {error && <p className="newstldr__error">{error}</p>}
      <div className="newstldr__actions">
        <button type="button" className="btn" disabled={busy || !parsed.sections.length} onClick={() => run(parsed)}>
          {busy ? "Saving…" : "Save"}
        </button>
        <button type="button" className="btn btn--ghost" disabled={busy} onClick={onCancel}>
          Cancel
        </button>
        {edited && (
          <button type="button" className="btn btn--ghost" disabled={busy} onClick={() => run(null)} title="Throw away your edits and show the built-in TL;DR">
            Reset to original
          </button>
        )}
      </div>
    </div>
  );
}

/** How long a TL;DR panel takes to close; matches the .newstldr__drawer transition in styles.css. */
const DRAWER_MS = 420;
/** Newest posts shown: one big featured card and six below it. */
const MAX_NEWS = 7;

const reducedMotion = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Keeps the drawer mounted while it animates closed, and flips `shown` a frame after mounting so it animates open. */
function useDrawer(open: boolean) {
  const [mounted, setMounted] = useState(open);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (open) {
      setMounted(true);
      let inner = 0;
      const outer = requestAnimationFrame(() => (inner = requestAnimationFrame(() => setShown(true))));
      return () => {
        cancelAnimationFrame(outer);
        cancelAnimationFrame(inner);
      };
    }
    setShown(false);
    const t = setTimeout(() => setMounted(false), DRAWER_MS);
    return () => clearTimeout(t);
  }, [open]);
  return { mounted, shown };
}

/**
 * A news card with a TL;DR button in its top-right corner. The summary opens as a full-width row right under the card
 * (the grid packs the rest of that row's cards in before it).
 */
function CardWithTldr({
  item,
  featured,
  tldr,
  source,
  auto,
  edited,
  canEdit,
  onSave,
  open,
  setOpen,
}: {
  open: boolean;
  /** Opening one card's TL;DR closes any other (the parent keeps which one is open). */
  setOpen: (open: boolean) => void;
  item: NewsItem;
  featured?: boolean;
  tldr: NewsTldr | undefined;
  source?: NewsTldr["source"];
  /** Written by AI and not edited since. */
  auto: boolean;
  edited: boolean;
  canEdit: boolean;
  onSave: (t: NewsTldr | null) => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const { mounted, shown } = useDrawer(open);
  const panelId = `newstldr-${item.url.split("/").pop()}`;
  const toggle = () => {
    setOpen(!open);
    if (!tldr) setEditing(true);
  };
  return (
    <>
      <div className={`newstldr__card ${featured ? "newstldr__card--featured" : ""}`}>
        <NewsCard item={item} featured={featured} />
        <button
          type="button"
          className={`newstldr__btn ${tldr ? "" : "newstldr__btn--add"}`}
          aria-expanded={open}
          aria-controls={panelId}
          onClick={toggle}
        >
          {open ? "Hide TL;DR" : tldr ? "TL;DR" : "Add TL;DR"}
        </button>
      </div>
      {mounted && (
        <div className={`newstldr__drawer ${shown ? "is-open" : ""}`} id={panelId} inert={!open}>
          <div className="newstldr__inner">
            <div className="newstldr__panel">
              {!featured && <p className="newstldr__for">{item.title}</p>}
              {canEdit && !editing && (
                <button type="button" className="newstldr__edit" onClick={() => setEditing(true)}>
                  ✎ Edit
                </button>
              )}
              {editing ? (
                <TldrEditor
                  initial={tldr}
                  edited={edited}
                  onCancel={() => (tldr ? setEditing(false) : setOpen(false))}
                  onSave={async (t) => {
                    await onSave(t);
                    setEditing(false);
                  }}
                />
              ) : (
                tldr && (
                  <>
                    <div className="newstldr__sections">
                      {tldr.sections.map((s, i) => (
                        <section key={s.heading + i} style={{ "--i": i } as CSSProperties}>
                          <h3>{s.heading}</h3>
                          <ul>
                            {s.points.map((p, j) => (
                              <li key={j}>{p}</li>
                            ))}
                          </ul>
                        </section>
                      ))}
                    </div>
                    <p className="newstldr__source">
                      <a href={source?.url ?? item.url} target="_blank" rel="noopener noreferrer" className="pill-link">
                        {source?.label ?? "Read the full post"} ↗
                      </a>
                      {auto && <span className="muted small"> Summarised by AI; check the full post for details.</span>}
                    </p>
                  </>
                )
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/** Shows "Loading news…" until the live list arrives; falls back to the bundled snapshot if it can't be fetched. */
function useOfficialNews() {
  const [data, setData] = useState<NewsPayload | null>(null);
  const [status, setStatus] = useState<Status>("loading");

  useEffect(() => {
    const ctrl = new AbortController();
    // Shared with the new-news check that runs on every page load, so the list is fetched fresh once per load.
    loadOfficialNews(ctrl.signal)
      .then((d) => {
        setData(d);
        setStatus("live");
      })
      .catch((e) => {
        if (e?.name === "AbortError") return;
        setData(snapshot as NewsPayload);
        setStatus("fallback");
      });
    return () => ctrl.abort();
  }, []);

  return { data, status };
}

function OfficialNews() {
  const { data, status } = useOfficialNews();
  const [cat, setCat] = useState("All");
  const all = data?.items ?? [];
  const cats = ["All", ...Array.from(new Set(all.map((i) => i.category).filter(Boolean)))];
  const items = all.filter((i) => cat === "All" || i.category === cat).slice(0, MAX_NEWS);
  const [first, ...rest] = items;
  const edits = useNewsTldrEdits();
  const [openUrl, setOpenUrl] = useState<string | null>(null);
  const switchTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(switchTimer.current), []);
  /** Switching TL;DRs closes the open one first, then opens the new one once it has finished closing. */
  const setOpen = (url: string, open: boolean) => {
    clearTimeout(switchTimer.current);
    if (!open) return setOpenUrl(null);
    if (openUrl && openUrl !== url && !reducedMotion()) {
      setOpenUrl(null);
      switchTimer.current = setTimeout(() => setOpenUrl(url), DRAWER_MS);
    } else setOpenUrl(url);
  };
  const card = (item: NewsItem, featured?: boolean) => {
    const tldr = edits.tldrs[item.url] ?? NEWS_TLDR[item.url] ?? edits.auto[item.url];
    if (!tldr && !edits.canEdit) return <NewsCard key={item.url} item={item} featured={featured} />;
    return (
      <CardWithTldr
        key={item.url}
        item={item}
        featured={featured}
        tldr={tldr}
        source={(NEWS_TLDR[item.url] ?? edits.auto[item.url])?.source}
        auto={!!tldr && tldr === edits.auto[item.url]}
        edited={!!edits.tldrs[item.url]}
        canEdit={edits.canEdit}
        onSave={(t) => edits.save(item.url, t)}
        open={openUrl === item.url}
        setOpen={(o) => setOpen(item.url, o)}
      />
    );
  };

  return (
    <>
      <p className="muted news__lead">
        Latest from the{" "}
        <a href={NEWS_SOURCE} target="_blank" rel="noopener noreferrer">
          official Lost Ark site
        </a>
        .{" "}
        {status === "fallback" && data && `Couldn't reach the live feed; showing news saved on ${fmtDate(data.fetchedAt.slice(0, 10))}.`}
      </p>

      {!data && <p className="empty">Loading news…</p>}

      {cats.length > 2 && (
        <div className="chips news__filters" role="group" aria-label="Filter by category">
          {cats.map((c) => (
            <button key={c} className="chip" aria-pressed={cat === c} onClick={() => setCat(c)}>
              {c}
            </button>
          ))}
        </div>
      )}

      {!data ? null : first ? (
        <div className="newsgrid">
          {card(first, true)}
          {rest.map((i) => card(i))}
        </div>
      ) : (
        <p className="empty">No news in this category.</p>
      )}

      <p className="news__more">
        <a href={NEWS_SOURCE} target="_blank" rel="noopener noreferrer" className="pill-link">
          All news on playlostark.com ↗
        </a>
      </p>
    </>
  );
}

/** Fetches one of the JSON feeds (/api/streams, /api/balance). */
function useFeed<T>(path: string) {
  const [state, setState] = useState<{ items: T[] | null; error: string | null }>({ items: null, error: null });
  useEffect(() => {
    const ctrl = new AbortController();
    fetch(path, { signal: ctrl.signal })
      .then((r) => r.json().then((b) => (r.ok ? b : Promise.reject(new Error(b?.error ?? String(r.status))))))
      .then((d: FeedPayload<T>) => setState({ items: Array.isArray(d.items) ? d.items : [], error: null }))
      .catch((e) => e?.name !== "AbortError" && setState({ items: null, error: e instanceof Error ? e.message : "Couldn't load" }));
    return () => ctrl.abort();
  }, [path]);
  return state;
}

const fmtDateTime = (iso: string) => (iso ? dateFmt.format(new Date(iso)) : "");

const whenFmt = new Intl.DateTimeFormat(undefined, { weekday: "short", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });

/** Banner for a stream that is on air now or scheduled to start, from /api/streams/live. */
function LiveBanner() {
  const { items } = useFeed<LiveStream>("/api/streams/live");
  const now = useNow();
  if (!items?.length) return null;
  return (
    <div className="livebanners">
      {items.map((s) => {
        const start = s.start ? new Date(s.start) : null;
        const until = start ? start.getTime() - now.getTime() : 0;
        return (
          <a key={s.id} className={`livebanner livebanner--${s.state}`} href={s.url} target="_blank" rel="noopener noreferrer">
            <img src={s.thumbnail} alt="" className="livebanner__img" />
            <span className="livebanner__body">
              <span className="livebanner__tag">
                {s.state === "live" ? (
                  <>
                    <span className="livebanner__dot" aria-hidden="true" /> Live now
                  </>
                ) : (
                  "Upcoming stream"
                )}
              </span>
              <strong className="livebanner__title">{s.title}</strong>
              <span className="livebanner__when muted small">
                {s.state === "live"
                  ? start && `Started ${whenFmt.format(start)}`
                  : start && `${whenFmt.format(start)}${until > 0 ? ` · starts in ${formatDuration(until)}` : " · starting soon"}`}
              </span>
            </span>
            <span className="livebanner__cta">{s.state === "live" ? "Watch ↗" : "Open ↗"}</span>
          </a>
        );
      })}
    </div>
  );
}

function KoreaLive() {
  const { items, error } = useFeed<Video>("/api/streams");
  return (
    <>
      <LiveBanner />
      <p className="muted news__lead">
        Broadcasts from the official Korean{" "}
        <a href={KR_YOUTUBE_STREAMS} target="_blank" rel="noopener noreferrer">
          로스트아크 LOST ARK
        </a>{" "}
        YouTube channel: LOA ON and On Air streams, where new raids, classes and balance changes are announced first.
      </p>
      {error && <p className="empty">Couldn't load the stream list right now ({error}).</p>}
      {!items && !error && <p className="empty">Loading streams…</p>}
      {items && items.length === 0 && <p className="empty">No recent streams.</p>}
      {items && items.length > 0 && (
        <div className="newsgrid">
          {items.map((v, i) => (
            <a key={v.id} className={`newscard ${i === 0 ? "newscard--featured" : ""}`} href={v.url} target="_blank" rel="noopener noreferrer">
              <div className="newscard__img newscard__img--video">
                <img src={v.thumbnail} alt="" loading={i === 0 ? "eager" : "lazy"} />
                <span className="newscard__play" aria-hidden="true">
                  ▶
                </span>
              </div>
              <div className="newscard__body">
                <p className="newscard__meta">
                  <span className="newscard__cat">Korea</span>
                  <time dateTime={v.published}>{fmtDateTime(v.published)}</time>
                  {v.views > 0 && <span>{v.views.toLocaleString()} views</span>}
                </p>
                <h2 className="newscard__title">{v.title}</h2>
              </div>
            </a>
          ))}
        </div>
      )}
      <p className="news__more">
        <a href={KR_YOUTUBE_STREAMS} target="_blank" rel="noopener noreferrer" className="pill-link">
          All streams on YouTube ↗
        </a>
      </p>
    </>
  );
}

function BalancePatches() {
  const { items, error } = useFeed<BalancePatch>("/api/balance");
  const [live, setLive] = useState<typeof GLOBAL_BALANCE | null>(null);
  useEffect(() => {
    const ctrl = new AbortController();
    fetch("/api/balance/global", { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then(setLive)
      .catch(() => !ctrl.signal.aborted && setLive(GLOBAL_BALANCE));
    return () => ctrl.abort();
  }, []);
  return (
    <>
      <p className="muted news__lead">
        Class balance patches, summarised in English by{" "}
        <a href={MAXROLL_NEWS} target="_blank" rel="noopener noreferrer">
          Maxroll
        </a>
        . Korea gets them first; a new Korean patch that Maxroll hasn't covered yet opens the official notice in Google Translate. The patch
        marked <span className="globalbadge globalbadge--inline">✓ Global</span> is the newest one live on NA/EU.
      </p>
      {error && <p className="empty">Couldn't load balance patches right now ({error}).</p>}
      {!items && !error && <p className="empty">Loading balance patches…</p>}
      {items && items.length === 0 && <p className="empty">No recent balance patches.</p>}
      {items && items.length > 0 && (
        <ul className="noticelist">
          {items.map((p) => (
            <li key={p.url} className={p.source === "korea" ? "is-new" : p.url === live?.url ? "is-global" : ""}>
              <time className="noticelist__date" dateTime={p.date}>
                {fmtDateTime(p.date)}
              </time>
              <div className="noticelist__main">
                <a href={p.url} target="_blank" rel="noopener noreferrer" className="noticelist__title">
                  {p.title}
                </a>
                {p.url === live?.url && (
                  <span className="globalbadge" title={`Live on global since ${live.update}, ${live.date}`}>
                    ✓ Live on Global ·{" "}
                    <a href={live.link} target="_blank" rel="noopener noreferrer">
                      {live.update}
                    </a>
                    , {live.date}
                  </span>
                )}
                {p.source === "korea" ? (
                  <span className="muted small">
                    Not on Maxroll yet · Korean notice, opens translated ·{" "}
                    <a href={p.original} target="_blank" rel="noopener noreferrer" lang="ko">
                      {p.koreanTitle}
                    </a>
                  </span>
                ) : (
                  <span className="muted small">Maxroll</span>
                )}
              </div>
              <a className="pill-link noticelist__tr" href={p.url} target="_blank" rel="noopener noreferrer">
                {p.source === "korea" ? "Translate ↗" : "Read ↗"}
              </a>
            </li>
          ))}
        </ul>
      )}
      <p className="news__more">
        <a href={MAXROLL_NEWS} target="_blank" rel="noopener noreferrer" className="pill-link">
          All Lost Ark news on Maxroll ↗
        </a>
      </p>
    </>
  );
}


export function News({ path = "/news", dots }: { path?: string; dots?: NewsDots }) {
  const tab = NEWS_TABS.find((t) => t.path === path) ?? NEWS_TABS[0];
  return (
    <section className={`page ${tab.path === "/news/tldr" ? "page--tldrtab" : ""}`}>
      <header className="page__head">
        <h1>News</h1>
      </header>
      <nav className="subtabs" aria-label="News sections">
        {NEWS_TABS.map((t) => (
          <a key={t.path} href={t.path} onClick={linkHandler(t.path)} className="subtab" aria-current={t === tab ? "page" : undefined}>
            {t.label}
            {dots?.tabs[t.path as NewsSection] && <span className="newdot" role="img" aria-label="New" />}
          </a>
        ))}
      </nav>
      {tab.path === "/news/korea-live" ? (
        <KoreaLive />
      ) : tab.path === "/news/tldr" ? (
        <Tldr embedded />
      ) : tab.path === "/news/balance" ? (
        <BalancePatches />
      ) : (
        <OfficialNews />
      )}
    </section>
  );
}
