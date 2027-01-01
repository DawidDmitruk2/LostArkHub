import { PLANNER_RAIDS, modeGold, raidById } from "../data/plannerRaids.ts";

/** lostark.bible region (same values as ROSTER_REGIONS in roster.ts). */
export type Region = "NA" | "CE";

export type ResetKind = "weekly" | "daily";

/** A user-added activity. `gates` is optional: without it the activity is a single checkbox. */
export interface Activity {
  id: string;
  name: string;
  gates?: number;
  reset: ResetKind;
}

/** A raid on a character's list, at one difficulty (index into the raid's `modes`). */
export interface RaidSlot {
  raidId: string;
  mode: number;
  /** false when the character doesn't take gold from this raid (only 3 raids a week pay gold). */
  gold?: false;
}

/** How many (non-Extreme) raids a character can earn gold from each week. */
export const GOLD_RAIDS = 3;

/** Combat power as shown on lostark.bible: red for DPS, green for supports. */
export interface CombatPower {
  score: number;
  support?: boolean;
  /** lostark.bible estimated it (shown with "≈"). */
  estimate?: boolean;
}

export type Role = "dps" | "support";

export interface Character {
  id: string;
  name: string;
  /** Support or DPS, for classes that can play both (Paladin, Valkyrie, Bard, Artist). */
  role?: Role;
  /** Best combat power per role, read from lostark.bible for support-capable classes. */
  cpByRole?: { dps?: number; support?: number };
  /** lostark.bible region the character plays on, used for its logs and page link. */
  region?: Region;
  /** Filled in when imported from a lostark.bible roster or typed in by hand. */
  className?: string;
  ilvl?: number;
  combatPower?: CombatPower;
  raids: RaidSlot[];
  /** The raids are in an order of their own (moved by hand, or a raid was added later). Without it they load in release order. */
  customOrder?: true;
  extras: Activity[];
}

export interface PlannerState {
  version: 2;
  characters: Character[];
  /** `${characterId}:${itemId}` -> completed gate indexes (0-based). Item id is the raid id or activity id. */
  done: Record<string, number[]>;
  /** Start timestamps of the reset periods `done` belongs to. */
  periods: { daily: number; weekly: number };
  /**
   * Region last picked when adding or importing characters: the forms' default, and the region of
   * characters saved before each character had its own.
   */
  region?: Region;
}

/** The lostark.bible region a character's logs and page are read from. */
export const regionOf = (state: Pick<PlannerState, "region">, c: Pick<Character, "region">): Region => c.region ?? state.region ?? "NA";

/**
 * Make `region` the default for new characters. Characters without a region of their own first get the one
 * they were read from until now, so changing the default never moves them to another region.
 */
export function setDefaultRegion(state: PlannerState, region: Region): PlannerState {
  const characters = state.characters.map((c) => (c.region ? c : { ...c, region: regionOf(state, c) }));
  return { ...state, characters, region };
}

export const progressKey = (charId: string, itemId: string) => `${charId}:${itemId}`;
export const activityGates = (a: Activity) => a.gates ?? 1;

/** Highest regular difficulty of a raid the item level can enter (never Solo/Matching), or -1. */
export function bestMode(raidId: string, ilvl: number): number {
  const raid = raidById(raidId);
  if (!raid) return -1;
  let best = -1;
  // Solo / Matching modes pay like Normal but are never picked automatically.
  raid.modes.forEach((m, i) => {
    if (!m.solo && m.ilvl <= ilvl && (best < 0 || m.ilvl >= raid.modes[best].ilvl)) best = i;
  });
  return best;
}

/** The three newest (non-Extreme) raids the item level can enter, at their highest difficulty, oldest first. */
export function pickRaids(ilvl: number | undefined): RaidSlot[] {
  if (!ilvl) return [];
  return PLANNER_RAIDS.filter((r) => !r.extreme && bestMode(r.id, ilvl) >= 0)
    .sort((a, b) => b.release - a.release)
    .slice(0, 3)
    .sort((a, b) => a.release - b.release)
    .map((r) => ({ raidId: r.id, mode: bestMode(r.id, ilvl) }));
}

