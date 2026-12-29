import { CLASSES } from "../data/classes";
import { raidById } from "../data/plannerRaids";

export type GroupSize = 4 | 8;

export interface GroupMember {
  name: string;
  className?: string;
  ilvl?: number;
  /** Where the member came from: your roster, a friend's roster (`owner` is the friend's name), or typed in. */
  source: "me" | "friend" | "typed";
  owner?: string;
  /** Which roster the character belongs to ("me", or "friend:<code>"). Only one character per roster can be in a group. */
  roster?: string;
  /** Support or DPS for classes that can play both; otherwise taken from the class. */
  role?: "dps" | "support";
}

export interface RaidGroup {
  id: string;
  raidId: string;
  mode: number;
  size: GroupSize;
  title: string;
  /** Free text, e.g. "Wed 20:00". */
  when: string;
  slots: (GroupMember | null)[];
}

const SUPPORT_CLASSES = new Set(CLASSES.filter((c) => c.roles[0] === "Support").map((c) => c.name));
export const isSupport = (className?: string) => !!className && SUPPORT_CLASSES.has(className);
/** Whether a group member counts as a support: their chosen role, else their class. */
export const memberIsSupport = (m: Pick<GroupMember, "className" | "role"> | null | undefined) =>
  !!m && (m.role ? m.role === "support" : isSupport(m.className));

/** Party size of a raid (8 when unknown). */
export const raidSize = (raidId: string): GroupSize => raidById(raidId)?.players ?? 8;

export function newGroup(id: string, raidId: string, mode: number): RaidGroup {
  const size = raidSize(raidId);
  return { id, raidId, mode, size, title: "", when: "", slots: Array.from({ length: size }, () => null) };
}

/** Adds a copy of a group (players, time and name included) right after it. */
export function duplicateGroup(groups: RaidGroup[], id: string, newId: string): RaidGroup[] {
  return groups.flatMap((g) => (g.id === id ? [g, { ...g, id: newId, slots: g.slots.map((m) => m && { ...m }) }] : [g]));
}

const sameMember = (a: GroupMember, b: GroupMember) => a.name.toLowerCase() === b.name.toLowerCase();

/** The roster a member belongs to, or null for typed-in names (each counts as its own roster). */
export function rosterOf(m: GroupMember): string | null {
  if (m.roster) return m.roster;
  if (m.source === "me") return "me";
  if (m.source === "friend" && m.owner) return `friend:${m.owner}`;
  return null;
}

/** Why `m` can't go into the group (ignoring slot `except`), or null when it can. */
export function blockReason(g: RaidGroup, m: GroupMember, except = -1): string | null {
  const roster = rosterOf(m);
  for (let i = 0; i < g.slots.length; i++) {
    const s = g.slots[i];
    if (!s || i === except || sameMember(s, m)) continue;
    if (roster && rosterOf(s) === roster) return `${s.name} from the same roster is already in this group`;
  }
  return null;
}

/**
 * Put a member in a slot. A character can only be in a group once (adding it again moves it), and only one
 * character per roster: a second character from a roster that's already in the group is refused.
 */
export function setSlot(g: RaidGroup, index: number, m: GroupMember | null): RaidGroup {
  if (index < 0 || index >= g.size) return g;
  if (m && blockReason(g, m, index)) return g;
  const slots = g.slots.map((s) => (m && s && sameMember(s, m) ? null : s));
  slots[index] = m ? { ...m, name: m.name.trim() } : null;
  return { ...g, slots };
}

export interface SlotRef {
  groupId: string;
  index: number;
}

/**
 * Move a member by dragging: onto an empty slot it moves, onto a member the two swap places (also between groups).
 * Refused, with a reason, when that would put two characters from one roster (or one character twice) in a group.
 */
export function moveMember(groups: RaidGroup[], from: SlotRef, to: SlotRef): { groups: RaidGroup[]; error?: string } {
  const src = groups.find((g) => g.id === from.groupId);
  const dst = groups.find((g) => g.id === to.groupId);
  const moving = src?.slots[from.index];
  if (!src || !dst || !moving || to.index < 0 || to.index >= dst.size) return { groups };
  if (src.id === dst.id) {
    if (from.index === to.index) return { groups };
    const slots = [...src.slots];
    [slots[from.index], slots[to.index]] = [slots[to.index], slots[from.index]];
    return { groups: groups.map((g) => (g.id === src.id ? { ...g, slots } : g)) };
  }
  const other = dst.slots[to.index];
  const dstSlots = [...dst.slots];
  dstSlots[to.index] = null;
  const srcSlots = [...src.slots];
  srcSlots[from.index] = null;
  const dstWithout = { ...dst, slots: dstSlots };
  const srcWithout = { ...src, slots: srcSlots };
  if (dstSlots.some((s) => s && sameMember(s, moving))) return { groups, error: `${moving.name} is already in that group` };
  const intoDst = blockReason(dstWithout, moving);
  if (intoDst) return { groups, error: intoDst };
  if (other) {
    if (srcSlots.some((s) => s && sameMember(s, other))) return { groups, error: `${other.name} is already in that group` };
    const intoSrc = blockReason(srcWithout, other);
    if (intoSrc) return { groups, error: intoSrc };
  }
  dstSlots[to.index] = moving;
  srcSlots[from.index] = other ?? null;
  return { groups: groups.map((g) => (g.id === src.id ? { ...g, slots: srcSlots } : g.id === dst.id ? { ...g, slots: dstSlots } : g)) };
}

/** Change the group size, keeping members (as many as fit) in order. */
export function resize(g: RaidGroup, size: GroupSize): RaidGroup {
  if (g.size === size) return g;
  const members = g.slots.filter((s): s is GroupMember => s !== null);
  const slots: (GroupMember | null)[] = g.slots.slice(0, size);
  while (slots.length < size) slots.push(null);
  // If shrinking dropped members, pull them into free slots.
  const kept = new Set(slots.filter(Boolean));
  for (const m of members) {
    if (kept.has(m)) continue;
    const free = slots.indexOf(null);
    if (free < 0) break;
    slots[free] = m;
  }
  return { ...g, size, slots };
}

/** Parties of four. */
export const parties = (g: RaidGroup) => (g.size === 8 ? [g.slots.slice(0, 4), g.slots.slice(4, 8)] : [g.slots.slice(0, 4)]);

/** Item level needed for the group's raid/difficulty, if known. */
export const requiredIlvl = (g: Pick<RaidGroup, "raidId" | "mode">) => raidById(g.raidId)?.modes[g.mode]?.ilvl;

/** Validate stored groups; each group is sized to its raid (older groups could pick 4 or 8 by hand). */
export function loadGroups(v: unknown): RaidGroup[] | null {
  if (!Array.isArray(v)) return null;
  return v
    .filter(
      (g): g is RaidGroup =>
        !!g && typeof g === "object" && typeof g.id === "string" && typeof g.raidId === "string" && (g.size === 4 || g.size === 8) && Array.isArray(g.slots),
    )
    .map((g) => resize(g, raidSize(g.raidId)));
}
