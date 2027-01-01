import { CloseIcon } from "../components/CloseIcon";
import { DiscordConnect } from "../components/DiscordConnect";
import { Modal } from "../components/Modal";
import { RosterShare } from "../components/RosterShare";
import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type SubmitEvent, type ReactNode, type RefObject } from "react";
import { CLASSES, classIcon } from "../data/classes";
import { goldRaidLimit, modesInOrder, part2Preview, plannerRaids, raidById } from "../data/plannerRaids";
import { RESET_SCHEDULE } from "../data/resets";
import {
  activityGates,
  addActivity,
  addCharacter,
  addRaid,
  applyClears,
  bestMode,
  combatPowerFor,
  defaultState,
  editRaids,
  goldRaidCount,
  importCharacters,
  regionOf,
  setDefaultRegion,
  loadPlanner,
  moveActivity,
  newCharacter,
  progressKey,
  removeActivity,
  removeCharacter,
  removeRaid,
  renameCharacter,
  rollover,
  rosterGold,
  setRaidGold,
  slotGold,
  toggleAll,
  toggleGate,
  type Character,
  type CharacterInfo,
  type PlannerState,
  type RaidEdits,
  type RaidSlot,
  type ResetKind,
} from "../lib/planner";
import { CoinIcon, CombatPowerValue, GoldBar, GoldRatio, goldTotal } from "../components/Gold";
import { LOG_SYNC_KEY, fetchCharacterLogs, rosterClears } from "../lib/logs";
import { lastDailyReset, lastWeeklyReset } from "../lib/resets";
import { ROSTER_REGIONS, characterPageUrl, parsePastedRoster, rosterPageUrl, type RosterMember, type RosterPayload, type RosterRegion } from "../lib/roster";
import { useRosterRefresh } from "../lib/rosterRefresh";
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
    <svg viewBox="0 0 20 20" width="17" height="17" aria-hidden="true">
      <path d="M4.5 9.75 8 13.25 15.5 5.75" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** What a row needs to be moved within its list: its handlers and how far it is shifted during a drag. */
interface RowMove {
  id: string;
  /** This row is the one being dragged. */
  dragging: boolean;
  /** Set during a drag: the dragged row follows the pointer, the others slide aside. */
  transform?: string;
  onPointerDown: (e: ReactPointerEvent<HTMLElement>) => void;
  onKeyDown: (e: ReactKeyboardEvent<HTMLElement>) => void;
}

/** How far (px) past the sides of its list the pointer can go before letting go puts the row back. */
const DRAG_OUT = 60;

/**
 * Reordering within one list, by dragging a row's grip or with the arrow keys on it.
 * `onMove` gets the moved id and the id whose place it takes. Rows can't be moved when there is nothing to reorder.
 */
