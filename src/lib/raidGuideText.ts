import type { RaidGuide } from "../data/raids";

interface GateText {
  name: string;
  boss: string;
  /** Monster type and elemental weakness of the gate's boss. */
  bossType?: string;
  weakness?: string;
  hard: { at?: string; name: string; tip: string }[];
  nightmare: string[];
}

/** The editable text of a raid guide (see /api/raidguides). Item levels, gold and minimum DPS stay in the site data. */
export interface GuideText {
  /** Older saves kept one type / weakness for the whole raid; it now fills in any gate without its own. */
  bossType?: string;
  weakness?: string;
  general: string[];
  nightmareGeneral: string[];
  gates: GateText[];
}

export const textOf = (raid: RaidGuide): GuideText => ({
  general: [...raid.general],
  nightmareGeneral: [...raid.nightmareGeneral],
  gates: raid.gates.map((g) => ({
    name: g.name,
    boss: g.boss,
    bossType: g.bossType ?? "",
    weakness: g.weakness ?? "",
    hard: g.hard.map((m) => ({ ...m })),
    nightmare: [...g.nightmare],
  })),
});

/** "Monster type Humanoid, weak to Dark." written as a Good to know line (how older edits stored it). */
const TYPE_LINE = /^\s*Monster type ([^,.]+?),\s*weak to ([^,.]+?)\.\s*/i;

/** Fill in type / weakness for gates that have none. */
const fillGates = (raid: RaidGuide, bossType: string | undefined, weakness: string | undefined): RaidGuide =>
  bossType || weakness
    ? { ...raid, gates: raid.gates.map((g) => ({ ...g, bossType: g.bossType || bossType || "", weakness: g.weakness || weakness || "" })) }
    : raid;

/**
 * A "Monster type …, weak to …" sentence inside the Good to know lines is lifted out and shown on each gate
 * instead. The rest of that line stays.
 */
export function liftBossInfo(raid: RaidGuide): RaidGuide {
  const i = raid.general.findIndex((g) => TYPE_LINE.test(g));
  if (i < 0) return raid;
  const [, bossType, weakness] = TYPE_LINE.exec(raid.general[i])!;
  const rest = raid.general[i].replace(TYPE_LINE, "").trim();
  const general = rest ? raid.general.map((g, j) => (j === i ? rest : g)) : raid.general.filter((_, j) => j !== i);
  return fillGates({ ...raid, general }, bossType.trim(), weakness.trim());
}

/** The guide with edited text applied. Gates match up by position, so each keeps its minimum DPS numbers. */
export function applyText(raid: RaidGuide, text: GuideText | undefined): RaidGuide {
  if (!text) return liftBossInfo(raid);
  const edited: RaidGuide = {
    ...raid,
    general: text.general,
    nightmareGeneral: text.nightmareGeneral,
    gates: text.gates.map((g, i) => {
      const base = raid.gates[i];
      // Edits saved before gates had these fields keep the site's own values.
      const own = "bossType" in g || "weakness" in g;
      return {
        ...base,
        name: g.name,
        boss: g.boss,
        bossType: own ? (g.bossType ?? "") : (base?.bossType ?? ""),
        weakness: own ? (g.weakness ?? "") : (base?.weakness ?? ""),
        hard: g.hard,
        nightmare: g.nightmare,
      };
    }),
  };
  return liftBossInfo(fillGates(edited, text.bossType, text.weakness));
}
