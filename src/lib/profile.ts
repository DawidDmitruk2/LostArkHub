/** What the Armory shows about one character: the answer of /api/profile (server/profile.ts). Icons are paths on the game's own image server. */
export interface Profile {
  name: string;
  className: string;
  server: string;
  title?: string;
  ilvl: number;
  combatPower?: number;
  /** Id of the portrait, for /api/portrait. */
  portrait?: string;
  stats: ProfileStat[];
  engravings: { name: string; icon: string; grade: string; level?: number; slot: number; text?: string }[];
  /** A Combat Style is a fixed chain: the style itself, then five nodes. None before Ark Passive is unlocked. */
  style?: {
    name: string;
    icon: string;
    nodes: { name: string; icon: string }[];
    points: { name: string; icon: string; points: number; text: string }[];
  };
  cores: ProfileCore[];
  gridFx: GridFx[];
  skills: ProfileSkill[];
}

export interface ProfileStat {
  name: string;
  value: number;
  text: string;
  /** For the totals in percent: what they're made of, in percent too. */
  sources?: [from: string, percent: number][];
}

export type GridFx = [name: string, level: number, value: string];

export interface ProfileCore {
  type: string;
  planet: string;
  name: string;
  /** Order cores only: which of the class's cores for that slot it is, 1 to 3. */
  number?: number;
  points: number;
  icon: string;
  grade: string;
  options: [points: number, text: string][];
  gems: { icon: string; grade: string; points: number; fx: GridFx[] }[];
}

export interface ProfileGem {
  level: number;
  icon: string;
  percent: number;
}

export interface ProfileSkill {
  name: string;
  icon: string;
  level: number;
  tripods: { name: string; icon: string; slot: number }[];
  damage?: ProfileGem;
  cooldown?: ProfileGem;
}

/** Raise this when Profile or its numbers change, so answers kept from before (30 minutes, by Cloudflare and browsers) aren't used. */
export const PROFILE_VERSION = 2;

/** What portrait ids look like, so /api/portrait can't be used to load anything else. */
export const PORTRAIT_ID = /^v\d+_[0-9a-f]{8,40}_\d{1,6}$/;

/** What each point in a stat gives in the first tier of Ark Passive. */
export const STAT_PER_POINT = 50;
