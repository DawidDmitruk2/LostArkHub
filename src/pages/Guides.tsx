import { useState } from "react";
import { GUIDE_SECTIONS, NEXUS_ORIGIN, guideUrl } from "../data/guides";

export function Guides() {
  const [q, setQ] = useState("");
  const needle = q.trim().toLowerCase();
  const sections = GUIDE_SECTIONS.map((s) => ({
    ...s,
    links: s.links.filter((l) => !needle || `${l.title} ${l.blurb} ${s.title}`.toLowerCase().includes(needle)),
  })).filter((s) => s.links.length);

  return (
    <section className="page">
      <header className="page__head">
        <h1>Guides</h1>
        <p className="muted">
          System guides and tools collected by{" "}
          <a href={NEXUS_ORIGIN} target="_blank" rel="noopener noreferrer">
            Lost Ark Nexus
          </a>
          .
        </p>
      </header>

      <input className="search" type="search" placeholder="Search guides…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search guides" />

      {sections.length === 0 && <p className="empty">No guides match “{q}”.</p>}
      {sections.map((s) => (
        <section key={s.title} className="classgroup">
          <h2 className="classgroup__title">{s.title}</h2>
          <div className="classgrid">
            {s.links.map((l) => (
              <a key={l.key} className="classtile" href={guideUrl(l.key)} target="_blank" rel="noopener noreferrer">
                <span className="classtile__top">
                  <span className="classtile__name">{l.title}</span>
                </span>
                <span className="classtile__engr">{l.blurb}</span>
                <span className="classtile__go" aria-hidden="true">
                  ↗
                </span>
              </a>
            ))}
          </div>
        </section>
      ))}
    </section>
  );
}
