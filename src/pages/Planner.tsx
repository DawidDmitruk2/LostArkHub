import { useEffect, useMemo, useState, type FormEvent } from "react";
import { RESET_SCHEDULE } from "../data/resets";
import {
  addActivity,
  addCharacter,
  clearCharacter,
  defaultState,
  importCharacters,
  isPlannerState,
  progressKey,
  removeActivity,
  removeCharacter,
  renameCharacter,
  rollover,
  toggleAll,
  toggleGate,
  type Activity,
  type PlannerState,
  type ResetKind,
} from "../lib/planner";
import { ROSTER_REGIONS, type RosterMember, type RosterPayload, type RosterRegion } from "../lib/roster";
import { formatDuration, lastDailyReset, lastWeeklyReset, nextWeeklyReset } from "../lib/resets";
import { useStored } from "../lib/store";
import { useNow } from "../lib/useNow";

const uid = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Math.random()).slice(2));

function currentPeriods(now: Date) {
  return {
    daily: lastDailyReset(now, RESET_SCHEDULE).getTime(),
    weekly: lastWeeklyReset(now, RESET_SCHEDULE).getTime(),
  };
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 20 20" width="14" height="14" aria-hidden="true">
      <path d="M4 10.5 8 14.5 16 6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ActivityRow(props: {
  act: Activity;
  gates: number[];
  onGate: (g: number) => void;
  onAll: () => void;
  onRemove: () => void;
}) {
  const { act, gates } = props;
  const complete = gates.length >= act.gates;
  return (
    <li className={`activity ${complete ? "is-complete" : ""}`}>
      <button
        className="activity__check"
        onClick={props.onAll}
        aria-pressed={complete}
        aria-label={complete ? `Mark ${act.name} not done` : `Mark all of ${act.name} done`}
      >
        <CheckIcon />
      </button>
      <div className="activity__main">
        <span className="activity__name">{act.name}</span>
        <span className="activity__meta">
          {act.reset === "daily" ? "Daily" : "Weekly"} · {gates.length}/{act.gates} {act.gates === 1 ? "clear" : "gates"}
        </span>
      </div>
      {act.gates > 1 && (
        <div className="gatepills" role="group" aria-label={`${act.name} gates`}>
          {Array.from({ length: act.gates }, (_, i) => (
            <button key={i} className="gatepill" aria-pressed={gates.includes(i)} onClick={() => props.onGate(i)}>
              G{i + 1}
            </button>
          ))}
        </div>
      )}
      <button className="iconbtn activity__remove" onClick={props.onRemove} aria-label={`Remove ${act.name}`} title="Remove">
        ×
      </button>
    </li>
  );
}

