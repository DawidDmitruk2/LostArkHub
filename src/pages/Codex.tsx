import { useState } from "react";
import { CODEX, CODEX_CATEGORIES, ITEM_TRANSFER, type CodexCategory } from "../data/codex";

/** Part 2 item lookup: what each item is for and where it comes from. */
export function Codex() {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<"All" | CodexCategory>("All");
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const match = CODEX.filter((i) => {
    const text = [i.name, i.kr, i.category, i.use, ...i.sources].join(" ").toLowerCase();
    return (cat === "All" || i.category === cat) && words.every((w) => text.includes(w));
  });
  const groups = CODEX_CATEGORIES.map((c) => ({ c, items: match.filter((i) => i.category === c) })).filter((g) => g.items.length);

  return (
    <section className="page">
      <header className="page__head">
        <h1>Item codex</h1>
        <p className="muted">
          Part 2 items: what they're for and where to get them. For your old items, see{" "}
          <a href={ITEM_TRANSFER} target="_blank" rel="noopener noreferrer">
            what each one becomes
          </a>
          .
        </p>
      </header>
      <div className="toolbar">
        <input className="search" type="search" placeholder="Search an item, use or source…" aria-label="Search items" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="chips" role="group" aria-label="Filter by category">
          {(["All", ...CODEX_CATEGORIES] as const).map((c) => (
            <button key={c} className="chip" aria-pressed={cat === c} onClick={() => setCat(c)}>
              {c}
            </button>
          ))}
        </div>
      </div>

      {groups.length === 0 && <p className="empty">No items match “{q}”.</p>}
      {groups.map(({ c, items }) => (
        <section key={c} className="classgroup">
          <h2 className="classgroup__title">{c}</h2>
          <ul className="codex">
            {items.map((i) => (
              <li key={i.name} className="codex__item">
                <img src={`/items/${i.icon}.webp`} alt="" width={44} height={44} loading="lazy" />
                <div>
                  <h3 title={i.kr}>
                    {i.href ? (
                      <a className="codex__link" href={i.href} target="_blank" rel="noopener noreferrer" title="See what each old item becomes">
                        {i.name} ↗
                      </a>
                    ) : (
                      i.name
                    )}
                    {i.translated && <span title="Our own translation: the official English name isn't known yet">*</span>}
                  </h3>
                  <dl>
                    <dt>Used for</dt>
                    <dd>{i.use}</dd>
                    <dt>Source</dt>
                    <dd>
                      <ul>
                        {i.sources.map((s) => (
                          <li key={s}>{s}</li>
                        ))}
                      </ul>
                    </dd>
                  </dl>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <p className="muted small">Based on the Korean version. * Our own translation; the official English name isn't known yet.</p>
    </section>
  );
}
