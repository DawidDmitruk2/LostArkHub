import { useEffect, useMemo, useState, type FormEvent } from "react";
import { RESET_SCHEDULE } from "../data/resets";
import {
  addActivity,
  addCharacter,
  clearCharacter,
  defaultState,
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
import { formatDuration, lastDailyReset, lastWeeklyReset, nextWeeklyReset } from "../lib/resets";
import { load, save } from "../lib/storage";
import { useNow } from "../lib/useNow";

const KEY = "lah.planner";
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

export function Planner() {
  const now = useNow();
  const periods = currentPeriods(now);

  const [state, setState] = useState<PlannerState>(() => {
    const stored = load<unknown>(KEY, null);
    const p = currentPeriods(new Date());
    return isPlannerState(stored) ? rollover(stored, p) : defaultState(p);
  });
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ name: "", gates: 2, reset: "weekly" as ResetKind });
  const [editingChar, setEditingChar] = useState<string | null>(null);

  // Roll progress over when a reset passes while the page is open.
  useEffect(() => {
    setState((s) => rollover(s, periods));
  }, [periods.daily, periods.weekly]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => save(KEY, state), [state]);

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
              title="Double-click to rename"
            >
              {c.name}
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
      </div>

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
