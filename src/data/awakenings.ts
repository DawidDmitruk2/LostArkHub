/**
 * One T skill (Hyper Awakening Technique) and one Hyper Awakening of each class, as the Armory's preview: lostark.bible doesn't say
 * which ones a character has chosen. Each class has two of both; these are just one of them. Replaced by the official API's answer later.
 */
type Skill = { name: string; icon: string };
export const AWAKENING_PREVIEW: Record<string, { t: Skill; awakening: Skill }> = {
  Aeromancer: { t: { name: "Summer Sunlight", icon: "efui_iconatlas/wa_skill/wa_skill_01_25.png" }, awakening: { name: "Kahn's Territory", icon: "efui_iconatlas/wa_skill/wa_skill_01_27.png" } },
  Arcanist: { t: { name: "The Devil", icon: "efui_iconatlas/ac_skill/ac_skill_01_47.png" }, awakening: { name: "Death", icon: "efui_iconatlas/ac_skill/ac_skill_01_45.png" } },
  Artillerist: { t: { name: "Barrage: Steel Rain", icon: "efui_iconatlas/bs_skill/bs_skill_01_29.png" }, awakening: { name: "A.C.O.M. Bombardment Support", icon: "efui_iconatlas/bs_skill/bs_skill_01_31.png" } },
  Artist: { t: { name: "Paint: Cattle Drive", icon: "efui_iconatlas/yy_skill/yy_skill_01_23.png" }, awakening: { name: "Dream Blossom Garden", icon: "efui_iconatlas/yy_skill/yy_skill_01_25.png" } },
  Bard: { t: { name: "Aria", icon: "efui_iconatlas/bd_skill/bd_skill_01_29.png" }, awakening: { name: "Symphony Melody", icon: "efui_iconatlas/bd_skill/bd_skill_01_27.png" } },
  Berserker: { t: { name: "Blood Slash", icon: "efui_iconatlas/bk_skill/bk_skill_01_38.png" }, awakening: { name: "Rage Deathblade", icon: "efui_iconatlas/bk_skill/bk_skill_01_40.png" } },
  Breaker: { t: { name: "Heavenly King's War Dance", icon: "efui_iconatlas/ifm_skill/ifm_skill_01_29.png" }, awakening: { name: "Celestial Fist", icon: "efui_iconatlas/ifm_skill/ifm_skill_01_32.png" } },
  Deadeye: { t: { name: "Doom Shot", icon: "efui_iconatlas/dh_skill/dh_skill_01_51.png" }, awakening: { name: "Deadly Cage", icon: "efui_iconatlas/dh_skill/dh_skill_01_53.png" } },
  Deathblade: { t: { name: "Breaking Moon", icon: "efui_iconatlas/bl_skill/bl_skill_01_26.png" }, awakening: { name: "Eternal Flash", icon: "efui_iconatlas/bl_skill/bl_skill_01_24.png" } },
  Destroyer: { t: { name: "Chain Strike", icon: "efui_iconatlas/dt_skill/dt_skill_01_24.png" }, awakening: { name: "Hyper Big Bang", icon: "efui_iconatlas/dt_skill/dt_skill_01_27.png" } },
  Dimensionalist: { t: { name: "Absolute Devotion", icon: "efui_iconatlas/di_skill/di_skill_01_18.png" }, awakening: { name: "Eternal Imprisonment", icon: "efui_iconatlas/di_skill/di_skill_01_21.png" } },
  Glaivier: { t: { name: "Deadly Red Dragon", icon: "efui_iconatlas/lm_skill/lm_skill_01_29.png" }, awakening: { name: "Yeon-style Spear Technique: Galaxy Flying Spear", icon: "efui_iconatlas/lm_skill/lm_skill_01_30.png" } },
  "Guardian Knight": { t: { name: "Deep Impact", icon: "efui_iconatlas/ddk_skill/ddk_skill_01_29.png" }, awakening: { name: "Embereth's Breath", icon: "efui_iconatlas/ddk_skill/ddk_skill_01_33.png" } },
  Gunlancer: { t: { name: "Shield Dash", icon: "efui_iconatlas/gl_skill/gl_skill_01_36.png" }, awakening: { name: "Guardian's Oath", icon: "efui_iconatlas/gl_skill/gl_skill_01_37.png" } },
  Gunslinger: { t: { name: "Bullet Prison", icon: "efui_iconatlas/dh_skill/dh_skill_01_55.png" }, awakening: { name: "Dead End", icon: "efui_iconatlas/dh_skill/dh_skill_01_58.png" } },
  Machinist: { t: { name: "Neo Fire", icon: "efui_iconatlas/sc_skill/sc_skill_01_36.png" }, awakening: { name: "Battleship Operation", icon: "efui_iconatlas/sc_skill/sc_skill_01_34.png" } },
  Paladin: { t: { name: "Divine Justice", icon: "efui_iconatlas/hk_skill/hk_skill_01_25.png" }, awakening: { name: "Alithanes's Devotion", icon: "efui_iconatlas/hk_skill/hk_skill_01_27.png" } },
  Reaper: { t: { name: "Finishing Step", icon: "efui_iconatlas/rp_skill/rp_skill_01_29.png" }, awakening: { name: "Cadenza de la Luna", icon: "efui_iconatlas/rp_skill/rp_skill_01_26.png" } },
  Scrapper: { t: { name: "Blazing Bombardment", icon: "efui_iconatlas/if_skill/if_skill_01_26.png" }, awakening: { name: "Divine Dragon Creation", icon: "efui_iconatlas/if_skill/if_skill_01_28.png" } },
  Shadowhunter: { t: { name: "Blood Marsh", icon: "efui_iconatlas/dm_skill/dm_skill_01_33.png" }, awakening: { name: "Darkness Blast", icon: "efui_iconatlas/dm_skill/dm_skill_01_30.png" } },
  Sharpshooter: { t: { name: "Lock-On", icon: "efui_iconatlas/he_skill/he_skill_01_27.png" }, awakening: { name: "Gigantar Bow: Fenrir", icon: "efui_iconatlas/he_skill/he_skill_01_28.png" } },
  Slayer: { t: { name: "Flame Deathblade", icon: "efui_iconatlas/bk_skill/bk_skill_01_42.png" }, awakening: { name: "Rage Slasher", icon: "efui_iconatlas/bk_skill/bk_skill_01_43.png" } },
  Sorceress: { t: { name: "Lava Blast", icon: "efui_iconatlas/scs_skill/scs_skill_01_26.png" }, awakening: { name: "Transcendent Judgment", icon: "efui_iconatlas/scs_skill/scs_skill_01_24.png" } },
  Souleater: { t: { name: "Fatal Finale", icon: "efui_iconatlas/se_skill/se_skill_01_24.png" }, awakening: { name: "Deadly Combination", icon: "efui_iconatlas/se_skill/se_skill_01_22.png" } },
  Soulfist: { t: { name: "Rule the World", icon: "efui_iconatlas/so_skill/so_skill_01_28.png" }, awakening: { name: "Falling Sun", icon: "efui_iconatlas/so_skill/so_skill_01_29.png" } },
  Striker: { t: { name: "Advancing Strike", icon: "efui_iconatlas/bmm_skill/bmm_skill_01_1.png" }, awakening: { name: "Ultimate Skill: Mountain Lord's Explosive Roar", icon: "efui_iconatlas/bmm_skill/bmm_skill_01_3.png" } },
  Summoner: { t: { name: "Igna", icon: "efui_iconatlas/sm_skill/sm_skill_01_46.png" }, awakening: { name: "Bagron's Frenzy", icon: "efui_iconatlas/sm_skill/sm_skill_01_44.png" } },
  Valkyrie: { t: { name: "Cataclysm", icon: "efui_iconatlas/hkf_skill/hkf_skill_01_25.png" }, awakening: { name: "Brundia's Incarnation", icon: "efui_iconatlas/hkf_skill/hkf_skill_01_29.png" } },
  Wardancer: { t: { name: "Deadly Dive", icon: "efui_iconatlas/bm_skill/bm_skill_01_40.png" }, awakening: { name: "Ultimate Skill: Eight Trigrams Chaotic Strike", icon: "efui_iconatlas/bm_skill/bm_skill_01_42.png" } },
  Wildsoul: { t: { name: "Floating Foxbear", icon: "efui_iconatlas/dr_skill/dr_skill_01_28.png" }, awakening: { name: "Fox Fire Dance", icon: "efui_iconatlas/dr_skill/dr_skill_01_31.png" } },
};
