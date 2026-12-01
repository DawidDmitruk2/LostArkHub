import type { RaidGuide } from "../data/raids";

/** The editable text of a raid guide (see /api/raidguides). Item levels, gold and minimum DPS stay in the site data. */
export interface GuideText {
  general: string[];
  nightmareGeneral: string[];
  gates: { name: string; boss: string; hard: { at?: string; name: string; tip: string }[]; nightmare: string[] }[];
}

export const textOf = (raid: RaidGuide): GuideText => ({
  general: [...raid.general],
  nightmareGeneral: [...raid.nightmareGeneral],
  gates: raid.gates.map((g) => ({ name: g.name, boss: g.boss, hard: g.hard.map((m) => ({ ...m })), nightmare: [...g.nightmare] })),
});

/** The guide with edited text applied. Gates match up by position, so each keeps its minimum DPS numbers. */
export function applyText(raid: RaidGuide, text: GuideText | undefined): RaidGuide {
  if (!text) return raid;
  return {
    ...raid,
    general: text.general,
    nightmareGeneral: text.nightmareGeneral,
    gates: text.gates.map((g, i) => ({ ...raid.gates[i], name: g.name, boss: g.boss, hard: g.hard, nightmare: g.nightmare })),
  };
}
