import { useState } from "react";
import { Category } from "../components/Category";
import type { CategoryIconName } from "../components/CategoryIcon";
import { CODEX, CODEX_CATEGORIES, ITEM_TRANSFER, type CodexCategory, type CodexItem } from "../data/codex";

/** Accent colour and icon per category. */
const LOOK: Record<CodexCategory, [color: string, icon: CategoryIconName]> = {
  Honing: ["red", "hammer"],
  Refining: ["teal", "reroll"],
  "Magick Infusion": ["purple", "spark"],
  "Ark Grid": ["gold", "grid"],
  "Gems & engravings": ["pink", "gem"],
  Gear: ["blue", "shield"],
  "Life skills & Stronghold": ["green", "leaf"],
  "Battle items": ["red", "bolt"],
  Companions: ["teal", "people"],
  Paradise: ["purple", "key"],
  Currency: ["gold", "coin"],
};

/** Longer source lists start with this many. */
const FEW = 3;

/** Where an item comes from; a long list is cut short until the arrow is clicked, or when the search matches a hidden source. */
function Sources({ item, words }: { item: CodexItem; words: string[] }) {
  const [open, setOpen] = useState(false);
  const long = item.sources.length > FEW + 1;
  const found = words.length > 0 && item.sources.slice(FEW).some((s) => words.some((w) => s.toLowerCase().includes(w)));
  const shown = open || found;
  const chips = (list: string[]) => list.map((s) => <li key={s}>{s}</li>);
  return (
    <div className="codex__source">
      {long ? (
        <button type="button" className="codex__more" aria-expanded={shown} aria-label={`Source: all ${item.sources.length} for ${item.name}`} disabled={found} onClick={() => setOpen(!open)}>
          Source
          <svg viewBox="0 0 10 6" width={10} height={6} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M1 1l4 4 4-4" />
          </svg>
        </button>
      ) : (
        <span>Source</span>
      )}
      <ul className={long ? "codex__first" : undefined} data-more={(long && !shown) || undefined} onClick={long && !shown ? () => setOpen(true) : undefined}>
        {chips(long ? item.sources.slice(0, FEW) : item.sources)}
      </ul>
      {long && (
        <div className="codex__rest" data-open={shown || undefined} inert={!shown}>
          <ul>{chips(item.sources.slice(FEW))}</ul>
        </div>
      )}
    </div>
  );
}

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
        <div className="chips chips--plain" role="group" aria-label="Filter by category">
          {(["All", ...CODEX_CATEGORIES] as const).map((c) => (
            <button key={c} className="chip" aria-pressed={cat === c} onClick={() => setCat(c)}>
              {c}
            </button>
          ))}
        </div>
      </div>

      {groups.length === 0 && <p className="empty">No items match “{q}”.</p>}
      {groups.map(({ c, items }) => (
        <Category key={c} title={c} color={LOOK[c][0]} icon={LOOK[c][1]}>
          <ul className="codex">
            {items.map((i) => (
              <li key={i.name} className="codex__item">
                <img src={`/items/${i.icon}.webp`} alt="" width={44} height={44} loading="lazy" />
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
                <p>{i.use}</p>
                <Sources item={i} words={words} />
              </li>
            ))}
          </ul>
        </Category>
      ))}
      <p className="muted small">Based on the Korean version. * Our own translation; the official English name isn't known yet.</p>
    </section>
  );
}
