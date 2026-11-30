import { useEffect, useState } from "react";
import snapshot from "../data/news-snapshot.json";
import { KR_BALANCE_SEARCH, KR_YOUTUBE_STREAMS, translateUrl, type FeedPayload, type Notice, type Video } from "../lib/feeds";
import { NEWS_SOURCE, type NewsItem, type NewsPayload } from "../lib/news";
import { linkHandler } from "../lib/router";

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

function useOfficialNews() {
  const [data, setData] = useState<NewsPayload>(snapshot as NewsPayload);
  const [status, setStatus] = useState<Status>("loading");

  useEffect(() => {
    const ctrl = new AbortController();
    fetch("/api/news", { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: NewsPayload) => {
        if (!Array.isArray(d.items) || d.items.length === 0) throw new Error("empty");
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

function KoreaLive() {
  const { items, error } = useFeed<Video>("/api/streams");
  return (
    <>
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

const BALANCE_RE = /balance|class (changes|updates?)|skill changes/i;

function BalancePatches() {
  const { items, error } = useFeed<Notice>("/api/balance");
  const { data } = useOfficialNews();
  const global = data.items.filter((i) => BALANCE_RE.test(`${i.title} ${i.summary}`));
  return (
    <>
      <p className="muted news__lead">
        Korean update notices that include balance changes (they reach NA/EU later), plus any balance posts on the global site.
      </p>
      <section className="balance">
        <h2 className="classgroup__title">Korea</h2>
        {error && <p className="empty">Couldn't load Korean notices right now ({error}).</p>}
        {!items && !error && <p className="empty">Loading notices…</p>}
        {items && items.length === 0 && <p className="empty">No recent balance notices.</p>}
        {items && items.length > 0 && (
          <ul className="noticelist">
            {items.map((n) => (
              <li key={n.url}>
                <time className="noticelist__date" dateTime={n.date}>
                  {fmtDateTime(n.date)}
                </time>
                <div className="noticelist__main">
                  <a href={n.url} target="_blank" rel="noopener noreferrer" className="noticelist__title">
                    {n.label}
                  </a>
                  <span className="muted small" lang="ko">
                    {n.title}
                  </span>
                </div>
                <a className="pill-link noticelist__tr" href={translateUrl(n.url)} target="_blank" rel="noopener noreferrer">
                  Translate ↗
                </a>
              </li>
            ))}
          </ul>
        )}
        <p className="small">
          <a href={KR_BALANCE_SEARCH} target="_blank" rel="noopener noreferrer">
            All matching notices on lostark.game.onstove.com ↗
          </a>
        </p>
      </section>
      <section className="balance">
        <h2 className="classgroup__title">NA / EU</h2>
        {global.length === 0 ? (
          <p className="empty">No balance posts among the latest global news.</p>
        ) : (
          <div className="newsgrid">
            {global.map((i) => (
              <NewsCard key={i.url} item={i} />
            ))}
          </div>
        )}
      </section>
    </>
  );
}

const NEWS_TABS = [
  { path: "/news", label: "Official news" },
  { path: "/news/korea-live", label: "Korea livestreams" },
  { path: "/news/balance", label: "Balance patches" },
];

export function News({ path = "/news" }: { path?: string }) {
  const tab = NEWS_TABS.find((t) => t.path === path) ?? NEWS_TABS[0];
  return (
    <section className="page">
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
      {tab.path === "/news/korea-live" ? <KoreaLive /> : tab.path === "/news/balance" ? <BalancePatches /> : <OfficialNews />}
    </section>
  );
}
