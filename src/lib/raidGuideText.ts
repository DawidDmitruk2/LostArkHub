import type { RaidGuide } from "../data/raids";

/** The editable text of a raid guide (see /api/raidguides). Item levels, gold and minimum DPS stay in the site data. */
export interface GuideText {
  /** Monster type and elemental weakness, shown under the raid name. */
  bossType?: string;
  weakness?: string;
  general: string[];
  nightmareGeneral: string[];
  gates: { name: string; boss: string; hard: { at?: string; name: string; tip: string }[]; nightmare: string[] }[];
}

export const textOf = (raid: RaidGuide): GuideText => ({
  bossType: raid.bossType ?? "",
  weakness: raid.weakness ?? "",
  general: [...raid.general],
  nightmareGeneral: [...raid.nightmareGeneral],
  gates: raid.gates.map((g) => ({ name: g.name, boss: g.boss, hard: g.hard.map((m) => ({ ...m })), nightmare: [...g.nightmare] })),
});

/** "Monster type Humanoid, weak to Dark." written as a Good to know line (how older edits stored it). */
const TYPE_LINE = /^\s*Monster type ([^,.]+?),\s*weak to ([^,.]+?)\.\s*/i;

/**
 * Boss type and weakness written inside the Good to know lines are lifted out, so they show under the raid name
 * instead. The rest of that line stays.
 */
export function liftBossInfo(raid: RaidGuide): RaidGuide {
  const i = raid.general.findIndex((g) => TYPE_LINE.test(g));
  if (i < 0) return raid;
  const [, bossType, weakness] = TYPE_LINE.exec(raid.general[i])!;
  const rest = raid.general[i].replace(TYPE_LINE, "").trim();
  const general = rest ? raid.general.map((g, j) => (j === i ? rest : g)) : raid.general.filter((_, j) => j !== i);
  return { ...raid, bossType: raid.bossType || bossType.trim(), weakness: raid.weakness || weakness.trim(), general };
}

/** The guide with edited text applied. Gates match up by position, so each keeps its minimum DPS numbers. */
export function applyText(raid: RaidGuide, text: GuideText | undefined): RaidGuide {
  if (!text) return liftBossInfo(raid);
  // Older edits have no boss type / weakness fields: keep the site's own values for those.
  const info = "bossType" in text || "weakness" in text ? { bossType: text.bossType ?? "", weakness: text.weakness ?? "" } : { bossType: raid.bossType, weakness: raid.weakness };
  return liftBossInfo({
    ...raid,
    ...info,
    general: text.general,
    nightmareGeneral: text.nightmareGeneral,
    gates: text.gates.map((g, i) => ({ ...raid.gates[i], name: g.name, boss: g.boss, hard: g.hard, nightmare: g.nightmare })),
  });
}