export interface CharacterInfo {
  region?: Region;
  className?: string;
  ilvl?: number;
  combatPower?: CombatPower;
  cpByRole?: { dps?: number; support?: number };
  role?: Role;
}

const FLEX = new Set(["Paladin", "Valkyrie", "Bard", "Artist"]);
/** True for classes that can be played as support or DPS. */
export const canSwitchRole = (className?: string) => !!className && FLEX.has(className);

/** The role a character plays: what you picked, else what lostark.bible last saw, else support for support classes. */
export function roleOf(c: Pick<Character, "className" | "role" | "combatPower">): Role {
  if (!canSwitchRole(c.className)) return "dps";
  return c.role ?? (c.combatPower ? (c.combatPower.support ? "support" : "dps") : "support");
}

/** Combat power for the role the character plays, or null when lostark.bible has none for that role. */
export function combatPowerFor(c: Pick<Character, "className" | "role" | "combatPower" | "cpByRole">): CombatPower | null {
  const role = roleOf(c);
  const byRole = c.cpByRole?.[role];
  // lostark.bible only estimates support combat power, so supports always show "≈". Role-switching classes
  // (Valkyrie and co.) take their score from cpByRole but keep the roster's "estimated" flag.
  const estimate = role === "support" || !!c.combatPower?.estimate;
  if (byRole) return { score: byRole, ...(role === "support" ? { support: true } : {}), ...(estimate ? { estimate: true } : {}) };
  if (c.combatPower && !!c.combatPower.support === (role === "support")) return role === "support" ? { ...c.combatPower, estimate: true } : c.combatPower;
  return null;
}

export function setRole(state: PlannerState, charId: string, role: Role): PlannerState {
  return mapChar(state, charId, (c) => ({ ...c, role }));
}

export function newCharacter(id: string, name: string, info: CharacterInfo = {}): Character {
  const ilvl = info.ilvl ? Math.floor(info.ilvl) : undefined;
  return {
    id,
    name: name.trim(),
    ...(info.region ? { region: info.region } : {}),
    ...(info.className ? { className: info.className } : {}),
    ...(ilvl ? { ilvl } : {}),
    ...(info.combatPower ? { combatPower: info.combatPower } : {}),
    ...(info.cpByRole ? { cpByRole: info.cpByRole } : {}),
    ...(info.role && canSwitchRole(info.className) ? { role: info.role } : {}),
    raids: pickRaids(ilvl),
    extras: [],
  };
}

/** Raids on the list that currently pay gold and count toward the weekly limit (Extreme raids don't). */
export const goldRaidCount = (char: Character) => char.raids.filter((r) => r.gold !== false && !raidById(r.raidId)?.extreme).length;

/** A new slot earns gold unless the character already has its 3 gold raids. */
function withGoldDefault(char: Character, slot: RaidSlot): RaidSlot {
  const { gold: _, ...plain } = slot;
  return raidById(slot.raidId)?.extreme || goldRaidCount(char) < GOLD_RAIDS ? plain : { ...plain, gold: false };
}

export function defaultState(periods: PlannerState["periods"]): PlannerState {
  return { version: 2, characters: [], done: {}, periods };
}

function itemReset(char: Character | undefined, itemId: string): ResetKind | null {
  if (!char) return null;
  if (char.raids.some((r) => r.raidId === itemId)) return "weekly";
  return char.extras.find((a) => a.id === itemId)?.reset ?? null;
}