function useReorder(ids: string[], onMove: (id: string, toId: string) => void): { list: RefObject<HTMLUListElement | null>; sorting: boolean; moveOf: (id: string) => RowMove | undefined } {
  const list = useRef<HTMLUListElement>(null);
  /** `room`: the height the dragged row takes up, gap included. */
  const [drag, setDrag] = useState<{ id: string; from: number; to: number; dx: number; dy: number; room: number } | null>(null);
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => () => stop.current?.(), []);

  const start = (e: ReactPointerEvent<HTMLElement>, id: string) => {
    if (e.button !== 0 || stop.current || !list.current) return;
    const { pointerId } = e;
    // Everything is measured once, in page coordinates, so scrolling during the drag is fine.
    const rows = [...list.current.children].map((el) => {
      const r = el.getBoundingClientRect();
      return { top: r.top + window.scrollY, height: r.height };
    });
    const box = list.current.getBoundingClientRect();
    const from = ids.indexOf(id);
    const me = rows[from];
    if (!me) return;
    const room = rows.length > from + 1 ? rows[from + 1].top - me.top : me.top + me.height - (rows[from - 1].top + rows[from - 1].height);
    const x0 = e.clientX;
    const y0 = e.clientY + window.scrollY;
    let last = { x: e.clientX, y: e.clientY };
    let active = false;
    let to = from;

    const update = () => {
      const dx = last.x - x0;
      const dy = last.y + window.scrollY - y0;
      if (!active && Math.hypot(dx, dy) < 6) return;
      if (!active) document.body.classList.add("is-dragging");
      active = true;
      // A row makes way once the dragged one covers half of it.
      const middle = (i: number) => rows[i].top + rows[i].height / 2;
      to = from;
      if (last.x >= box.left - DRAG_OUT && last.x <= box.right + DRAG_OUT) {
        while (to < rows.length - 1 && to >= from && me.top + me.height + dy > middle(to + 1)) to++;
        while (to > 0 && to <= from && me.top + dy < middle(to - 1)) to--;
      }
      setDrag({ id, from, to, dx, dy, room });
    };
    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      last = { x: ev.clientX, y: ev.clientY };
      update();
      if (active) ev.preventDefault();
    };
    const cleanup = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      window.removeEventListener("scroll", update);
      window.removeEventListener("keydown", cancel);
      document.body.classList.remove("is-dragging");
      stop.current = null;
    };
    const end = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      cleanup();
      setDrag(null);
      if (active && ev.type === "pointerup" && to !== from) onMove(id, ids[to]);
    };
    const cancel = (ev: KeyboardEvent) => {
      if (ev.key !== "Escape") return;
      cleanup();
      setDrag(null);
    };
    stop.current = cleanup;
    window.addEventListener("pointermove", move, { passive: false });
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("keydown", cancel);
  };

  const transformOf = (id: string, at: number): string | undefined => {
    if (!drag) return undefined;
    if (drag.id === id) return `translate(${drag.dx}px, ${drag.dy}px)`;
    if (at > drag.from && at <= drag.to) return `translateY(${-drag.room}px)`;
    if (at < drag.from && at >= drag.to) return `translateY(${drag.room}px)`;
    return undefined;
  };

  const moveOf = (id: string): RowMove | undefined => {
    if (ids.length < 2) return undefined;
    const at = ids.indexOf(id);
    return {
      id,
      dragging: drag?.id === id,
      transform: transformOf(id, at),
      onPointerDown: (e) => start(e, id),
      onKeyDown: (e) => {
        if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
        e.preventDefault();
        const to = ids[at + (e.key === "ArrowUp" ? -1 : 1)];
        if (!to) return;
        const grip = e.currentTarget;
        onMove(id, to);
        // Moving the row in the page can drop the focus.
        requestAnimationFrame(() => grip.focus());
      },
    };
  };
  return { list, sorting: !!drag, moveOf };
}

