import { useState, type SubmitEvent } from "react";
import { combatPowerFor } from "../lib/planner";
import { ROSTER_REGIONS, parsePastedRoster, rosterPageUrl, type RosterMember, type RosterPayload, type RosterRegion } from "../lib/roster";
import { CombatPowerValue } from "./Gold";

/** Looks up a whole roster on lostark.bible by one character's name, and lets you pick who to add. */
export function RosterImport(props: {
  existing: string[];
  region?: RosterRegion;
  onImport: (members: RosterMember[], region: RosterRegion) => void;
  onClose: () => void;
}) {
  const [region, setRegion] = useState<RosterRegion>(props.region ?? "NA");
  const [name, setName] = useState("");
  const [status, setStatus] = useState<{ loading?: boolean; error?: string }>({});
  const [members, setMembers] = useState<RosterMember[] | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [paste, setPaste] = useState<string | null>(null);
  const have = new Set(props.existing.map((n) => n.toLowerCase()));

  const show = (list: RosterMember[]) => {
    setMembers(list);
    setPicked(new Set(list.filter((m) => !have.has(m.name.toLowerCase())).map((m) => m.name)));
  };

  const readPaste = () => {
    const list = parsePastedRoster(paste ?? "");
    if (list.length === 0) return setStatus({ error: "Couldn't find any characters in that text. Copy the whole roster page and try again." });
    setStatus({});
    show(list);
  };

  const lookup = async (e: SubmitEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setStatus({ loading: true });
    setMembers(null);
    try {
      const res = await fetch(`/api/roster?region=${region}&name=${encodeURIComponent(name.trim())}`);
      const body = (await res.json()) as RosterPayload | { error: string };
      if (!res.ok || "error" in body) throw new Error("error" in body ? body.error : `Lookup failed (${res.status})`);
      show(body.members);
      setStatus({});
      setPaste(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Lookup failed";
      // lostark.bible blocks lookups from Cloudflare servers; fall back to pasting the roster page.
      setStatus({ error: /No character named/.test(msg) ? msg : "Automatic lookup isn't available right now. Paste the roster page instead:" });
      setPaste((p) => p ?? "");
    }
  };

  const toggle = (n: string) =>
    setPicked((p) => {
      const next = new Set(p);
      if (next.has(n)) next.delete(n);
      else next.add(n);
      return next;
    });

  return (
    <div className="roster card">
      <form className="addform" onSubmit={lookup}>
        <label className="field field--region">
          <span className="small muted">Region</span>
          <select value={region} onChange={(e) => setRegion(e.target.value as RosterRegion)}>
            {ROSTER_REGIONS.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </label>
        <label className="field field--grow">
          <span className="small muted">Any character on the roster</span>
          <input autoFocus maxLength={32} placeholder="Character name" value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <div className="addform__buttons">
          <button className="btn" type="submit" disabled={!name.trim() || status.loading}>
            {status.loading ? "Looking up…" : "Look up"}
          </button>
          <button className="btn btn--ghost" type="button" onClick={props.onClose}>
            Close
          </button>
        </div>
      </form>
      <p className="muted small">
        Pulled from{" "}
        <a href="https://lostark.bible/" target="_blank" rel="noopener noreferrer">
          lostark.bible
        </a>
        . The character must have been looked up there at least once. Raids are picked from each character's item level.{" "}
        {paste === null && (
          <button type="button" className="linkbtn" onClick={() => setPaste("")}>
            Paste the roster instead
          </button>
        )}
      </p>
      {status.error && <p className="roster__error">{status.error}</p>}
      {paste !== null && (
        <div className="roster__paste">
          <ol className="muted small">
            <li>
              Open{" "}
              {name.trim() ? (
                <a href={rosterPageUrl(region, name)} target="_blank" rel="noopener noreferrer">
                  {name.trim()}'s roster on lostark.bible ↗
                </a>
              ) : (
                <>your roster on lostark.bible (lostark.bible/character/{region}/&lt;name&gt;/roster)</>
              )}
              .
            </li>
            <li>Press Ctrl+A, then Ctrl+C to copy the whole page.</li>
            <li>Paste it below.</li>
          </ol>
          <textarea rows={4} placeholder="Paste the roster page here" value={paste} onChange={(e) => setPaste(e.target.value)} aria-label="Pasted roster" />
          <div className="addform__buttons">
            <button className="btn" type="button" disabled={!paste.trim()} onClick={readPaste}>
              Read roster
            </button>
          </div>
        </div>
      )}
      {members && (
        <>
          <ul className="roster__list">
            {members.map((m) => (
              <li key={m.name}>
                <label>
                  <input type="checkbox" checked={picked.has(m.name)} onChange={() => toggle(m.name)} />
                  <span className="roster__name">{m.name}</span>
                  <span className="roster__class muted small">{m.className || "—"}</span>
                  <span className="roster__ilvl small">{Math.floor(m.ilvl)}</span>
                  <span className="roster__cp">
                    {(() => {
                      const cp = combatPowerFor(m);
                      return cp ? <CombatPowerValue cp={cp} /> : <span className="muted small">—</span>;
                    })()}
                  </span>
                  <span className="roster__added small">{have.has(m.name.toLowerCase()) ? "added" : ""}</span>
                </label>
              </li>
            ))}
          </ul>
          <div className="addform__buttons">
            <button className="btn" disabled={picked.size === 0} onClick={() => props.onImport(members.filter((m) => picked.has(m.name)), region)}>
              Add {picked.size} character{picked.size === 1 ? "" : "s"}
            </button>
            <button className="btn btn--ghost" onClick={() => setPicked(new Set(picked.size === members.length ? [] : members.map((m) => m.name)))}>
              {picked.size === members.length ? "Select none" : "Select all"}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
