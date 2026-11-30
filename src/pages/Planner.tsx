import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { PLANNER_RAIDS, raidById } from "../data/plannerRaids";
import { RESET_SCHEDULE } from "../data/resets";
import {
  activityGates,
  addActivity,
  addCharacter,
  addRaid,
  bestMode,
  defaultState,
  importCharacters,
  loadPlanner,
  newCharacter,
  progressKey,
  removeActivity,
  removeCharacter,
  removeRaid,
  renameCharacter,
  rollover,
  setRaid,
  toggleAll,
  toggleGate,
  type Character,
  type PlannerState,
  type ResetKind,
} from "../lib/planner";
import { formatDuration, lastDailyReset, lastWeeklyReset, nextWeeklyReset } from "../lib/resets";
import { ROSTER_REGIONS, type RosterMember, type RosterPayload, type RosterRegion } from "../lib/roster";
import { useStored } from "../lib/store";
import { useNow } from "../lib/useNow";

const uid = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Math.random()).slice(2));

type SetState = (fn: (s: PlannerState) => PlannerState) => void;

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

/** One checklist row: check button, a title (text or raid picker), gate pills and a remove button. */
function Row(props: {
  label: string;
  title: ReactNode;
  meta: string;
  gates: number;
  done: number[];
  onGate: (g: number) => void;
  onAll: () => void;
  onRemove: () => void;
}) {
  const complete = props.done.length >= props.gates;
  return (
    <li className={`activity ${complete ? "is-complete" : ""}`}>
      <div className="activity__top">
        <button
          className="activity__check"
          onClick={props.onAll}
          aria-pressed={complete}
          aria-label={complete ? `Mark ${props.label} not done` : `Mark all of ${props.label} done`}
        >
          <CheckIcon />
        </button>
        <div className="activity__main">
          {props.title}
          <span className="activity__meta">{props.meta}</span>
        </div>
        <button className="iconbtn activity__remove" onClick={props.onRemove} aria-label={`Remove ${props.label}`} title="Remove">
          ×
        </button>
      </div>
      {props.gates > 1 && (
        <div className="gatepills" role="group" aria-label={`${props.label} gates`}>
          {Array.from({ length: props.gates }, (_, i) => (
            <button key={i} className="gatepill" aria-pressed={props.done.includes(i)} onClick={() => props.onGate(i)}>
              G{i + 1}
            </button>
          ))}
        </div>
      )}
    </li>
  );
}

function raidOptions(char: Character, keep?: string) {
  const taken = new Set(char.raids.map((r) => r.raidId).filter((id) => id !== keep));
  return PLANNER_RAIDS.map((r) => (
    <optgroup key={r.id} label={r.name}>
      {r.modes.map((m, i) => (
        <option key={i} value={`${r.id}:${i}`} disabled={taken.has(r.id)}>
          {r.name} · {m.label} ({m.ilvl}){char.ilvl && m.ilvl > char.ilvl ? " ⚠" : ""}
        </option>
      ))}
    </optgroup>
  ));
}

const parseSlot = (v: string) => {
  const [raidId, mode] = v.split(":");
  return { raidId, mode: Number(mode) };
};