/** One checklist row: check button, a title (text or raid picker), gate pills and a remove button. */
function Row(props: {
  label: string;
  title: ReactNode;
  meta: string;
  /** Gold toggle and amount, across from the name. */
  gold?: ReactNode;
  gates: number;
  done: number[];
  onGate: (g: number) => void;
  onAll: () => void;
  onRemove: () => void;
  move?: RowMove;
}) {
  const { move } = props;
  const complete = props.done.length >= props.gates;
  const pct = props.gates > 0 ? Math.min(100, (props.done.length / props.gates) * 100) : 0;
  return (
    <li
      data-move={move?.id}
      className={`activity ${complete ? "is-complete" : ""} ${move?.dragging ? "is-moving" : ""}`}
      style={{ "--progress": `${pct}%`, transform: move?.transform } as CSSProperties}
    >
      {move && (
        <button
          type="button"
          className="activity__grip"
          title="Drag to rearrange"
          aria-label={`Move ${props.label}: drag, or use the up and down arrow keys`}
          onPointerDown={move.onPointerDown}
          onKeyDown={move.onKeyDown}
        >
          ⋮
        </button>
      )}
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
        {(props.gold || props.gates > 1) && (
          <div className="activity__side">
            {props.gold && <div className="activity__gold">{props.gold}</div>}
            {props.gates > 1 && (
              <div className="gatepills" role="group" aria-label={`${props.label} gates`}>
                {Array.from({ length: props.gates }, (_, i) => (
                  <button key={i} className="gatepill" aria-pressed={props.done.includes(i)} onClick={() => props.onGate(i)}>
                    G{i + 1}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        <button className="iconbtn activity__remove" onClick={props.onRemove} aria-label={`Remove ${props.label}`} title="Remove">
          <CloseIcon />
        </button>
      </div>
    </li>
  );
}

/** Every raid with a chip per difficulty. `picked` gives a raid's chosen difficulty; `locked` raids are greyed out. */
function RaidList(props: { char: Character; picked?: (raidId: string) => number | null; locked?: Set<string>; onPick: (slot: RaidSlot) => void }) {
  const { char } = props;
  return (
    <ul className="raidlist">
      {plannerRaids().map((r) => {
        const locked = !!props.locked?.has(r.id);
        return (
          <li key={r.id} className={locked ? "is-taken" : ""}>
            <span className="raidlist__name">
              {r.name}
              {locked && <small> · added</small>}
            </span>
            <span className="raidlist__modes">
              {modesInOrder(r).map(({ mode: m, index: i }) => {
                const tooHigh = !!char.ilvl && m.ilvl > char.ilvl;
                return (
                  <button
                    key={m.label}
                    type="button"
                    className={`modechip ${tooHigh ? "is-high" : ""}`}
                    aria-pressed={props.picked?.(r.id) === i}
                    disabled={locked}
                    title={`${m.label} · item level ${m.ilvl}${tooHigh ? " (above this character)" : ""}`}
                    onClick={() => props.onPick({ raidId: r.id, mode: i })}
                  >
                    {MODE_SHORT[m.label] ?? m.label}
                    <small>{m.ilvl}</small>
                  </button>
                );
              })}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

const MODE_SHORT: Record<string, string> = {
  Solo: "Solo",
  Matching: "Match",
  Normal: "NM",
  Hard: "HM",
  Master: "Master",
  Nightmare: "Night",
  "Level 1": "L1",
  "Level 2": "L2",
  "Level 3": "L3",
};

/** Dialog to change all of a character's raids at once. Nothing changes until Save. */
function RaidEditor({ char, setState, onClose }: { char: Character; setState: SetState; onClose: () => void }) {
  // Only what was changed here, so raids a log sync adds meanwhile are left alone.
  const [edits, setEdits] = useState<RaidEdits>({});
  const saved = (raidId: string) => char.raids.find((r) => r.raidId === raidId)?.mode ?? null;
  const picked = (raidId: string) => (raidId in edits ? edits[raidId] : saved(raidId));
  const count = plannerRaids().filter((r) => picked(r.id) !== null).length;
  const changed = Object.keys(edits).some((id) => edits[id] !== saved(id));

  return (
    <Modal label={`Edit raids for ${char.name}`} eyebrow={char.name} title="Edit raids" onClose={onClose}>
      <p className="muted small raidedit__hint">Pick a difficulty for each raid. Click a picked one again to remove that raid.</p>
      <RaidList
        char={char}
        picked={picked}
        onPick={({ raidId, mode }) => setEdits((e) => ({ ...e, [raidId]: picked(raidId) === mode ? null : mode }))}
      />
      <footer className="raidedit__foot">
        <span className="muted small">
          {count} {count === 1 ? "raid" : "raids"}
        </span>
        <button type="button" className="btn btn--ghost" onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          className="btn"
          disabled={!changed}
          onClick={() => {
            setState((s) => editRaids(s, char.id, edits));
            onClose();
          }}
        >
          Save
        </button>
      </footer>
    </Modal>
  );
}

/** One-click weekly activities, each once per character. Saved as custom activities. */
const WEEKLY_ACTIVITIES = ["Guardian Frontier", "Paradise", "Golden Compass"];

const BLANK_ACTIVITY = { name: "", gates: 0, reset: "weekly" as ResetKind };

/** The "+" button on a character card and its dialog: pick a raid or a common weekly activity, or type in a custom one. */
function AddActivity({ char, setState }: { char: Character; setState: SetState }) {
  const [open, setOpen] = useState<"raid" | "weekly" | "custom" | null>(null);
  const [form, setForm] = useState(BLANK_ACTIVITY);
  /** The other tabs are shorter than the raid list: they keep its top edge, so only the bottom moves. */
  const [top, setTop] = useState<number>();

  const close = useCallback(() => {
    setForm(BLANK_ACTIVITY);
    setOpen(null);
    setTop(undefined);
  }, []);
  const submit = (e: SubmitEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    setState((s) => addActivity(s, char.id, { name: form.name, gates: form.gates || undefined, reset: form.reset }, uid()));
    close();
  };

  return (
    <>
      <button className="addsquare" onClick={() => setOpen("raid")} aria-haspopup="dialog" aria-label={`Add activity to ${char.name}`}>
        <span aria-hidden="true">+</span>
        <span className="addsquare__label">Add activity</span>
      </button>
      {open && (
        <Modal label={`Add activity to ${char.name}`} eyebrow={char.name} title="Add activity" onClose={close} top={top}>
          <div className="minitabs" role="tablist">
            <button
              role="tab"
              aria-selected={open === "raid"}
              onClick={() => {
                setTop(undefined);
                setOpen("raid");
              }}
            >
              Raid
            </button>
            {([["weekly", "Weekly"], ["custom", "Custom"]] as const).map(([tab, label]) => (
              <button
                key={tab}
                role="tab"
                aria-selected={open === tab}
                onClick={(e) => {
                  setTop(e.currentTarget.closest("[role=dialog]")?.getBoundingClientRect().top);
                  setOpen(tab);
                }}
              >
                {label}
              </button>
            ))}
          </div>
          {open === "raid" ? (
            <RaidList
              char={char}
              locked={new Set(char.raids.map((r) => r.raidId))}
              onPick={(slot) => {
                setState((s) => addRaid(s, char.id, slot));
                close();
              }}
            />
          ) : open === "weekly" ? (
            <ul className="raidlist raidlist--weekly">
              {WEEKLY_ACTIVITIES.map((name) => {
                const added = char.extras.some((a) => a.name.toLowerCase() === name.toLowerCase());
                return (
                  <li key={name} className={added ? "is-taken" : ""}>
                    <span className="raidlist__name">{name}</span>
                    <button
                      type="button"
                      className="modechip"
                      disabled={added}
                      aria-label={added ? `${name} is added` : `Add ${name}`}
                      onClick={() => setState((s) => addActivity(s, char.id, { name, reset: "weekly" }, uid()))}
                    >
                      {added ? "Added" : "Add"}
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <form className="addform__custom" onSubmit={submit}>
              <label className="field">
                <span className="small muted">Name</span>
                <input autoFocus maxLength={40} placeholder="e.g. Chaos Dungeon" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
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
              <button className="btn" type="submit" disabled={!form.name.trim()}>
                Add
              </button>
            </form>
          )}
        </Modal>
      )}
    </>
  );
}

function CharacterCard({ char, state, setState }: { char: Character; state: PlannerState; setState: SetState }) {
  const [editing, setEditing] = useState(false);
  const [editingRaids, setEditingRaids] = useState(false);
  const closeRaids = useCallback(() => setEditingRaids(false), []);
  const [removing, setRemoving] = useState(false);
  const keep = useCallback(() => setRemoving(false), []);
  const gatesOf = (id: string) => state.done[progressKey(char.id, id)] ?? [];
  const items = [
    ...char.raids.map((r) => ({ id: r.raidId, gates: raidById(r.raidId)?.gates ?? 1 })),
    ...char.extras.map((a) => ({ id: a.id, gates: activityGates(a) })),
  ];
  const finished = items.filter((i) => gatesOf(i.id).length >= i.gates).length;
  const cleared = items.length > 0 && finished === items.length;
  const cp = combatPowerFor(char);
  const goldFull = goldRaidCount(char) >= goldRaidLimit();
  const raids = char.raids.filter((r) => raidById(r.raidId));
  const extraOrder = useReorder(
    char.extras.map((a) => a.id),
    (id, to) => setState((s) => moveActivity(s, char.id, id, to)),
  );

  return (
    <article className={`charcard ${cleared ? "is-cleared" : ""}`}>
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
            <h2 className="charcard__name">
              {classIcon(char.className) && (
                <img className="charcard__class" src={classIcon(char.className)!} alt={char.className} title={char.className} width={20} height={20} />
              )}
              <span className="charcard__who">
                <a
                  className="charname"
                  href={characterPageUrl(regionOf(state, char), char.name)}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={`Open ${char.name} on lostark.bible`}
                >
                  {char.name}
                </a>
                {!!char.ilvl && <span className="charcard__ilvl muted small" title="Item level">{char.ilvl}</span>}
                {cp && <CombatPowerValue cp={cp} />}
              </span>
              <button className="friendcard__edit" onClick={() => setEditing(true)} aria-label={`Rename ${char.name}`} title="Rename">
                <svg viewBox="0 0 20 20" width="13" height="13" aria-hidden="true">
                  <path d="M13.5 3.5l3 3L7 16H4v-3z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
                </svg>
              </button>
            </h2>
          )}
        </div>
        <button
          className="iconbtn"
          aria-label={`Remove ${char.name}`}
          title="Remove character"
          aria-haspopup="dialog"
          onClick={() => setRemoving(true)}
        >
          <CloseIcon />
        </button>
      </header>

      <ul className="activities">
        {raids.map((slot) => {
          const raid = raidById(slot.raidId);
          if (!raid) return null;
          const mode = raid.modes[slot.mode] ?? raid.modes[0];
          const earns = slot.gold !== false;
          const g = slotGold(state, char.id, slot);
          const blocked = !earns && goldFull && !raid.extreme;
          return (
            <Row
              key={slot.raidId}
              label={raid.name}
              title={
                <div className="raidpick">
                  <button className="raidpick__btn" aria-haspopup="dialog" onClick={() => setEditingRaids(true)} title="Edit raids">
                    {raid.name}
                    <svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true">
                      <path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </button>
                </div>
              }
              meta={mode.label}
              gold={
                <>
                  <button
                    className={`goldbtn ${earns ? "is-on" : ""}`}
                    aria-pressed={earns}
                    disabled={blocked}
                    onClick={() => setState((s) => setRaidGold(s, char.id, raid.id, !earns))}
                    aria-label={earns ? `Stop taking gold from ${raid.name}` : `Take gold from ${raid.name}`}
                    data-tip="Switch gold"
                  >
                    <CoinIcon size={15} />
                  </button>
                  {earns ? (
                    <GoldRatio gained={goldTotal(g.gained)} available={goldTotal(g.available)} className="goldval--sm" />
                  ) : (
                    <span className="goldval goldval--off">no gold</span>
                  )}
                </>
              }
              gates={raid.gates}
              done={gatesOf(raid.id)}
              onGate={(g) => setState((s) => toggleGate(s, char.id, raid.id, g))}
              onAll={() => setState((s) => toggleAll(s, char.id, raid.id, raid.gates))}
              onRemove={() => setState((s) => removeRaid(s, char.id, raid.id))}
            />
          );
        })}
      </ul>
      {raids.length > 0 && char.extras.length > 0 && <p className="activities__divider">Custom</p>}
      <ul className={`activities ${extraOrder.sorting ? "is-sorting" : ""}`} ref={extraOrder.list}>
        {char.extras.map((a) => (
          <Row
            key={a.id}
            move={extraOrder.moveOf(a.id)}
            label={a.name}
            title={<span className="activity__name">{a.name}</span>}
            meta={a.reset === "daily" ? "Daily" : "Weekly"}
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

      {removing && (
        <Modal label={`Remove ${char.name}`} eyebrow="Planner" title={`Remove ${char.name}?`} onClose={keep} danger>
          <div className="delacct">
            <p>This removes the character from your planner, with its raids, custom activities and this week's progress.</p>
            <div className="delacct__actions">
              <button className="btn btn--ghost" onClick={keep}>
                Cancel
              </button>
              <button className="btn btn--delete" onClick={() => setState((s) => removeCharacter(s, char.id))}>
                Remove
              </button>
            </div>
          </div>
        </Modal>
      )}
      {editingRaids && <RaidEditor char={char} setState={setState} onClose={closeRaids} />}
    </article>
  );
}

type NewCharacterInfo = { name: string } & CharacterInfo;

/**
 * Add one character by hand. Once a name is typed, it offers to pull the class, item level and combat power from
 * lostark.bible; otherwise pick the class and type the item level yourself.
 */
function NewCharacterForm(props: { region?: RosterRegion; onAdd: (info: NewCharacterInfo) => void; onClose: () => void }) {
  const [region, setRegion] = useState<RosterRegion>(props.region ?? "NA");
  const [name, setName] = useState("");
  const [cls, setCls] = useState("");
  const [ilvl, setIlvl] = useState("");
  const [lookup, setLookup] = useState<{ state: "idle" | "loading" | "found" | "missing" | "error"; for?: string; message?: string; member?: RosterMember }>({ state: "idle" });
  const n = Number(ilvl);
  const preview = Number.isFinite(n) && n > 0 ? plannerRaids().filter((r) => !r.extreme && bestMode(r.id, n) >= 0).length : 0;
  const typed = name.trim();
  // The lookup result only applies to the name it was made for.
  const found = lookup.state === "found" && lookup.for === `${region}:${typed.toLowerCase()}` ? lookup.member : undefined;

  const pull = async () => {
    if (!typed) return;
    const key = `${region}:${typed.toLowerCase()}`;
    setLookup({ state: "loading", for: key });
    try {
      const res = await fetch(`/api/character?region=${region}&name=${encodeURIComponent(typed)}`);
      const body = (await res.json().catch(() => ({}))) as { character?: RosterMember; error?: string };
      if (res.status === 404) return setLookup({ state: "missing", for: key, message: body.error });
      if (!res.ok || !body.character) throw new Error(body.error ?? `Lookup failed (${res.status})`);
      const c = body.character;
      setName(c.name);
      if (c.className) setCls(c.className);
      if (c.ilvl) setIlvl(String(Math.floor(c.ilvl)));
      setLookup({ state: "found", for: `${region}:${c.name.toLowerCase()}`, member: c });
    } catch (e) {
      setLookup({ state: "error", for: key, message: e instanceof Error ? e.message : "Lookup failed" });
    }
  };

  const asked = lookup.for === `${region}:${typed.toLowerCase()}`;
  const cp = found ? combatPowerFor(found) : null;

  return (
    <form
      className="addform addform--newchar"
      onSubmit={(e) => {
        e.preventDefault();
        if (!typed) return;
        props.onAdd({
          name: typed,
          region,
          ...(cls ? { className: cls } : {}),
          ...(n > 0 ? { ilvl: n } : {}),
          ...(found?.combatPower && found.className === cls ? { combatPower: found.combatPower } : {}),
          ...(found?.cpByRole && found.className === cls ? { cpByRole: found.cpByRole } : {}),
          ...(found?.role && found.className === cls ? { role: found.role } : {}),
        });
      }}
    >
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
        <span className="small muted">Name</span>
        <input autoFocus maxLength={24} placeholder="Character name" value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <label className="field field--class">
        <span className="small muted">Class</span>
        <select value={cls} onChange={(e) => setCls(e.target.value)}>
          <option value="">Pick a class</option>
          {[...CLASSES]
            .sort((a, b) => a.name.localeCompare(b.name))
            .map((c) => (
              <option key={c.name} value={c.name}>
                {c.name}
              </option>
            ))}
        </select>
      </label>
      <label className="field field--ilvl">
        <span className="small muted">Item level</span>
        <input inputMode="numeric" placeholder="e.g. 1730" value={ilvl} onChange={(e) => setIlvl(e.target.value.replace(/[^\d.]/g, ""))} />
      </label>
      <div className="addform__buttons">
        <button className="btn" type="submit" disabled={!typed}>
          Add
        </button>
        <button className="btn btn--ghost" type="button" onClick={props.onClose}>
          Cancel
        </button>
      </div>

      {typed.length >= 2 && (
        <div className={`bibleprompt ${found ? "is-found" : ""}`} role="status">
          {found ? (
            <>
              <span>
                ✓ Filled from lostark.bible: <strong>{found.name}</strong> · {found.className} · {Math.floor(found.ilvl)}
              </span>
              {cp && <CombatPowerValue cp={cp} />}
            </>
          ) : asked && lookup.state === "loading" ? (
            <span>Looking up {typed} on lostark.bible…</span>
          ) : asked && lookup.state === "missing" ? (
            <span>{lookup.message ?? `${typed} isn't on lostark.bible yet`}. Pick the class and item level above instead.</span>
          ) : asked && lookup.state === "error" ? (
            <span>
              Couldn't reach lostark.bible right now. Pick the class and item level above instead.{" "}
              <button type="button" className="linkbtn" onClick={() => void pull()}>
                Try again
              </button>
            </span>
          ) : (
            <>
              <span>
                Pull <strong>{typed}</strong>'s class, item level and combat power from lostark.bible?
              </span>
              <button type="button" className="btn btn--ghost bibleprompt__btn" onClick={() => void pull()}>
                Look up
              </button>
            </>
          )}
        </div>
      )}

      <p className="muted small addform__hint">
        {preview ? `The top ${goldRaidLimit()} raids for this item level are added automatically. You can change them later.` : "Enter an item level to get raids picked automatically."}
      </p>
    </form>
  );
}

function RosterImport(props: {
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

const TOOL_ICONS = {
  import: <path d="M8 2v7.5M4.8 6.5 8 9.7l3.2-3.2M2.5 10.5v3h11v-3" />,
  share: <path d="M8 10V2.3M4.8 5.3 8 2.1l3.2 3.2M5 7.5H3v6h10v-6h-2" />,
  sync: <path d="M13.5 8a5.5 5.5 0 0 1-9.6 3.7M2.5 8a5.5 5.5 0 0 1 9.6-3.7M12.3 1.6v2.9H9.4M3.7 14.4v-2.9h2.9" />,
};

const ToolIcon = ({ icon }: { icon: keyof typeof TOOL_ICONS }) => (
  <svg viewBox="0 0 16 16" width={16} height={16} fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {TOOL_ICONS[icon]}
  </svg>
);

const AUTO_SYNC_KEY = LOG_SYNC_KEY;
const AUTO_SYNC_EVERY = 10 * 60_000;
/** Whether this page load has checked the logs yet: a refresh (a new page load) always checks. */
let syncedThisLoad = false;

type SyncStatus = { loading?: boolean; message?: string; error?: string; misses?: string[]; hidden?: string[]; noLogs?: boolean };

/** Full explanation, shown on hover next to the short private / no-logs notes. */
const LOGS_HELP =
  "Syncing needs public logs: upload clears with LOA Logs, link your roster on lostark.bible and set each character's logs to Public in lostark.bible's log settings.";

/** Reads every character's public lostark.bible logs and ticks off gates cleared since the weekly reset. */
function LogSync({ state, setState }: { state: PlannerState; setState: SetState }) {
  const [status, setStatus] = useState<SyncStatus>({});
  const chars = state.characters.map((c) => ({ name: c.name, region: regionOf(state, c) }));
  // Region and name of every character: syncing again when either changes.
  const namesKey = chars.map((c) => `${c.region}:${c.name}`).join(",");
  const regionByName = new Map(chars.map((c) => [c.name, c.region]));
  const busy = useRef(false);

  const run = useCallback(
    async (quiet = false, fresh = false) => {
      if (busy.current || !namesKey) return;
      busy.current = true;
      setStatus({ loading: true });
      try {
        sessionStorage.setItem(AUTO_SYNC_KEY, String(Date.now()));
        const results = await fetchCharacterLogs(chars, fresh || !quiet);
        const since = currentPeriods(new Date()).weekly;
        let misses: string[] = [];
        let hidden: string[] = [];
        let withLogs = 0;
        let added = 0;
        let raidsAdded = 0;
        let modesFixed = 0;
        setState((s) => {
          const found = rosterClears(s, results, since);
          ({ misses, hidden, withLogs } = found);
          const { clears, modes } = found;
          const out = applyClears(s, clears, modes);
          added = out.added;
          raidsAdded = out.raidsAdded;
          modesFixed = out.modesFixed;
          return out.state;
        });
        setStatus({
          message:
            added || raidsAdded || modesFixed
              ? [
                  added && `Marked ${added} gate${added === 1 ? "" : "s"} done from lostark.bible logs.`,
                  raidsAdded && `Added ${raidsAdded} cleared raid${raidsAdded === 1 ? "" : "s"} that ${raidsAdded === 1 ? "wasn't" : "weren't"} on the list.`,
                  modesFixed && `Set ${modesFixed} raid${modesFixed === 1 ? "" : "s"} to the difficulty you cleared.`,
                ]
                  .filter(Boolean)
                  .join(" ")
              : quiet
                ? undefined
                : "Up to date. No new clears in the logs since reset.",
          // Only explain missing logs after a sync you started, not the quiet one when the page opens.
          ...(quiet
            ? {}
            : {
                misses: misses.length ? misses : undefined,
                hidden: hidden.length ? hidden : undefined,
                noLogs: !added && !raidsAdded && !withLogs && !hidden.length,
              }),
        });
      } catch (err) {
        // Let the next visit try again rather than waiting out the 10 minutes.
        sessionStorage.removeItem(AUTO_SYNC_KEY);
        setStatus(quiet ? {} : { error: err instanceof Error ? err.message : "Sync failed" });
      } finally {
        busy.current = false;
      }
    },
    [namesKey, setState],
  );

  // Check the logs quietly when the planner opens: always on a page load or refresh,
  // and at most every 10 minutes when coming back to the planner from another page of the site.
  useEffect(() => {
    if (!namesKey) return;
    if (!syncedThisLoad) {
      syncedThisLoad = true;
      void run(true, true);
      return;
    }
    const last = Number(sessionStorage.getItem(AUTO_SYNC_KEY) ?? 0);
    if (Date.now() - last > AUTO_SYNC_EVERY) void run(true);
  }, [namesKey]); // eslint-disable-line react-hooks/exhaustive-deps

  if (chars.length === 0) return null;
  return (
    <div className="logsync">
      <div className="logsync__controls">
        <button className="btn btn--ghost" onClick={() => void run()} disabled={status.loading} title="Tick off gates found in public lostark.bible logs">
          <ToolIcon icon="sync" />
          {status.loading ? "Reading logs…" : "Sync from logs"}
        </button>
      </div>
      {(status.message || status.error || status.misses || status.hidden || status.noLogs) && (
        <div className={`logsync__status small ${status.error ? "is-error" : ""}`} role="status">
          {(status.error ?? status.message) && <p>{status.error ?? status.message}</p>}
          {status.hidden && (
            <p className="logsync__warn" title={LOGS_HELP}>
              Private logs: {status.hidden.join(", ")} ·{" "}
              <a href="https://lostark.bible/me/logs" target="_blank" rel="noopener noreferrer">
                make public
              </a>
            </p>
          )}
          {status.misses && (
            <p className="muted">
              Not found on lostark.bible: {status.misses.map((n) => `${n} (${regionByName.get(n) ?? "?"})`).join(", ")}
            </p>
          )}
          {status.noLogs && !status.hidden && (
            <p className="muted" title={LOGS_HELP}>
              No logs on lostark.bible yet ·{" "}
              <a href="https://lostark.bible/me/rosters/add" target="_blank" rel="noopener noreferrer">
                link your roster
              </a>
            </p>
          )}
        </div>
      )}
    </div>
  );
}

/** Smallest height of 2 raids, the divider and a custom activity. */
const PART2_WEEK_PX = 3 * 56 + 27;

/**
 * Sizes for `.charcards`, which lets its rows grow to fill a tall window: how many lines of tiles there are (3 per
 * line), and how many activities the tallest tile of each line has, with the height those take at their smallest.
 * Counts at least a Part 2 week, 2 raids and a custom activity, so rows don't get huge on short lists.
 */
function gridSize(characters: Character[]): CSSProperties {
  let lines = 0;
  let rows = 0;
  let px = 0;
  for (let i = 0; i < characters.length; i += 3) {
    const tiles = characters.slice(i, i + 3).map(({ raids, extras }) => ({
      rows: raids.length + extras.length,
      px: (raids.length + extras.length) * 56 + (raids.length && extras.length ? 27 : 0),
    }));
    const tallest = tiles.reduce((a, b) => (b.px > a.px ? b : a), { rows: 3, px: PART2_WEEK_PX });
    lines += 1;
    rows += tallest.rows;
    px += tallest.px;
  }
  return { "--lines": lines, "--rows": Math.max(1, rows), "--rows-px": `${px}px` } as CSSProperties;
}

/** Roster-wide gold this week as one big bar. */
function GoldSummary({ state }: { state: PlannerState }) {
  const { gained, available } = rosterGold(state);
  return <GoldBar gained={gained} available={available} />;
}

export function Planner() {
  const now = useNow();
  const periods = currentPeriods(now);

  const [stored, setStored] = useStored<PlannerState>(
    "planner",
    () => defaultState(currentPeriods(new Date())),
    (v) => {
      const s = loadPlanner(v);
      return s ? rollover(s, currentPeriods(new Date())) : null;
    },
  );
  // The dev server's Part 2 preview works on a copy, so trying it never changes the saved planner.
  const preview = part2Preview();
  const [copy, setCopy] = useState<PlannerState | null>(null);
  const latest = useRef(stored);
  latest.current = stored;
  const state = (preview && copy) || stored;
  const setState = useCallback<SetState>((fn) => (preview ? setCopy((c) => fn(c ?? latest.current)) : setStored(fn)), [preview, setStored]);
  const [panel, setPanel] = useState<"none" | "add" | "import">("none");
  const [sharing, setSharing] = useState(false);
  useRosterRefresh(state, setState);

  // Persist the rollover (and any format upgrade) when a reset passes while the page is open.
  useEffect(() => {
    setState((s) => rollover(s, periods));
  }, [periods.daily, periods.weekly]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = (p: "add" | "import") => setPanel((cur) => (cur === p ? "none" : p));

  return (
    <section className="page page--planner" aria-label="Planner">
      <div className="planner__toolbar">
        <button className="btn" onClick={() => toggle("add")} aria-expanded={panel === "add"}>
          + Character
        </button>
        <button className="btn btn--ghost" onClick={() => toggle("import")} aria-expanded={panel === "import"}>
          <ToolIcon icon="import" />
          Import roster
        </button>
        {state.characters.length > 0 && (
          <button className="btn btn--ghost" onClick={() => setSharing(true)} aria-haspopup="dialog">
            <ToolIcon icon="share" />
            Share roster
          </button>
        )}
        {preview ? <p className="muted small">Part 2 preview: nothing here is saved.</p> : <LogSync state={state} setState={setState} />}
      </div>

      {panel === "add" && (
        <NewCharacterForm
          region={state.region}
          onClose={() => setPanel("none")}
          onAdd={({ name, ...info }) => {
            setState((s) => addCharacter(info.region ? setDefaultRegion(s, info.region) : s, newCharacter(uid(), name, info)));
            setPanel("none");
          }}
        />
      )}
      {panel === "import" && (
        <RosterImport
          existing={state.characters.map((c) => c.name)}
          region={state.region}
          onClose={() => setPanel("none")}
          onImport={(members, region) => {
            setState((s) => importCharacters(setDefaultRegion(s, region), members, uid, region));
            setPanel("none");
          }}
        />
      )}

      <DiscordConnect />
      {sharing && <RosterShare state={state} onClose={() => setSharing(false)} />}

      {state.characters.length > 0 && <GoldSummary state={state} />}

      {state.characters.length === 0 ? (
        <div className="card planner__empty">
          <p>No characters yet.</p>
          <p className="muted small">Add a character with its item level, or import your whole roster from lostark.bible.</p>
        </div>
      ) : (
        <div className="charcards" style={gridSize(state.characters)}>
          {state.characters.map((c) => (
            <CharacterCard key={c.id} char={c} state={state} setState={setState} />
          ))}
        </div>
      )}
    </section>
  );
}
