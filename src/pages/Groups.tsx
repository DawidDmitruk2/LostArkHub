import { CloseIcon } from "../components/CloseIcon";
import { useEffect, useRef, useState, type SubmitEvent, type PointerEvent as ReactPointerEvent } from "react";
import { ClassIcon } from "../components/ClassIcon";
import { Modal } from "../components/Modal";
import { CLASSES } from "../data/classes";
import { PLANNER_RAIDS, modesInOrder, raidById } from "../data/plannerRaids";
import { useAuth } from "../lib/auth";
import { periodsNow, useFriends } from "../lib/friends";
import { blockReason, duplicateGroup, loadGroups, memberIsSupport, moveMember, newGroup, parties, requiredIlvl, setSlot, type GroupMember, type RaidGroup, type SlotRef } from "../lib/groups";
import { canSwitchRole, loadPlanner, raidsLeft, roleOf, rollover, type PlannerState } from "../lib/planner";
import { RoleToggle } from "../components/RoleToggle";
import { ShareDialog } from "../components/ShareDialog";
import type { ImageGroup } from "../lib/shareImage";
import { useStored } from "../lib/store";

const uid = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Math.random()).slice(2));

const MODE_SHORT: Record<string, string> = { Matching: "Match", Normal: "NM", Hard: "HM", Nightmare: "Night", "Level 1": "L1", "Level 2": "L2", "Level 3": "L3" };

function NewGroupDialog({ onCreate, onClose }: { onCreate: (raidId: string, mode: number) => void; onClose: () => void }) {
  return (
    <Modal label="New raid group" eyebrow="New raid group" title="Pick a raid and difficulty" onClose={onClose}>
      <ul className="raidlist">
        {PLANNER_RAIDS.map((r) => (
          <li key={r.id}>
            <span className="raidlist__name">
              {r.name} <small>· {r.players} players</small>
            </span>
            <span className="raidlist__modes">
              {modesInOrder(r).map(({ mode: m, index: i }) => (
                <button key={m.label} type="button" className="modechip" title={`${m.label} · item level ${m.ilvl}`} onClick={() => onCreate(r.id, i)}>
                  {MODE_SHORT[m.label] ?? m.label}
                  <small>{m.ilvl}</small>
                </button>
              ))}
            </span>
          </li>
        ))}
      </ul>
    </Modal>
  );
}

type Candidate = GroupMember & { key: string; note?: string; ready: boolean };

function candidatesFrom(planner: PlannerState | null, group: RaidGroup, source: "me" | "friend", owner?: string, roster = "me"): Candidate[] {
  if (!planner) return [];
  const need = requiredIlvl(group) ?? 0;
  return planner.characters
    .map((c) => {
      const left = raidsLeft(planner, c).some((r) => r.raidId === group.raidId);
      const planned = c.raids.some((r) => r.raidId === group.raidId);
      const ilvlOk = !c.ilvl || c.ilvl >= need;
      const note = !ilvlOk ? "item level too low" : planned && !left ? "already cleared this week" : undefined;
      const role = canSwitchRole(c.className) ? roleOf(c) : undefined;
      return { key: `${roster}:${c.id}`, name: c.name, className: c.className, ilvl: c.ilvl, source, owner, roster, role, note, ready: ilvlOk && (!planned || left) };
    })
    .sort((a, b) => Number(b.ready) - Number(a.ready) || (b.ilvl ?? 0) - (a.ilvl ?? 0));
}

