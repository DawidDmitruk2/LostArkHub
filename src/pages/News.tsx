import { useEffect, useState } from "react";
import snapshot from "../data/news-snapshot.json";
import { NEWS_SOURCE, type NewsItem, type NewsPayload } from "../lib/news";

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

export function News() {
  const [data, setData] = useState<NewsPayload>(snapshot as NewsPayload);
  const [status, setStatus] = useState<Status>("loading");
  const [cat, setCat] = useState("All");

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

  const cats = ["All", ...Array.from(new Set(data.items.map((i) => i.category).filter(Boolean)))];
  const items = data.items.filter((i) => cat === "All" || i.category === cat);
  const [first, ...rest] = items;

  return (
    <section className="page">
      <header className="page__head">
        <h1>News</h1>
        <p className="muted">
          Latest from the{" "}
          <a href={NEWS_SOURCE} target="_blank" rel="noopener noreferrer">
            official Lost Ark site
          </a>
          .{" "}
          {status === "loading" && "Checking for updates…"}
          {status === "fallback" && `Couldn't reach the live feed; showing news saved on ${fmtDate(data.fetchedAt.slice(0, 10))}.`}
        </p>
      </header>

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
    </section>
  );
}
