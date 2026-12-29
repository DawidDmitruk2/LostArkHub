import { useEffect, useState } from "react";
import { ClassIcon } from "../components/ClassIcon";
import { raidById } from "../data/plannerRaids";
import { api, useAuth } from "../lib/auth";
import { reportUrl } from "../lib/contact";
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
  updatedAt: string | null;
  groups: (Pick<RaidGroup, "raidId" | "mode" | "size" | "title" | "when"> & { slots: (SharedMember | null)[] })[];
}

const REFRESH = 120_000;
const timeFmt = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
const bibleUrl = (region: string, name: string) => `${ROSTER_ORIGIN}/character/${region}/${encodeURIComponent(name)}`;

/** Read-only page for a live raid group link (/share/<id>): the group as its owner has it now. Names open the character on lostark.bible. */
export function Shared({ id }: { id: string }) {
  const { user } = useAuth();
  const [data, setData] = useState<SharedPayload | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    let alive = true;
    let last = 0;
    let shown = false;
    const refresh = async () => {
      if (document.visibilityState !== "visible") return;
      last = Date.now();
      try {
        const r = await fetch(`/api/share/${encodeURIComponent(id)}`);
        const b = (await r.json()) as SharedPayload & { error?: string };
        if (!alive) return;
        if (r.ok) {
          shown = true;
          setData(b);
          setError(null);
        } else if (r.status === 404) {
          setData(null); // Sharing was stopped or the group deleted.
          setError(b.error ?? "Not found");
        } else throw new Error();
      } catch {
        // Keep showing what we have; only the first load reports a failure.
        if (alive && !shown) setError("Couldn't load these groups");
      }
    };
    void refresh();
    const timer = setInterval(() => void refresh(), REFRESH);
    const onShow = () => Date.now() - last > 10_000 && void refresh();
    document.addEventListener("visibilitychange", onShow);
    return () => {
      alive = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onShow);
    };
  }, [id]);

  const remove = async () => {
    if (!window.confirm("Remove this link for everyone?")) return;
    try {
      await api(`/api/share/${encodeURIComponent(id)}`, { method: "DELETE" });
      setData(null);
      setError("Link removed");
    } catch (e) {
      window.alert(e instanceof Error ? e.message : "Couldn't remove it");
    }
  };

  return (
    <section className="page">
      <header className="page__head">
        <p className="eyebrow">Shared raid {data && data.groups.length === 1 ? "group" : "groups"}</p>
        <h1>{data && data.groups.length === 1 ? data.groups[0].title || raidById(data.groups[0].raidId)?.name || "Raid group" : "Raid groups"}</h1>
        <p className="muted">
          {data?.updatedAt ? `Updates by itself · last change ${timeFmt.format(new Date(data.updatedAt))}. ` : ""}Click a name to open that character on lostark.bible.{" "}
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
                    </p>
                    {g.when && (
                      <p className="groupcard__time">
                        <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                          <circle cx="10" cy="10" r="7.5" />
                          <path d="M10 5.8V10l2.8 1.8" />
                        </svg>
                        {g.when}
                      </p>
                    )}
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
                              <ClassIcon className={m.className} />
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
      {data && (
        <p className="muted small">
          Something wrong here? <a href={reportUrl(`${window.location.origin}/share/${id}`)}>Report this {data.groups.length === 1 ? "group" : "page"}</a>
          {user?.admin && (
            <>
              {" · "}
              <button className="linkbtn" onClick={() => void remove()}>
                Remove link
              </button>
            </>
          )}
        </p>
      )}
    </section>
  );
}