/** Clear progress for any reset type whose period has moved on, and drop progress for deleted items. */
export function rollover(state: PlannerState, periods: PlannerState["periods"]): PlannerState {
  const dailyChanged = state.periods.daily !== periods.daily;
  const weeklyChanged = state.periods.weekly !== periods.weekly;
  if (!dailyChanged && !weeklyChanged) return state;

  const chars = new Map(state.characters.map((c) => [c.id, c]));
  const done: PlannerState["done"] = {};
  for (const [key, gates] of Object.entries(state.done)) {
    const [charId, itemId] = key.split(":");
    const reset = itemReset(chars.get(charId), itemId);
    if (!reset) continue;
    if (reset === "daily" && dailyChanged) continue;
    if (reset === "weekly" && weeklyChanged) continue;
    done[key] = gates;
  }
  return { ...state, done, periods };
}

const dropDone = (done: PlannerState["done"], test: (charId: string, itemId: string) => boolean) =>
  Object.fromEntries(Object.entries(done).filter(([k]) => !test(...(k.split(":") as [string, string]))));

const mapChar = (state: PlannerState, charId: string, fn: (c: Character) => Character): PlannerState => ({
  ...state,
  characters: state.characters.map((c) => (c.id === charId ? fn(c) : c)),
});

/**
 * Gates are cleared in order: ticking a gate also ticks every gate before it. Clicking a ticked gate
 * steps back to it: later gates untick and it stays. Clicking the last ticked gate unticks it.
 */
export function toggleGate(state: PlannerState, charId: string, itemId: string, gate: number): PlannerState {
  const key = progressKey(charId, itemId);
  const cur = state.done[key] ?? [];
  const next = cur.includes(gate)
    ? cur.filter((g) => (cur.some((c) => c > gate) ? g <= gate : g < gate))
    : [...new Set([...cur, ...Array.from({ length: gate + 1 }, (_, i) => i)])].sort((a, b) => a - b);
  return { ...state, done: { ...state.done, [key]: next } };
}

/** Mark every gate done, or clear them all if they already are. */
export function toggleAll(state: PlannerState, charId: string, itemId: string, gates: number): PlannerState {
  const key = progressKey(charId, itemId);
  const complete = (state.done[key]?.length ?? 0) >= gates;
  const next = complete ? [] : Array.from({ length: gates }, (_, i) => i);
  return { ...state, done: { ...state.done, [key]: next } };
}

const releaseOf = (r: RaidSlot) => raidById(r.raidId)?.release ?? 0;
/** Raids in release order, oldest first. Returns the same array when it already is. */
const inOrder = (raids: RaidSlot[]): RaidSlot[] =>
  raids.every((r, i) => i === 0 || releaseOf(raids[i - 1]) <= releaseOf(r)) ? raids : [...raids].sort((a, b) => releaseOf(a) - releaseOf(b));

/** The character with this raid list, noting whether it is in an order of its own. */
function withRaids(c: Character, raids: RaidSlot[]): Character {
  const { customOrder: _, ...rest } = c;
  return { ...rest, raids, ...(inOrder(raids) === raids ? {} : { customOrder: true as const }) };
}

/** Raids that were on the list `before` keep their order; the ones added since go below them, oldest first. */
function addedLast(c: Character, before: RaidSlot[]): Character {
  const had = new Set(before.map((r) => r.raidId));
  const added = c.raids.filter((r) => !had.has(r.raidId));
  return added.length ? withRaids(c, [...c.raids.filter((r) => had.has(r.raidId)), ...inOrder(added)]) : c;
}

/** Edits to a character's raid list: raid id -> the difficulty to run it at, or null to take it off the list. */
export type RaidEdits = Record<string, number | null>;

/**
 * Change several raids of a character at once. A raid that stays keeps its ticks and gold setting, even at another
 * difficulty. Raids are removed before others are added, so a swapped-in raid can take over the freed gold spot;
 * when there are more new raids than spots, the newest ones get them. New raids go to the bottom of the list, oldest first.
 */