function RosterImport(props: { existing: string[]; onImport: (members: RosterMember[]) => void; onClose: () => void }) {
  const [region, setRegion] = useState<RosterRegion>("NA");
  const [name, setName] = useState("");
  const [status, setStatus] = useState<{ loading?: boolean; error?: string }>({});
  const [members, setMembers] = useState<RosterMember[] | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const have = new Set(props.existing.map((n) => n.toLowerCase()));

  const lookup = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setStatus({ loading: true });
    setMembers(null);
    try {
      const res = await fetch(`/api/roster?region=${region}&name=${encodeURIComponent(name.trim())}`);
      const body = (await res.json()) as RosterPayload | { error: string };
      if (!res.ok || "error" in body) throw new Error("error" in body ? body.error : `Lookup failed (${res.status})`);
      setMembers(body.members);
      setPicked(new Set(body.members.filter((m) => !have.has(m.name.toLowerCase())).map((m) => m.name)));
      setStatus({});
    } catch (err) {
      setStatus({ error: err instanceof Error ? err.message : "Lookup failed" });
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
        <label className="field">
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
        . The character must have been looked up there at least once.
      </p>
      {status.error && <p className="roster__error">{status.error}</p>}
      {members && (
        <>
          <ul className="roster__list">
            {members.map((m) => (
              <li key={m.name}>
                <label>
                  <input type="checkbox" checked={picked.has(m.name)} onChange={() => toggle(m.name)} />
                  <span className="roster__name">{m.name}</span>
                  <span className="muted small">
                    {m.className} · {Math.floor(m.ilvl)}
                    {have.has(m.name.toLowerCase()) && " · already added"}
                  </span>
                </label>
              </li>
            ))}
          </ul>
          <div className="addform__buttons">
            <button className="btn" disabled={picked.size === 0} onClick={() => props.onImport(members.filter((m) => picked.has(m.name)))}>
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

export function Planner() {
  const now = useNow();
  const periods = currentPeriods(now);

  const [state, setState] = useStored<PlannerState>(
    "planner",
    () => defaultState(currentPeriods(new Date())),
    (v) => (isPlannerState(v) ? rollover(v, currentPeriods(new Date())) : null),
  );
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ name: "", gates: 2, reset: "weekly" as ResetKind });
  const [editingChar, setEditingChar] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);

  // Persist the rollover when a reset passes while the page is open.
  useEffect(() => {
    setState((s) => rollover(s, periods));
  }, [periods.daily, periods.weekly]); // eslint-disable-line react-hooks/exhaustive-deps

  const char = state.characters.find((c) => c.id === state.activeId) ?? state.characters[0];
  const totals = useMemo(() => {
    let done = 0;
    let all = 0;
    let finished = 0;
    for (const a of state.activities) {
      const g = state.done[progressKey(char.id, a.id)]?.length ?? 0;
      done += Math.min(g, a.gates);
      all += a.gates;
      if (g >= a.gates) finished++;
    }
    return { done, all, finished, pct: all ? done / all : 0 };
  }, [state, char.id]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    setState((s) => addActivity(s, form, uid()));
    setForm({ name: "", gates: 2, reset: "weekly" });
    setAdding(false);
  };

  const weekly = state.activities.filter((a) => a.reset === "weekly");
  const daily = state.activities.filter((a) => a.reset === "daily");
  const row = (a: Activity) => (
    <ActivityRow
      key={a.id}
      act={a}
      gates={state.done[progressKey(char.id, a.id)] ?? []}
      onGate={(g) => setState((s) => toggleGate(s, char.id, a.id, g))}
      onAll={() => setState((s) => toggleAll(s, char.id, a))}
      onRemove={() => setState((s) => removeActivity(s, a.id))}
    />
  );

  return (
    <section className="page page--narrow">
      <header className="page__head">
        <h1>Planner</h1>
        <p className="muted">
          Weekly raid checklist per character. Clears itself in {formatDuration(nextWeeklyReset(now, RESET_SCHEDULE).getTime() - now.getTime())}.
        </p>
      </header>

      <div className="chars" role="tablist" aria-label="Characters">
        {state.characters.map((c) =>
          editingChar === c.id ? (
            <input
              key={c.id}
              className="char char--edit"
              autoFocus
              defaultValue={c.name}
              maxLength={24}
              aria-label="Character name"
              onBlur={(e) => {
                if (e.target.value.trim()) setState((s) => renameCharacter(s, c.id, e.target.value));
                setEditingChar(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.currentTarget.blur();
                if (e.key === "Escape") setEditingChar(null);
              }}
            />
          ) : (
            <button
              key={c.id}
              role="tab"
              className="char"
              aria-selected={c.id === char.id}
              onClick={() => setState((s) => ({ ...s, activeId: c.id }))}
              onDoubleClick={() => setEditingChar(c.id)}
              title={[c.className, c.ilvl, "Double-click to rename"].filter(Boolean).join(" · ")}
            >
              {c.name}
              {c.ilvl ? <span className="char__ilvl">{c.ilvl}</span> : null}
            </button>
          ),
        )}
        <button
          className="char char--add"
          onClick={() => setState((s) => addCharacter(s, `Alt ${s.characters.length}`, uid()))}
          aria-label="Add character"
        >
          + Character
        </button>
        <button className="char char--add" onClick={() => setImporting((v) => !v)} aria-expanded={importing}>
          Import roster
        </button>
      </div>

      {importing && (
        <RosterImport
          existing={state.characters.map((c) => c.name)}
          onClose={() => setImporting(false)}
          onImport={(members) => {
            setState((s) => importCharacters(s, members, uid));
            setImporting(false);
          }}
        />
      )}

      <div className="planner card">
        <div className="planner__summary">
          <div>
            <p className="planner__big">
              {totals.finished}
              <span className="muted">/{state.activities.length}</span>
            </p>
            <p className="muted small">done this week · {totals.done}/{totals.all} gates</p>
          </div>
          <div className="planner__actions">
            <button className="btn btn--ghost" onClick={() => setEditingChar(char.id)}>
              Rename
            </button>
            <button className="btn btn--ghost" onClick={() => setState((s) => clearCharacter(s, char.id))}>
              Clear
            </button>
            {state.characters.length > 1 && (
              <button
                className="btn btn--ghost btn--danger"
                onClick={() => {
                  if (window.confirm(`Remove ${char.name} and its progress?`)) setState((s) => removeCharacter(s, char.id));
                }}
              >
                Remove
              </button>
            )}
          </div>
        </div>
        <div className="bar" role="progressbar" aria-label="Gates completed" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(totals.pct * 100)}>
          <div className="bar__fill" style={{ width: `${totals.pct * 100}%` }} />
        </div>

        {state.activities.length === 0 && <p className="empty">No activities yet. Add one below.</p>}
        {weekly.length > 0 && (
          <>
            {daily.length > 0 && <h2 className="planner__group">Weekly</h2>}
            <ul className="activities">{weekly.map(row)}</ul>
          </>
        )}
        {daily.length > 0 && (
          <>
            <h2 className="planner__group">Daily</h2>
            <ul className="activities">{daily.map(row)}</ul>
          </>
        )}

        {adding ? (
          <form className="addform" onSubmit={submit}>
            <label className="field field--grow">
              <span className="small muted">Activity</span>
              <input
                autoFocus
                maxLength={40}
                placeholder="e.g. Kazeros, Chaos Dungeon"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </label>
            <label className="field">
              <span className="small muted">Gates</span>
              <select value={form.gates} onChange={(e) => setForm({ ...form, gates: Number(e.target.value) })}>
                {[1, 2, 3, 4].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span className="small muted">Resets</span>
              <select value={form.reset} onChange={(e) => setForm({ ...form, reset: e.target.value as ResetKind })}>
                <option value="weekly">Weekly</option>
                <option value="daily">Daily</option>
              </select>
            </label>
            <div className="addform__buttons">
              <button className="btn" type="submit" disabled={!form.name.trim()}>
                Add
              </button>
              <button className="btn btn--ghost" type="button" onClick={() => setAdding(false)}>
                Cancel
              </button>
            </div>
          </form>
        ) : (
          <button className="addbtn" onClick={() => setAdding(true)}>
            + Add activity
          </button>
        )}
      </div>
    </section>
  );
}
