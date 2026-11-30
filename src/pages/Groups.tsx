import { useState, type FormEvent } from "react";
import { Modal } from "../components/Modal";
import { CLASSES } from "../data/classes";
import { PLANNER_RAIDS, raidById } from "../data/plannerRaids";
import { useAuth } from "../lib/auth";
import { periodsNow, useFriends } from "../lib/friends";
import { isSupport, loadGroups, newGroup, parties, requiredIlvl, resize, setSlot, type GroupMember, type GroupSize, type RaidGroup } from "../lib/groups";
import { loadPlanner, raidsLeft, rollover, type PlannerState } from "../lib/planner";
import { useStored } from "../lib/store";

const uid = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Math.random()).slice(2));

const MODE_SHORT: Record<string, string> = { Normal: "NM", Hard: "HM", Nightmare: "Night", "Level 1": "L1", "Level 2": "L2", "Level 3": "L3" };

function NewGroupDialog({ onCreate, onClose }: { onCreate: (raidId: string, mode: number, size: GroupSize) => void; onClose: () => void }) {
  const [size, setSize] = useState<GroupSize>(8);
  return (
    <Modal label="New raid group" eyebrow="New raid group" title="Pick a raid and difficulty" onClose={onClose}>
      <div className="segmented groupsize" role="tablist" aria-label="Group size">
        {([8, 4] as GroupSize[]).map((n) => (
          <button key={n} role="tab" aria-selected={size === n} onClick={() => setSize(n)}>
            {n} players
          </button>
        ))}
      </div>
      <ul className="raidlist">
        {PLANNER_RAIDS.map((r) => (
          <li key={r.id}>
            <span className="raidlist__name">{r.name}</span>
            <span className="raidlist__modes">
              {r.modes.map((m, i) => (
                <button key={m.label} type="button" className="modechip" title={`${m.label} · item level ${m.ilvl}`} onClick={() => onCreate(r.id, i, size)}>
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

function candidatesFrom(planner: PlannerState | null, group: RaidGroup, source: "me" | "friend", owner?: string): Candidate[] {
  if (!planner) return [];
  const need = requiredIlvl(group) ?? 0;
  return planner.characters
    .map((c) => {
      const left = raidsLeft(planner, c).some((r) => r.raidId === group.raidId);
      const planned = c.raids.some((r) => r.raidId === group.raidId);
      const ilvlOk = !c.ilvl || c.ilvl >= need;
      const note = !ilvlOk ? "item level too low" : planned && !left ? "already cleared this week" : undefined;
      return { key: `${owner ?? "me"}:${c.id}`, name: c.name, className: c.className, ilvl: c.ilvl, source, owner, note, ready: ilvlOk && (!planned || left) };
    })
    .sort((a, b) => Number(b.ready) - Number(a.ready) || (b.ilvl ?? 0) - (a.ilvl ?? 0));
}

function MemberPicker(props: { group: RaidGroup; onPick: (m: GroupMember) => void; onClose: () => void }) {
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
        {cands.map((c) => (
          <li key={c.key}>
            <button
              className={`pickerlist__btn ${c.ready ? "" : "is-dim"}`}
              disabled={inGroup.has(c.name.toLowerCase())}
              onClick={() => props.onPick({ name: c.name, className: c.className, ilvl: c.ilvl, source: c.source, ...(c.owner ? { owner: c.owner } : {}) })}
            >
              <span className={`dot ${isSupport(c.className) ? "dot--support" : ""}`} />
              <span className="pickerlist__name">{c.name}</span>
              <span className="muted small">
                {[c.className, c.ilvl].filter(Boolean).join(" · ")}
                {inGroup.has(c.name.toLowerCase()) ? " · in group" : c.note ? ` · ${c.note}` : ""}
              </span>
            </button>
          </li>
        ))}
      </ul>
    );

  const submit = (e: FormEvent) => {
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
                {list(candidatesFrom(f.planner, group, "friend", f.displayName)) ?? <p className="empty small">No characters.</p>}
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

function Slot(props: { member: GroupMember | null; need?: number; onAdd: () => void; onRemove: () => void }) {
  const m = props.member;
  if (!m) {
    return (
      <li>
        <button className="slot slot--empty" onClick={props.onAdd}>
          <span aria-hidden="true">+</span> Add player
        </button>
      </li>
    );
  }
  const low = !!props.need && !!m.ilvl && m.ilvl < props.need;
  return (
    <li className={`slot ${isSupport(m.className) ? "slot--support" : ""}`}>
      <span className={`dot ${isSupport(m.className) ? "dot--support" : ""}`} />
      <div className="slot__main">
        <span className="slot__name">{m.name}</span>
        <span className="muted small">
          {m.className || "Class unknown"}
          {m.ilvl ? <span className={low ? "slot__low" : ""}> · {m.ilvl}</span> : null}
          {m.source === "friend" && m.owner ? ` · ${m.owner}` : ""}
        </span>
      </div>
      <button className="iconbtn activity__remove" onClick={props.onRemove} aria-label={`Remove ${m.name}`} title="Remove">
        ×
      </button>
    </li>
  );
}

function GroupCard({ group, onChange, onDelete }: { group: RaidGroup; onChange: (g: RaidGroup) => void; onDelete: () => void }) {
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
          <p className="muted small">
            {raid?.name} · {mode?.label} · {mode?.ilvl}
          </p>
        </div>
        <span className={`charcard__count ${filled === group.size ? "is-done" : ""}`}>
          {filled}/{group.size}
        </span>
        <button className="iconbtn" onClick={onDelete} aria-label="Delete group" title="Delete group">
          ×
        </button>
      </header>
      <div className="groupcard__meta">
        <input className="groupcard__when" value={group.when} placeholder="When? e.g. Wed 20:00" maxLength={40} aria-label="When" onChange={(e) => onChange({ ...group, when: e.target.value })} />
        <div className="segmented groupsize groupsize--small" role="tablist" aria-label="Group size">
          {([4, 8] as GroupSize[]).map((n) => (
            <button key={n} role="tab" aria-selected={group.size === n} onClick={() => onChange(resize(group, n))}>
              {n}
            </button>
          ))}
        </div>
      </div>
      {parties(group).map((party, p) => {
        const supports = party.filter((m) => isSupport(m?.className)).length;
        return (
          <section key={p} className="party">
            <p className="party__head small muted">
              <span>Party {p + 1}</span>
              <span className={supports === 1 ? "party__ok" : ""}>{supports} support{supports === 1 ? "" : "s"}</span>
            </p>
            <ul className="slots">
              {party.map((m, i) => {
                const index = p * 4 + i;
                return <Slot key={index} member={m} need={need} onAdd={() => setPicking(index)} onRemove={() => onChange(setSlot(group, index, null))} />;
              })}
            </ul>
          </section>
        );
      })}
      {picking !== null && (
        <MemberPicker
          group={group}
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

  const create = (raidId: string, mode: number, size: GroupSize) => {
    setGroups((gs) => [...gs, newGroup(uid(), raidId, mode, size)]);
    setCreating(false);
  };

  return (
    <section className="page">
      <header className="page__head">
        <h1>Raid groups</h1>
        <p className="muted">Plan 4- or 8-player groups from your roster, your friends' rosters, or any name you type in.</p>
      </header>

      <div className={groups.length ? "charcards" : "groups__start"}>
        {groups.map((g) => (
          <GroupCard
            key={g.id}
            group={g}
            onChange={(next) => setGroups((gs) => gs.map((x) => (x.id === g.id ? next : x)))}
            onDelete={() => setGroups((gs) => gs.filter((x) => x.id !== g.id))}
          />
        ))}
        <button className="bigplus" onClick={() => setCreating(true)} aria-label="New raid group" title="New raid group">
          <span aria-hidden="true">+</span>
          {groups.length === 0 && <span className="bigplus__label">New raid group</span>}
        </button>
      </div>

      {creating && <NewGroupDialog onCreate={create} onClose={() => setCreating(false)} />}
    </section>
  );
}