export function editRaids(state: PlannerState, charId: string, edits: RaidEdits): PlannerState {
  let next = state;
  for (const [raidId, mode] of Object.entries(edits)) if (mode === null) next = removeRaid(next, charId, raidId);
  next = mapChar(next, charId, (c) => ({ ...c, raids: c.raids.map((r) => ({ ...r, mode: edits[r.raidId] ?? r.mode })) }));
  const slots = Object.entries(edits).flatMap(([raidId, mode]) => (mode === null ? [] : [{ raidId, mode }]));
  // addRaid skips raids already on the list.
  for (const slot of slots.sort((a, b) => releaseOf(b) - releaseOf(a))) next = addRaid(next, charId, slot);
  const before = state.characters.find((c) => c.id === charId)?.raids ?? [];
  return mapChar(next, charId, (c) => addedLast(c, before));
}

/** Add a raid at the bottom of a character's list. */
export function addRaid(state: PlannerState, charId: string, slot: RaidSlot): PlannerState {
  if (!raidById(slot.raidId)) return state;
  return mapChar(state, charId, (c) => {
    if (c.raids.some((r) => r.raidId === slot.raidId)) return c;
    return withRaids(c, [...c.raids, withGoldDefault(c, slot)]);
  });
}

/** The list with the item at `from` moved to the place of the one at `to`, or the same list when nothing moves. */
function moved<T>(list: T[], from: number, to: number): T[] {
  if (from < 0 || to < 0 || from === to) return list;
  const next = [...list];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

/** Move a raid to the place of another one on the character's list. */
export function moveRaid(state: PlannerState, charId: string, raidId: string, toRaidId: string): PlannerState {
  return mapChar(state, charId, (c) => {
    const at = (id: string) => c.raids.findIndex((r) => r.raidId === id);
    const raids = moved(c.raids, at(raidId), at(toRaidId));
    return raids === c.raids ? c : withRaids(c, raids);
  });
}

/** Move a custom activity to the place of another one on the character's list. */
export function moveActivity(state: PlannerState, charId: string, actId: string, toActId: string): PlannerState {
  return mapChar(state, charId, (c) => {
    const at = (id: string) => c.extras.findIndex((a) => a.id === id);
    const extras = moved(c.extras, at(actId), at(toActId));
    return extras === c.extras ? c : { ...c, extras };
  });
}

/** Turn gold from one raid on or off. Turning it on is refused while the character already has 3 gold raids. */
export function setRaidGold(state: PlannerState, charId: string, raidId: string, on: boolean): PlannerState {
  return mapChar(state, charId, (c) => {
    const slot = c.raids.find((r) => r.raidId === raidId);
    if (!slot || (slot.gold !== false) === on) return c;
    if (on && !raidById(raidId)?.extreme && goldRaidCount(c) >= GOLD_RAIDS) return c;
    return {
      ...c,
      raids: c.raids.map((r) => {
        if (r.raidId !== raidId) return r;
        const { gold: _, ...plain } = r;
        return on ? plain : { ...plain, gold: false };
      }),
    };
  });
}

export interface GoldSplit {
  bound: number;
  unbound: number;
}

const addGold = (a: GoldSplit, b: GoldSplit): GoldSplit => ({ bound: a.bound + b.bound, unbound: a.unbound + b.unbound });
const NO_GOLD: GoldSplit = { bound: 0, unbound: 0 };

/** Gold a raid slot pays for a full clear (`available`) and for the gates done so far (`gained`). Zero when gold is off. */
export function slotGold(state: PlannerState, charId: string, slot: RaidSlot): { gained: GoldSplit; available: GoldSplit } {
  const raid = raidById(slot.raidId);
  const mode = raid?.modes[slot.mode] ?? raid?.modes[0];
  if (!mode || slot.gold === false) return { gained: NO_GOLD, available: NO_GOLD };
  return { gained: modeGold(mode, state.done[progressKey(charId, slot.raidId)] ?? []), available: modeGold(mode) };
}

/** Gold earned so far this week and the most a character (or the whole roster) can earn. */
export function characterGold(state: PlannerState, char: Character): { gained: GoldSplit; available: GoldSplit } {
  let gained = NO_GOLD;
  let available = NO_GOLD;
  for (const slot of char.raids) {
    const g = slotGold(state, char.id, slot);
    gained = addGold(gained, g.gained);
    available = addGold(available, g.available);
  }
  return { gained, available };
}

export function rosterGold(state: PlannerState): { gained: GoldSplit; available: GoldSplit } {
  return state.characters.reduce(
    (sum, c) => {
      const g = characterGold(state, c);
      return { gained: addGold(sum.gained, g.gained), available: addGold(sum.available, g.available) };
    },
    { gained: NO_GOLD, available: NO_GOLD },
  );
}

export function removeRaid(state: PlannerState, charId: string, raidId: string): PlannerState {
  const next = mapChar(state, charId, (c) => ({ ...c, raids: c.raids.filter((r) => r.raidId !== raidId) }));
  return { ...next, done: dropDone(next.done, (cid, iid) => cid === charId && iid === raidId) };
}

export function addActivity(state: PlannerState, charId: string, act: Omit<Activity, "id">, id: string): PlannerState {
  const gates = act.gates ? Math.min(6, Math.max(1, Math.round(act.gates))) : undefined;
  const clean: Activity = { id, name: act.name.trim(), reset: act.reset, ...(gates ? { gates } : {}) };
  return mapChar(state, charId, (c) => ({ ...c, extras: [...c.extras, clean] }));
}

export function removeActivity(state: PlannerState, charId: string, actId: string): PlannerState {
  const next = mapChar(state, charId, (c) => ({ ...c, extras: c.extras.filter((a) => a.id !== actId) }));
  return { ...next, done: dropDone(next.done, (cid, iid) => cid === charId && iid === actId) };
}

export function addCharacter(state: PlannerState, char: Character): PlannerState {
  return { ...state, characters: [...state.characters, char] };
}

/**
 * Add imported roster characters (with raids picked from their item level), on `region` when given.
 * Characters already in the planner (same name, any case) only get their region, class and item level refreshed.
 */
export function importCharacters(
  state: PlannerState,
  incoming: { name: string; className: string; ilvl: number; combatPower?: CombatPower; cpByRole?: { dps?: number; support?: number }; role?: Role }[],
  makeId: () => string,
  region?: Region,
): PlannerState {
  let characters = [...state.characters];
  for (const m of incoming) {
    const i = characters.findIndex((c) => c.name.toLowerCase() === m.name.toLowerCase());
    if (i >= 0)
      characters[i] = {
        ...characters[i],
        ...(region ? { region } : {}),
        ...(m.className ? { className: m.className } : {}),
        ...(m.combatPower ? { combatPower: m.combatPower } : {}),
        ...(m.cpByRole ? { cpByRole: m.cpByRole } : {}),
        // Keep a role you picked by hand; otherwise take the one lostark.bible saw last.
        ...(!characters[i].role && m.role && canSwitchRole(m.className || characters[i].className) ? { role: m.role } : {}),
        ilvl: Math.floor(m.ilvl),
      };
    else characters = [...characters, newCharacter(makeId(), m.name, { ...m, ...(region ? { region } : {}) })];
  }
  return { ...state, characters };
}

/**
 * Refresh class, item level and combat power of characters already in the planner on `region` from a fresh
 * lostark.bible roster (matched by name, any case). Never adds characters, never touches raids or progress.
 * Returns the same state object when nothing changed.
 */
export function refreshCharacters(
  state: PlannerState,
  members: { name: string; className: string; ilvl: number; combatPower?: CombatPower; cpByRole?: { dps?: number; support?: number } }[],
  region: Region,
): PlannerState {
  const byName = new Map(members.map((m) => [m.name.toLowerCase(), m]));
  let changed = false;
  const characters = state.characters.map((c) => {
    const m = regionOf(state, c) === region ? byName.get(c.name.toLowerCase()) : undefined;
    if (!m) return c;
    const next: Character = {
      ...c,
      ...(m.className ? { className: m.className } : {}),
      ...(m.ilvl > 0 ? { ilvl: Math.floor(m.ilvl) } : {}),
      ...(m.combatPower ? { combatPower: m.combatPower } : {}),
      ...(m.cpByRole ? { cpByRole: m.cpByRole } : {}),
    };
    if (JSON.stringify(next) === JSON.stringify(c)) return c;
    changed = true;
    return next;
  });
  return changed ? { ...state, characters } : state;
}

/** Difficulty index for a log's difficulty name ("Hard", "Nightmare", "Extreme Hard", "Level 2"…), or -1. */
export function modeIndex(raidId: string, difficulty: string | undefined): number {
  const raid = raidById(raidId);
  if (!raid || !difficulty) return -1;
  const d = difficulty.replace(/^extreme\s*/i, "").trim().toLowerCase();
  return raid.modes.findIndex((m) => m.label.toLowerCase() === d);
}

/**
 * Mark gates cleared according to logs (`clears`: character id -> raid id -> gate indexes).
 * A cleared raid that isn't on the character's list yet is added (at the difficulty from `modes` when known);
 * it only earns gold if the character has fewer than 3 gold raids. A listed raid logged at another difficulty is
 * switched to that difficulty. Nothing is ever unticked.
 * Returns the new state, how many gates were newly marked and how many raids were added.
 */
export function applyClears(
  state: PlannerState,
  clears: Record<string, Record<string, number[]>>,
  modes: Record<string, Record<string, string>> = {},
): { state: PlannerState; added: number; raidsAdded: number; modesFixed: number } {
  let added = 0;
  let raidsAdded = 0;
  const done = { ...state.done };
  const withAdded = state.characters.map((char) => {
    const byRaid = clears[char.id];
    if (!byRaid) return char;
    let c = char;
    for (const raidId of Object.keys(byRaid)) {
      const raid = raidById(raidId);
      if (!raid || c.raids.some((r) => r.raidId === raidId) || !byRaid[raidId]?.length) continue;
      const fromLog = modeIndex(raidId, modes[char.id]?.[raidId]);
      const mode = fromLog >= 0 ? fromLog : c.ilvl ? Math.max(0, bestMode(raidId, c.ilvl)) : 0;
      c = addRaid({ ...state, characters: [c] }, c.id, { raidId, mode }).characters[0];
      raidsAdded++;
    }
    return addedLast(c, char.raids);
  });
  // A raid already on the list but logged at another difficulty switches to the logged one (progress is kept).
  let modesFixed = 0;
  const characters = withAdded.map((c) => {
    const logged = modes[c.id];
    if (!logged || !clears[c.id]) return c;
    let changed = false;
    const raids = c.raids.map((slot) => {
      if (!clears[c.id][slot.raidId]?.length) return slot;
      const m = modeIndex(slot.raidId, logged[slot.raidId]);
      if (m < 0 || m === slot.mode) return slot;
      changed = true;
      modesFixed++;
      return { ...slot, mode: m };
    });
    return changed ? { ...c, raids } : c;
  });
  for (const char of characters) {
    const byRaid = clears[char.id];
    if (!byRaid) continue;
    for (const slot of char.raids) {
      const raid = raidById(slot.raidId);
      const gates = byRaid[slot.raidId]?.filter((g) => raid && g >= 0 && g < raid.gates);
      if (!gates?.length) continue;
      const key = progressKey(char.id, slot.raidId);
      const cur = done[key] ?? [];
      const fresh = gates.filter((g) => !cur.includes(g));
      if (!fresh.length) continue;
      added += fresh.length;
      done[key] = [...cur, ...fresh].sort((a, b) => a - b);
    }
  }
  if (!added && !raidsAdded && !modesFixed) return { state, added, raidsAdded, modesFixed };
  return { state: { ...state, characters, done }, added, raidsAdded, modesFixed };
}

/** Whether every gate of a raid is ticked this week (a partly cleared raid doesn't count). */
export function raidCleared(state: PlannerState, charId: string, raidId: string): boolean {
  const raid = raidById(raidId);
  if (!raid) return false;
  const done = new Set((state.done[progressKey(charId, raidId)] ?? []).filter((g) => g >= 0 && g < raid.gates));
  return done.size >= raid.gates;
}

/** Raids on a character's list with gates still to clear this week. */
export function raidsLeft(state: PlannerState, char: Character): { raidId: string; name: string; mode: string; left: number[] }[] {
  const out: { raidId: string; name: string; mode: string; left: number[] }[] = [];
  for (const slot of char.raids) {
    const raid = raidById(slot.raidId);
    if (!raid) continue;
    const done = state.done[progressKey(char.id, slot.raidId)] ?? [];
    const left = Array.from({ length: raid.gates }, (_, i) => i).filter((g) => !done.includes(g));
    if (left.length) out.push({ raidId: raid.id, name: raid.name, mode: (raid.modes[slot.mode] ?? raid.modes[0]).label, left });
  }
  return out;
}

export function renameCharacter(state: PlannerState, id: string, name: string): PlannerState {
  return mapChar(state, id, (c) => ({ ...c, name: name.trim() }));
}

export function removeCharacter(state: PlannerState, id: string): PlannerState {
  return {
    ...state,
    characters: state.characters.filter((c) => c.id !== id),
    done: dropDone(state.done, (cid) => cid === id),
  };
}

interface PlannerV1 {
  version: 1;
  characters: { id: string; name: string; className?: string; ilvl?: number }[];
  activities: { id: string; name: string; gates: number; reset: ResetKind }[];
  done: Record<string, number[]>;
  periods: { daily: number; weekly: number };
}

/** v1 shared one activity list across characters. Known raids become raid slots, the rest custom activities. */
function migrateV1(v: PlannerV1): PlannerState {
  const characters = v.characters.map((c): Character => {
    const raids: RaidSlot[] = [];
    const extras: Activity[] = [];
    for (const a of v.activities) {
      const raid = raidById(a.id);
      if (raid) raids.push({ raidId: raid.id, mode: c.ilvl ? Math.max(0, bestMode(raid.id, c.ilvl)) : Math.min(1, raid.modes.length - 1) });
      else extras.push({ id: a.id, name: a.name, reset: a.reset, ...(a.gates > 1 ? { gates: a.gates } : {}) });
    }
    return { id: c.id, name: c.name, ...(c.className ? { className: c.className } : {}), ...(c.ilvl ? { ilvl: c.ilvl } : {}), raids: inOrder(raids), extras };
  });
  return { version: 2, characters, done: v.done ?? {}, periods: v.periods };
}

/** Validate data loaded from storage, upgrading older versions and putting raids in release order unless they have an order of their own. Returns null when unusable. */
export function loadPlanner(v: unknown): PlannerState | null {
  const s = v as PlannerState | PlannerV1 | null;
  if (!s || typeof s !== "object" || !Array.isArray(s.characters) || typeof s.done !== "object") return null;
  if (typeof s.periods?.daily !== "number" || typeof s.periods?.weekly !== "number") return null;
  if (s.version === 1) return Array.isArray(s.activities) ? migrateV1(s) : null;
  if (s.version !== 2) return null;
  if (!s.characters.every((c) => Array.isArray(c.raids) && Array.isArray(c.extras))) return null;
  // Swapping a raid used to leave it in the old one's place, so saved lists can be out of order.
  const raidsOf = (c: Character) => (c.customOrder ? c.raids : inOrder(c.raids));
  if (s.characters.every((c) => raidsOf(c) === c.raids)) return s;
  return { ...s, characters: s.characters.map((c) => ({ ...c, raids: raidsOf(c) })) };
}