function AddActivity({ char, setState }: { char: Character; setState: SetState }) {
  const [open, setOpen] = useState(false);
  const firstFree = PLANNER_RAIDS.find((r) => !char.raids.some((s) => s.raidId === r.id));
  const blank = { kind: "custom", name: "", gates: 0, reset: "weekly" as ResetKind };
  const [form, setForm] = useState(blank);

  if (!open) {
    return (
      <button className="addsquare" onClick={() => setOpen(true)} aria-label={`Add activity to ${char.name}`}>
        <span aria-hidden="true">+</span>
        <span className="addsquare__label">Add activity</span>
      </button>
    );
  }

  const isRaid = form.kind !== "custom";
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (isRaid) setState((s) => addRaid(s, char.id, parseSlot(form.kind)));
    else if (form.name.trim()) setState((s) => addActivity(s, char.id, { name: form.name, gates: form.gates || undefined, reset: form.reset }, uid()));
    else return;
    setForm(blank);
    setOpen(false);
  };

  return (
    <form className="addform addform--card" onSubmit={submit}>
      <label className="field">
        <span className="small muted">Type</span>
        <select value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })} autoFocus>
          <option value="custom">Custom activity</option>
          {raidOptions(char)}
        </select>
      </label>
      {!isRaid && (
        <>
          <label className="field">
            <span className="small muted">Name</span>
            <input maxLength={40} placeholder="e.g. Chaos Dungeon" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </label>
          <div className="addform__row">
            <label className="field">
              <span className="small muted">Gates (optional)</span>
              <select value={form.gates} onChange={(e) => setForm({ ...form, gates: Number(e.target.value) })}>
                <option value={0}>None</option>
                {[2, 3, 4].map((n) => (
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
          </div>
        </>
      )}
      <div className="addform__buttons">
        <button className="btn" type="submit" disabled={!isRaid && !form.name.trim()}>
          Add
        </button>
        <button className="btn btn--ghost" type="button" onClick={() => setOpen(false)}>
          Cancel
        </button>
      </div>
      {firstFree === undefined && isRaid && <p className="muted small">Every raid is already on this character.</p>}
    </form>
  );
}

function CharacterCard({ char, state, setState }: { char: Character; state: PlannerState; setState: SetState }) {
  const [editing, setEditing] = useState(false);
  const gatesOf = (id: string) => state.done[progressKey(char.id, id)] ?? [];
  const items = [
    ...char.raids.map((r) => ({ id: r.raidId, gates: raidById(r.raidId)?.gates ?? 1 })),
    ...char.extras.map((a) => ({ id: a.id, gates: activityGates(a) })),
  ];
  const finished = items.filter((i) => gatesOf(i.id).length >= i.gates).length;

  return (
    <article className="charcard">
      <header className="charcard__head">
        <div className="charcard__title">
          {editing ? (
            <input
              className="charcard__rename"
              autoFocus
              defaultValue={char.name}
              maxLength={24}
              aria-label="Character name"
              onBlur={(e) => {
                if (e.target.value.trim()) setState((s) => renameCharacter(s, char.id, e.target.value));
                setEditing(false);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.currentTarget.blur();
                if (e.key === "Escape") setEditing(false);
              }}
            />
          ) : (
            <h2 onDoubleClick={() => setEditing(true)} title="Double-click to rename">
              {char.name}
            </h2>
          )}
          <p className="muted small">{[char.className, char.ilvl && `${char.ilvl} ilvl`].filter(Boolean).join(" · ") || "No item level set"}</p>
        </div>
        <span className={`charcard__count ${items.length && finished === items.length ? "is-done" : ""}`}>
          {finished}/{items.length}
        </span>
        <button
          className="iconbtn"
          aria-label={`Remove ${char.name}`}
          title="Remove character"
          onClick={() => {
            if (window.confirm(`Remove ${char.name} and its progress?`)) setState((s) => removeCharacter(s, char.id));
          }}
        >
          ×
        </button>
      </header>

      <ul className="activities">
        {char.raids.map((slot, index) => {
          const raid = raidById(slot.raidId);
          if (!raid) return null;
          const mode = raid.modes[slot.mode] ?? raid.modes[0];
          return (
            <Row
              key={slot.raidId}
              label={raid.name}
              title={
                <select
                  className="raidpick"
                  value={`${slot.raidId}:${slot.mode}`}
                  aria-label={`Change ${raid.name}`}
                  onChange={(e) => setState((s) => setRaid(s, char.id, index, parseSlot(e.target.value)))}
                >
                  {raidOptions(char, slot.raidId)}
                </select>
              }
              meta={`${mode.label} · ${gatesOf(raid.id).length}/${raid.gates} ${raid.gates === 1 ? "clear" : "gates"}`}
              gates={raid.gates}
              done={gatesOf(raid.id)}
              onGate={(g) => setState((s) => toggleGate(s, char.id, raid.id, g))}
              onAll={() => setState((s) => toggleAll(s, char.id, raid.id, raid.gates))}
              onRemove={() => setState((s) => removeRaid(s, char.id, raid.id))}
            />
          );
        })}
        {char.extras.map((a) => (
          <Row
            key={a.id}
            label={a.name}
            title={<span className="activity__name">{a.name}</span>}
            meta={`${a.reset === "daily" ? "Daily" : "Weekly"}${a.gates ? ` · ${gatesOf(a.id).length}/${a.gates} gates` : ""}`}
            gates={activityGates(a)}
            done={gatesOf(a.id)}
            onGate={(g) => setState((s) => toggleGate(s, char.id, a.id, g))}
            onAll={() => setState((s) => toggleAll(s, char.id, a.id, activityGates(a)))}
            onRemove={() => setState((s) => removeActivity(s, char.id, a.id))}
          />
        ))}
      </ul>
      {items.length === 0 && <p className="empty">No raids yet. Add one below.</p>}

      <AddActivity char={char} setState={setState} />
    </article>
  );
}

function NewCharacterForm({ onAdd, onClose }: { onAdd: (name: string, ilvl?: number) => void; onClose: () => void }) {
  const [name, setName] = useState("");
  const [ilvl, setIlvl] = useState("");
  const n = Number(ilvl);
  const preview = Number.isFinite(n) && n > 0 ? PLANNER_RAIDS.filter((r) => !r.extreme && bestMode(r.id, n) >= 0).length : 0;
  return (
    <form
      className="addform"
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim()) onAdd(name, n > 0 ? n : undefined);
      }}
    >
      <label className="field field--grow">
        <span className="small muted">Name</span>
        <input autoFocus maxLength={24} placeholder="Character name" value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <label className="field">
        <span className="small muted">Item level</span>
        <input inputMode="numeric" placeholder="e.g. 1730" value={ilvl} onChange={(e) => setIlvl(e.target.value.replace(/[^\d.]/g, ""))} />
      </label>
      <div className="addform__buttons">
        <button className="btn" type="submit" disabled={!name.trim()}>
          Add
        </button>
        <button className="btn btn--ghost" type="button" onClick={onClose}>
          Cancel
        </button>
      </div>
      <p className="muted small addform__hint">
        {preview ? "The top 3 raids for this item level are added automatically. You can change them later." : "Enter an item level to get raids picked automatically."}
      </p>
    </form>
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
        . The character must have been looked up there at least once. Raids are picked from each character's item level.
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
                    {have.has(m.name.toLowerCase()) && " · added"}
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
    (v) => {
      const s = loadPlanner(v);
      return s ? rollover(s, currentPeriods(new Date())) : null;
    },
  );
  const [panel, setPanel] = useState<"none" | "add" | "import">("none");

  // Persist the rollover (and any format upgrade) when a reset passes while the page is open.
  useEffect(() => {
    setState((s) => rollover(s, periods));
  }, [periods.daily, periods.weekly]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = (p: "add" | "import") => setPanel((cur) => (cur === p ? "none" : p));

  return (
    <section className="page">
      <header className="page__head">
        <h1>Planner</h1>
        <p className="muted">
          Weekly checklist for every character. Raids clear in {formatDuration(nextWeeklyReset(now, RESET_SCHEDULE).getTime() - now.getTime())}.
        </p>
      </header>

      <div className="planner__toolbar">
        <button className="btn" onClick={() => toggle("add")} aria-expanded={panel === "add"}>
          + Character
        </button>
        <button className="btn btn--ghost" onClick={() => toggle("import")} aria-expanded={panel === "import"}>
          Import roster
        </button>
      </div>

      {panel === "add" && (
        <NewCharacterForm
          onClose={() => setPanel("none")}
          onAdd={(name, ilvl) => {
            setState((s) => addCharacter(s, newCharacter(uid(), name, { ilvl })));
            setPanel("none");
          }}
        />
      )}
      {panel === "import" && (
        <RosterImport
          existing={state.characters.map((c) => c.name)}
          onClose={() => setPanel("none")}
          onImport={(members) => {
            setState((s) => importCharacters(s, members, uid));
            setPanel("none");
          }}
        />
      )}

      {state.characters.length === 0 ? (
        <div className="card planner__empty">
          <p>No characters yet.</p>
          <p className="muted small">Add a character with its item level, or import your whole roster from lostark.bible.</p>
        </div>
      ) : (
        <div className="charcards">
          {state.characters.map((c) => (
            <CharacterCard key={c.id} char={c} state={state} setState={setState} />
          ))}
        </div>
      )}
    </section>
  );
}