function MemberPicker(props: { group: RaidGroup; index: number; onPick: (m: GroupMember) => void; onClose: () => void }) {
  const { group } = props;
  const [tab, setTab] = useState<"me" | "friends" | "typed">("me");
  const [planner] = useStored<PlannerState | null>("planner", () => null, (v) => {
    const p = loadPlanner(v);
    return p ? rollover(p, periodsNow()) : null;
  });
  const { signedIn, friends, loading } = useFriends();
  const { status } = useAuth();
  const [form, setForm] = useState({ name: "", className: "", ilvl: "" });
  const inGroup = new Set(group.slots.filter(Boolean).map((s) => s!.name.toLowerCase()));

  const list = (cands: Candidate[]) =>
    cands.length === 0 ? null : (
      <ul className="pickerlist">
        {cands.map((c) => {
          const member: GroupMember = {
            name: c.name,
            className: c.className,
            ilvl: c.ilvl,
            source: c.source,
            ...(c.owner ? { owner: c.owner } : {}),
            ...(c.roster ? { roster: c.roster } : {}),
            ...(c.role ? { role: c.role } : {}),
          };
          const here = inGroup.has(c.name.toLowerCase());
          // One character per roster: someone else from this roster is already in the group.
          const blocked = !here && !!blockReason(group, member, props.index);
          return (
            <li key={c.key}>
              <button className={`pickerlist__btn ${c.ready && !blocked ? "" : "is-dim"}`} disabled={here || blocked} onClick={() => props.onPick(member)}>
                <ClassIcon className={c.className} />
                <span className="pickerlist__name">{c.name}</span>
                <span className="muted small">
                  {[c.className, c.ilvl].filter(Boolean).join(" · ")}
                  {here ? " · in group" : blocked ? " · roster already in group" : c.note ? ` · ${c.note}` : ""}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    );

  const submit = (e: SubmitEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    const ilvl = Math.floor(Number(form.ilvl));
    props.onPick({ name: form.name.trim(), ...(form.className ? { className: form.className } : {}), ...(ilvl > 0 ? { ilvl } : {}), source: "typed" });
  };

  return (
    <Modal label="Add a player" eyebrow={raidById(group.raidId)?.name} title="Add a player" onClose={props.onClose}>
      <div className="minitabs" role="tablist">
        <button role="tab" aria-selected={tab === "me"} onClick={() => setTab("me")}>
          My roster
        </button>
        <button role="tab" aria-selected={tab === "friends"} onClick={() => setTab("friends")}>
          Friends
        </button>
        <button role="tab" aria-selected={tab === "typed"} onClick={() => setTab("typed")}>
          Type in
        </button>
      </div>

      {tab === "me" &&
        (list(candidatesFrom(planner, group, "me")) ?? <p className="empty">No characters in your planner yet. Add them on the Planner page, or type a name in.</p>)}

      {tab === "friends" &&
        (!signedIn ? (
          <p className="empty">{status === "loading" ? "Checking sign-in…" : "Sign in and add friends to pick from their rosters."}</p>
        ) : friends.length === 0 ? (
          <p className="empty">{loading ? "Loading friends…" : "No friends yet. Add some from the Friends page in your profile menu."}</p>
        ) : (
          <div className="pickerfriends">
            {friends.map((f) => (
              <section key={f.code}>
                <h4 className="classgroup__title">{f.displayName}</h4>
                {list(candidatesFrom(f.planner, group, "friend", f.displayName, `friend:${f.code}`)) ?? <p className="empty small">No characters.</p>}
              </section>
            ))}
          </div>
        ))}

      {tab === "typed" && (
        <form className="addform__custom" onSubmit={submit}>
          <label className="field">
            <span className="small muted">Name</span>
            <input autoFocus maxLength={24} placeholder="Character name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </label>
          <div className="addform__row">
            <label className="field">
              <span className="small muted">Class</span>
              <select value={form.className} onChange={(e) => setForm({ ...form, className: e.target.value })}>
                <option value="">Unknown</option>
                {[...CLASSES]
                  .sort((a, b) => a.name.localeCompare(b.name))
                  .map((c) => (
                    <option key={c.name} value={c.name}>
                      {c.name}
                    </option>
                  ))}
              </select>
            </label>
            <label className="field">
              <span className="small muted">Item level</span>
              <input inputMode="numeric" placeholder={String(requiredIlvl(group) ?? "")} value={form.ilvl} onChange={(e) => setForm({ ...form, ilvl: e.target.value.replace(/[^\d.]/g, "") })} />
            </label>
          </div>
          <button className="btn" type="submit" disabled={!form.name.trim()}>
            Add to group
          </button>
        </form>
      )}
    </Modal>
  );
}

type StartDrag = (e: ReactPointerEvent, from: SlotRef, member: GroupMember) => void;

function Slot(props: {
  member: GroupMember | null;
  at: SlotRef;
  need?: number;
  over: boolean;
  dragging: boolean;
  onAdd: () => void;
  onRemove: () => void;
  onRole: (role: "dps" | "support") => void;
  onDragStart: StartDrag;
}) {
  const m = props.member;
  const slotAttrs = { "data-slot": `${props.at.groupId}|${props.at.index}`, "data-over": props.over || undefined };
  if (!m) {
    return (
      <li {...slotAttrs}>
        <button className="slot slot--empty" onClick={props.onAdd}>
          <span aria-hidden="true">+</span> Add player
        </button>
      </li>
    );
  }
  const low = !!props.need && !!m.ilvl && m.ilvl < props.need;
  return (
    <li
      {...slotAttrs}
      className={`slot slot--member ${memberIsSupport(m) ? "slot--support" : ""} ${props.dragging ? "is-dragging" : ""}`}
      // With a mouse the whole row can be dragged; touch screens use the grip so the page still scrolls.
      onPointerDown={(e) => e.pointerType === "mouse" && props.onDragStart(e, props.at, m)}
    >
      <span
        className="slot__grip"
        aria-hidden="true"
        title="Drag to move"
        onPointerDown={(e) => e.pointerType !== "mouse" && props.onDragStart(e, props.at, m)}
      >
        ⋮⋮
      </span>
      <ClassIcon className={m.className} />
      <div className="slot__main">
        <span className="slot__name">{m.name}</span>
        <span className="muted small">
          {m.className || "Class unknown"}
          {m.ilvl ? <span className={low ? "slot__low" : ""}> · {m.ilvl}</span> : null}
          {m.source === "friend" && m.owner ? ` · ${m.owner}` : ""}
        </span>
      </div>
      {canSwitchRole(m.className) && <RoleToggle role={memberIsSupport(m) ? "support" : "dps"} name={m.name} onChange={props.onRole} />}
      <button className="iconbtn slot__remove" onClick={props.onRemove} aria-label={`Remove ${m.name}`} title="Remove from group">
        <CloseIcon />
      </button>
    </li>
  );
}

const ShareIcon = (
  <svg viewBox="0 0 20 20" width="15" height="15" aria-hidden="true">
    <circle cx="15" cy="4.5" r="2.3" fill="none" stroke="currentColor" strokeWidth="1.6" />
    <circle cx="5" cy="10" r="2.3" fill="none" stroke="currentColor" strokeWidth="1.6" />
    <circle cx="15" cy="15.5" r="2.3" fill="none" stroke="currentColor" strokeWidth="1.6" />
    <path d="M7 9 13 5.6M7 11l6 3.4" stroke="currentColor" strokeWidth="1.6" />
  </svg>
);

const CopyIcon = (
  <svg viewBox="0 0 20 20" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6">
    <rect x="7" y="7" width="10" height="10" rx="2" />
    <path d="M13 4.5V4.5A1.5 1.5 0 0 0 11.5 3H4.5A1.5 1.5 0 0 0 3 4.5v7A1.5 1.5 0 0 0 4.5 13" />
  </svg>
);

/** What the picture of a group shows. */
const forImage = (g: RaidGroup): ImageGroup => ({
  ...g,
  slots: g.slots.map((m) => (m ? { name: m.name, className: m.className, ilvl: m.ilvl, role: memberIsSupport(m) ? ("support" as const) : canSwitchRole(m.className) ? ("dps" as const) : undefined } : null)),
});

function GroupCard(props: {
  group: RaidGroup;
  onChange: (g: RaidGroup) => void;
  onDelete: () => void;
  onDuplicate: () => void;
  onShare: () => void;
  onDragStart: StartDrag;
  drag: { from: SlotRef; over: SlotRef | null } | null;
}) {
  const { group, onChange, onDelete } = props;
  const isAt = (r: SlotRef | null | undefined, index: number) => !!r && r.groupId === group.id && r.index === index;
  const [picking, setPicking] = useState<number | null>(null);
  const raid = raidById(group.raidId);
  const mode = raid?.modes[group.mode];
  const filled = group.slots.filter(Boolean).length;
  const need = requiredIlvl(group);

  return (
    <article className="charcard groupcard">
      <header className="charcard__head">
        <div className="charcard__title">
          <input
            className="groupcard__title"
            value={group.title}
            placeholder={raid?.name ?? "Raid group"}
            maxLength={40}
            aria-label="Group name"
            onChange={(e) => onChange({ ...group, title: e.target.value })}
          />
        </div>
        <span className={`charcard__count ${filled === group.size ? "is-done" : ""}`}>
          {filled}/{group.size}
        </span>
        <button className="iconbtn groupcard__share" onClick={props.onShare} aria-label="Share this group" title="Share this group">
          {ShareIcon}
        </button>
        <button className="iconbtn groupcard__share groupcard__copy" onClick={props.onDuplicate} aria-label="Duplicate group" title="Duplicate group">
          {CopyIcon}
        </button>
        <button className="iconbtn" onClick={onDelete} aria-label="Delete group" title="Delete group">
          <CloseIcon />
        </button>
        <p className="groupcard__raid muted small">
          {raid?.name} · {mode?.label} · {mode?.ilvl}
        </p>
      </header>
      <div className="groupcard__meta">
        <input className="groupcard__when" value={group.when} placeholder="When? e.g. Wed 20:00" maxLength={40} aria-label="When" onChange={(e) => onChange({ ...group, when: e.target.value })} />
        <span className="groupcard__size small muted">{group.size} players</span>
      </div>
      {parties(group).map((party, p) => {
        const supports = party.filter((m) => memberIsSupport(m)).length;
        return (
          <section key={p} className="party">
            <p className="party__head small muted">
              <span>Party {p + 1}</span>
              <span className={supports === 1 ? "party__ok" : ""}>{supports} support{supports === 1 ? "" : "s"}</span>
            </p>
            <ul className="slots">
              {party.map((m, i) => {
                const index = p * 4 + i;
                return (
                  <Slot
                    key={index}
                    member={m}
                    at={{ groupId: group.id, index }}
                    need={need}
                    over={isAt(props.drag?.over, index) && !isAt(props.drag?.from, index)}
                    dragging={isAt(props.drag?.from, index)}
                    onAdd={() => setPicking(index)}
                    onRemove={() => onChange(setSlot(group, index, null))}
                    onRole={(role) => m && onChange({ ...group, slots: group.slots.map((s, j) => (j === index && s ? { ...s, role } : s)) })}
                    onDragStart={props.onDragStart}
                  />
                );
              })}
            </ul>
          </section>
        );
      })}
      {picking !== null && (
        <MemberPicker
          group={group}
          index={picking}
          onClose={() => setPicking(null)}
          onPick={(m) => {
            onChange(setSlot(group, picking, m));
            setPicking(null);
          }}
        />
      )}
    </article>
  );
}

export function Groups() {
  const [groups, setGroups] = useStored<RaidGroup[]>("groups", () => [], loadGroups);
  const [creating, setCreating] = useState(false);

  const [drag, setDrag] = useState<{ from: SlotRef; member: GroupMember; over: SlotRef | null; x: number; y: number } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [sharing, setSharing] = useState<{ title: string; group: string; groups: ImageGroup[] } | null>(null);
  const groupsRef = useRef(groups);
  groupsRef.current = groups;

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 3500);
    return () => clearTimeout(t);
  }, [notice]);

  /** Pointer-based dragging (works with mouse and touch). Starts after a few pixels so clicks still work. */
  const startDrag: StartDrag = (e, from, member) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest("button")) return;
    const x0 = e.clientX;
    const y0 = e.clientY;
    let active = false;
    let over: SlotRef | null = null;
    const slotAt = (x: number, y: number): SlotRef | null => {
      const el = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-slot]");
      const [groupId, index] = (el?.dataset.slot ?? "").split("|");
      return groupId ? { groupId, index: Number(index) } : null;
    };
    const move = (ev: PointerEvent) => {
      if (!active && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 6) return;
      if (!active) document.body.classList.add("is-dragging");
      active = true;
      ev.preventDefault();
      over = slotAt(ev.clientX, ev.clientY);
      setDrag({ from, member, over, x: ev.clientX, y: ev.clientY });
    };
    const end = (ev: PointerEvent) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      document.body.classList.remove("is-dragging");
      setDrag(null);
      if (!active || ev.type === "pointercancel" || !over) return;
      const out = moveMember(groupsRef.current, from, over);
      if (out.error) setNotice(out.error);
      else if (out.groups !== groupsRef.current) setGroups(out.groups);
    };
    window.addEventListener("pointermove", move, { passive: false });
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  };

  const create = (raidId: string, mode: number) => {
    setGroups((gs) => [...gs, newGroup(uid(), raidId, mode)]);
    setCreating(false);
  };

  return (
    <section className="page">
      <header className="page__head groups__head">
        {groups.length > 0 && (
          <button className="btn btn--ghost groups__shareall" onClick={() => setSharing({ title: "Share all raid groups", group: "all", groups: groups.map(forImage) })}>
            {ShareIcon} Share all
          </button>
        )}
        <h1>Raid groups</h1>
        <p className="muted">
          Plan 4- or 8-player groups from your roster, your friends' rosters, or any name you type in. One character per roster in each
          group; drag players to move or swap them.
        </p>
      </header>

      <div className={groups.length ? "charcards" : "groups__start"}>
        {groups.map((g) => (
          <GroupCard
            key={g.id}
            group={g}
            onChange={(next) => setGroups((gs) => gs.map((x) => (x.id === g.id ? next : x)))}
            onDelete={() => setGroups((gs) => gs.filter((x) => x.id !== g.id))}
            onDuplicate={() => setGroups((gs) => duplicateGroup(gs, g.id, uid()))}
            onDragStart={startDrag}
            drag={drag}
            onShare={() => setSharing({ title: `Share ${g.title || raidById(g.raidId)?.name || "group"}`, group: g.id, groups: [forImage(g)] })}
          />
        ))}
        <button className="bigplus" onClick={() => setCreating(true)} aria-label="New raid group" title="New raid group">
          <span aria-hidden="true">+</span>
          {groups.length === 0 && <span className="bigplus__label">New raid group</span>}
        </button>
      </div>

      {creating && <NewGroupDialog onCreate={create} onClose={() => setCreating(false)} />}
      {sharing && <ShareDialog title={sharing.title} group={sharing.group} groups={sharing.groups} onClose={() => setSharing(null)} />}
      {drag && (
        <div className="dragghost" style={{ left: drag.x, top: drag.y }} aria-hidden="true">
          <ClassIcon className={drag.member.className} />
          {drag.member.name}
        </div>
      )}
      {notice && (
        <p className="groups__notice" role="status">
          {notice}
        </p>
      )}
    </section>
  );
}
