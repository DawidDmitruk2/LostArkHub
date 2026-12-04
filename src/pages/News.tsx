import { useEffect, useState } from "react";
import snapshot from "../data/news-snapshot.json";
import { KR_YOUTUBE_STREAMS, MAXROLL_NEWS, type BalancePatch, type FeedPayload, type LiveStream, type Video } from "../lib/feeds";
import { formatDuration } from "../lib/resets";
import { useNow } from "../lib/useNow";
import { NEWS_SOURCE, type NewsItem, type NewsPayload } from "../lib/news";
import { linkHandler } from "../lib/router";
import { load, save } from "../lib/storage";
import { Tldr } from "./Tldr";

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

/** Whether this page load has fetched the news yet: a refresh (a new page load) always checks for new posts. */
let checkedThisLoad = false;

/** The last news list this browser fetched, so a refresh shows it right away instead of the older bundled list. */
const NEWS_KEY = "lah.news";

/** The newer of the saved list and the bundled snapshot. */
function initialNews(): NewsPayload {
  const saved = load<NewsPayload | null>(NEWS_KEY, null);
  const bundled = snapshot as NewsPayload;
  const ok = saved && Array.isArray(saved.items) && saved.items.length > 0 && typeof saved.fetchedAt === "string";
  return ok && saved.fetchedAt > bundled.fetchedAt ? saved : bundled;
}

function useOfficialNews() {
  const [data, setData] = useState<NewsPayload>(initialNews);
  const [status, setStatus] = useState<Status>("loading");

  useEffect(() => {
    const ctrl = new AbortController();
    const fresh = !checkedThisLoad;
    fetch(fresh ? "/api/news?fresh=1" : "/api/news", { signal: ctrl.signal, ...(fresh ? { cache: "no-store" as const } : {}) })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: NewsPayload) => {
        if (!Array.isArray(d.items) || d.items.length === 0) throw new Error("empty");
        checkedThisLoad = true;
        save(NEWS_KEY, d);
        setData(d);
        setStatus("live");
      })
      .catch((e) => {
        if (e?.name !== "AbortError") setStatus("fallback");
      });
    return () => ctrl.abort();
  }, []);

  return { data, status };
}

function OfficialNews() {
  const { data, status } = useOfficialNews();
  const [cat, setCat] = useState("All");
  const cats = ["All", ...Array.from(new Set(data.items.map((i) => i.category).filter(Boolean)))];
  const items = data.items.filter((i) => cat === "All" || i.category === cat);
  const [first, ...rest] = items;

  return (
    <>
      <p className="muted news__lead">
        Latest from the{" "}
        <a href={NEWS_SOURCE} target="_blank" rel="noopener noreferrer">
          official Lost Ark site
        </a>
        .{" "}
        {status === "loading" && "Checking for updates…"}
        {status === "fallback" && `Couldn't reach the live feed; showing news saved on ${fmtDate(data.fetchedAt.slice(0, 10))}.`}
      </p>

      {cats.length > 2 && (
        <div className="chips news__filters" role="group" aria-label="Filter by category">
          {cats.map((c) => (
            <button key={c} className="chip" aria-pressed={cat === c} onClick={() => setCat(c)}>
              {c}
            </button>
          ))}
        </div>
      )}

      {first ? (
        <div className="newsgrid">
          <NewsCard item={first} featured />
          {rest.map((i) => (
            <NewsCard key={i.url} item={i} />
          ))}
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
  return (
    <>
      <p className="muted news__lead">
        Class balance patches, summarised in English by{" "}
        <a href={MAXROLL_NEWS} target="_blank" rel="noopener noreferrer">
          Maxroll
        </a>
        . Korea gets them first; a new Korean patch that Maxroll hasn't covered yet opens the official notice in Google Translate.
      </p>
      {error && <p className="empty">Couldn't load balance patches right now ({error}).</p>}
      {!items && !error && <p className="empty">Loading balance patches…</p>}
      {items && items.length === 0 && <p className="empty">No recent balance patches.</p>}
      {items && items.length > 0 && (
        <ul className="noticelist">
          {items.map((p) => (
            <li key={p.url} className={p.source === "korea" ? "is-new" : ""}>
              <time className="noticelist__date" dateTime={p.date}>
                {fmtDateTime(p.date)}
              </time>
              <div className="noticelist__main">
                <a href={p.url} target="_blank" rel="noopener noreferrer" className="noticelist__title">
                  {p.title}
                </a>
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

const NEWS_TABS = [
  { path: "/news", label: "Official news" },
  { path: "/news/korea-live", label: "Korea livestreams" },
  { path: "/news/tldr", label: "TL;DR" },
  { path: "/news/balance", label: "Balance patches" },
];

export const NEWS_PATHS = NEWS_TABS.map((t) => t.path);

export function News({ path = "/news" }: { path?: string }) {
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
