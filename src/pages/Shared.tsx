import { useEffect, useState } from "react";
import { raidById } from "../data/plannerRaids";
import { memberIsSupport, parties, requiredIlvl, type RaidGroup } from "../lib/groups";
import { canSwitchRole } from "../lib/planner";
import { ROSTER_ORIGIN } from "../lib/roster";
import { linkHandler } from "../lib/router";

interface SharedMember {
  name: string;
  className?: string;
  ilvl?: number;
  role?: "dps" | "support";
}

interface SharedPayload {
  region: "NA" | "CE";
  createdAt: string;
  groups: (Pick<RaidGroup, "raidId" | "mode" | "size" | "title" | "when"> & { slots: (SharedMember | null)[] })[];
}

const dateFmt = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" });
const bibleUrl = (region: string, name: string) => `${ROSTER_ORIGIN}/character/${region}/${encodeURIComponent(name)}`;

/** Read-only page for a shared raid group link (/share/<id>). Names open the character on lostark.bible. */
export function Shared({ id }: { id: string }) {
  const [data, setData] = useState<SharedPayload | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    fetch(`/api/share/${encodeURIComponent(id)}`)
      .then((r) => r.json().then((b) => (r.ok ? b : Promise.reject(new Error(b?.error ?? "Not found")))))
      .then((d: SharedPayload) => setData(d))
      .catch((e) => setError(e instanceof Error ? e.message : "Couldn't load these groups"));
  }, [id]);

  return (
    <section className="page">
      <header className="page__head">
        <p className="eyebrow">Shared raid {data && data.groups.length === 1 ? "group" : "groups"}</p>
        <h1>{data && data.groups.length === 1 ? data.groups[0].title || raidById(data.groups[0].raidId)?.name || "Raid group" : "Raid groups"}</h1>
        <p className="muted">
          {data ? `Shared ${dateFmt.format(new Date(data.createdAt))}. ` : ""}Click a name to open that character on lostark.bible.{" "}
          <a href="/extras/groups" onClick={linkHandler("/extras/groups")}>
            Plan your own groups →
          </a>
        </p>
      </header>

      {error && <p className="empty">{error}</p>}
      {!data && !error && <p className="empty">Loading…</p>}

      {data && (
        <div className="charcards">
          {data.groups.map((g, gi) => {
            const raid = raidById(g.raidId);
            const mode = raid?.modes[g.mode];
            const need = requiredIlvl(g);
            const filled = g.slots.filter(Boolean).length;
            return (
              <article key={gi} className="charcard groupcard">
                <header className="charcard__head">
                  <div className="charcard__title">
                    <h2>{g.title || raid?.name || "Raid group"}</h2>
                    <p className="muted small">
                      {[raid?.name, mode?.label, mode?.ilvl].filter(Boolean).join(" · ")}
                      {g.when ? ` · ${g.when}` : ""}
                    </p>
                  </div>
                  <span className={`charcard__count ${filled === g.size ? "is-done" : ""}`}>
                    {filled}/{g.size}
                  </span>
                </header>
                {parties(g as RaidGroup).map((party, p) => {
                  const supports = party.filter((m) => memberIsSupport(m)).length;
                  return (
                    <section key={p} className="party">
                      <p className="party__head small muted">
                        <span>Party {p + 1}</span>
                        <span className={supports === 1 ? "party__ok" : ""}>
                          {supports} support{supports === 1 ? "" : "s"}
                        </span>
                      </p>
                      <ul className="slots">
                        {party.map((m, i) =>
                          m ? (
                            <li key={i} className={`slot ${memberIsSupport(m) ? "slot--support" : ""}`}>
                              <span className={`dot ${memberIsSupport(m) ? "dot--support" : ""}`} />
                              <div className="slot__main">
                                <a className="slot__name slot__link" href={bibleUrl(data.region, m.name)} target="_blank" rel="noopener noreferrer" title={`Open ${m.name} on lostark.bible`}>
                                  {m.name} <span aria-hidden="true">↗</span>
                                </a>
                                <span className="muted small">
                                  {m.className || "Class unknown"}
                                  {m.ilvl ? <span className={need && m.ilvl < need ? "slot__low" : ""}> · {m.ilvl}</span> : null}
                                </span>
                              </div>
                              {canSwitchRole(m.className) && (
                                <span className={`rolebtn rolebtn--${memberIsSupport(m) ? "support" : "dps"} rolebtn--static`}>{memberIsSupport(m) ? "Support" : "DPS"}</span>
                              )}
                            </li>
                          ) : (
                            <li key={i} className="slot slot--open muted small">
                              Open spot
                            </li>
                          ),
                        )}
                      </ul>
                    </section>
                  );
                })}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
