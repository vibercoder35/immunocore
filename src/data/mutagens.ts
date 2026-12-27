import type {
  EquippedMutagenState,
  MutagenDefinition,
  MutagenId,
  MutagenModifiers,
  MutagenPreset,
  MutagenRarity,
  SaveData,
  StrainMilestoneDef,
} from './types';

export const MUTAGEN_MAX_SLOTS = 5;
export const MUTAGEN_SLOT_COSTS: readonly number[] = [0, 25, 75, 175, 350];
export const MUTAGEN_SYNTHESIS_COST = 15;
export const MUTAGEN_COPY_THRESHOLDS: readonly number[] = [1, 2, 4, 8, 15];
export const MUTAGEN_MAX_COPIES = MUTAGEN_COPY_THRESHOLDS[MUTAGEN_COPY_THRESHOLDS.length - 1];

export const MUTAGEN_RARITY_WEIGHTS: Record<MutagenRarity, number> = {
  common: 60,
  rare: 30,
  epic: 10,
};

export const WAVE_MILESTONES: readonly number[] = [50, 100, 150];
export const DNA_MILESTONE_WAVE = 25;
export const ALL_MILESTONE_WAVES = [25, 50, 100, 150] as const;
export const MILESTONE_DNA_REWARDS = [45, 110, 250, 580, 1400] as const;

export const MUTAGEN_PRESET_COUNT = 3;
export const MUTAGEN_PRESET_NAMES = ['Farm', 'Push', 'Boss'] as const;
export const DEFAULT_MUTAGEN_PRESETS: readonly MutagenPreset[] = Object.freeze(
  MUTAGEN_PRESET_NAMES.map((name) =>
    Object.freeze({
      name,
      mutagens: Object.freeze([]) as unknown as MutagenId[],
    }),
  ),
);

// Level 1..5 scaling tables (0-indexed: [Lv1, Lv2, Lv3, Lv4, Lv5])
export const HYPER_SPAWN_PCT = [30, 40, 50, 60, 70] as const;
export const HYPER_RESOURCE_PCT = [25, 35, 45, 55, 65] as const;
export const CYTOTOXIC_MULT = [1.35, 1.55, 1.75, 2.0, 2.25] as const;
export const METABOLIC_DNA_MULT = [1.15, 1.25, 1.35, 1.48, 1.6] as const;
export const CRYO_SLOW_PCT = [15, 20, 25, 30, 35] as const;
export const TCELL_BONUS_COUNT = [1, 1, 1, 2, 2] as const;
export const TCELL_SPEED_PCT = [20, 28, 35, 42, 50] as const;
export const LYSIS_CASCADE_PCT = [25, 33, 42, 51, 60] as const;
export const LYSIS_CASCADE_RADIUS = 54;
export const SYMBIOTIC_SHIELD_PCT = [15, 22, 30, 37, 45] as const;
export const MITOSIS_REVIVE_PCT = [50, 62, 75, 87, 100] as const;
export const MITOSIS_INVULN_DURATION = 3.5;

// New v4 Mutagens
export const PHAGE_HIJACK_CHANCE_PCT = [8, 11, 14, 17, 20] as const;
export const PHAGE_HIJACK_DMG_MULT = [1.4, 1.7, 2.0, 2.4, 2.8] as const;
export const OVERFILL_SHIELD_CAP_PCT = [18, 25, 32, 40, 50] as const;
export const CATALYTIC_CD_SHAVE_SEC = [0.4, 0.55, 0.7, 0.9, 1.1] as const;
export const OSMOTIC_MAX_FIRE_RATE_PCT = [35, 48, 62, 78, 95] as const;

export const MUTAGEN_MAX_OVERCLOCK = 20;

export function getOverclockCost(currentTier: number): number {
  const t =
    typeof currentTier === 'number' && Number.isFinite(currentTier) && currentTier > 0
      ? Math.floor(currentTier)
      : 0;
  return Math.round(35 * Math.pow(1.45, Math.min(MUTAGEN_MAX_OVERCLOCK, t)));
}

export function getOverclockMultiplier(tier: number): number {
  if (typeof tier !== 'number' || !Number.isFinite(tier) || tier <= 0) return 1;
  const safe = Math.min(MUTAGEN_MAX_OVERCLOCK, Math.floor(tier));
  return 1 + Math.min(0.65, 0.14 * Math.log1p(safe));
}

export const MUTAGEN_DEFINITIONS: readonly MutagenDefinition[] = [
  {
    id: 'hyperProliferation',
    name: 'Hyper-Proliferation',
    shortName: 'Hyper',
    rarity: 'common',
    role: 'Farming',
    shortDesc: 'Higher spawn density & kill drops',
    maxLevel: 5,
    iconSvg:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="9" r="3"/><circle cx="16.5" cy="8.5" r="2.5"/><circle cx="13" cy="16" r="3.5"/><path d="M11 9h3M10 12.5l1.5 1.5"/></svg>',
    effectSummary: (lvl) => {
      const i = Math.max(0, Math.min(4, (lvl || 1) - 1));
      return `+${HYPER_SPAWN_PCT[i]}% spawns · +${HYPER_RESOURCE_PCT[i]}% ATP & DNA / kill`;
    },
  },
  {
    id: 'cytotoxicSurge',
    name: 'Cytotoxic Surge',
    shortName: 'Surge',
    rarity: 'common',
    role: 'Offense',
    shortDesc: 'Multiplies Antibody Damage',
    maxLevel: 5,
    iconSvg:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 2L4 14h7l-1 8 10-12h-7l0-8z"/></svg>',
    effectSummary: (lvl) => {
      const i = Math.max(0, Math.min(4, (lvl || 1) - 1));
      return `×${CYTOTOXIC_MULT[i].toFixed(2)} Antibody Damage`;
    },
  },
  {
    id: 'metabolicOverclock',
    name: 'Metabolic Overclock',
    shortName: 'Meta',
    rarity: 'common',
    role: 'Economy',
    shortDesc: 'Multiplies all DNA earned',
    maxLevel: 5,
    iconSvg:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 3c0 5 10 5 10 10s-10 5-10 10"/><path d="M17 3c0 5-10 5-10 10s10 5 10 10"/><path d="M8.5 7h7M8.5 17h7"/></svg>',
    effectSummary: (lvl) => {
      const i = Math.max(0, Math.min(4, (lvl || 1) - 1));
      return `×${METABOLIC_DNA_MULT[i].toFixed(2)} All DNA Earned`;
    },
  },
  {
    id: 'cryoViscosity',
    name: 'Cryo-Viscosity',
    shortName: 'Cryo',
    rarity: 'rare',
    role: 'Control',
    shortDesc: 'Slows microbes in Detection Range',
    maxLevel: 5,
    iconSvg:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2v20M2 12h20M4.9 4.9l14.2 14.2M19.1 4.9L4.9 19.1"/><circle cx="12" cy="12" r="3"/></svg>',
    effectSummary: (lvl) => {
      const i = Math.max(0, Math.min(4, (lvl || 1) - 1));
      return `-${CRYO_SLOW_PCT[i]}% speed inside Detection Range`;
    },
  },
  {
    id: 'tCellOverdrive',
    name: 'T-Cell Overdrive',
    shortName: 'T-Cell',
    rarity: 'rare',
    role: 'Defense',
    shortDesc: 'Bonus Orbiting T-Cells & speed',
    maxLevel: 5,
    iconSvg:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8" stroke-dasharray="4 3"/><circle cx="12" cy="4" r="2.2" fill="currentColor"/><circle cx="19" cy="16" r="2.2" fill="currentColor"/><circle cx="12" cy="12" r="2"/></svg>',
    effectSummary: (lvl) => {
      const i = Math.max(0, Math.min(4, (lvl || 1) - 1));
      return `+${TCELL_BONUS_COUNT[i]} T-Cell${TCELL_BONUS_COUNT[i] > 1 ? 's' : ''} · +${TCELL_SPEED_PCT[i]}% orbit speed`;
    },
  },
  {
    id: 'lysisCascade',
    name: 'Lysis Cascade',
    shortName: 'Cascade',
    rarity: 'rare',
    role: 'AoE',
    shortDesc: 'Crit kills burst nearby microbes',
    maxLevel: 5,
    iconSvg:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="7" stroke-dasharray="3 3"/><circle cx="12" cy="12" r="10.5" stroke-opacity="0.55"/></svg>',
    effectSummary: (lvl) => {
      const i = Math.max(0, Math.min(4, (lvl || 1) - 1));
      return `Crit kills blast for ${LYSIS_CASCADE_PCT[i]}% dmg (${LYSIS_CASCADE_RADIUS}u)`;
    },
  },
  {
    id: 'symbioticShield',
    name: 'Symbiotic Shield',
    shortName: 'Shield',
    rarity: 'epic',
    role: 'Survival',
    shortDesc: 'Outer barrier refills every 3 waves',
    maxLevel: 5,
    iconSvg:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s7.5-3.8 7.5-9.5V5.5L12 2.5 4.5 5.5v6C4.5 17.2 12 21 12 21z"/><circle cx="12" cy="11.5" r="3"/></svg>',
    effectSummary: (lvl) => {
      const i = Math.max(0, Math.min(4, (lvl || 1) - 1));
      return `${SYMBIOTIC_SHIELD_PCT[i]}% Max Integrity barrier every 3 waves`;
    },
  },
  {
    id: 'cellularMitosis',
    name: 'Cellular Mitosis',
    shortName: 'Mitosis',
    rarity: 'epic',
    role: 'Cheat Death',
    shortDesc: '1×/run lethal revive + screen purge',
    maxLevel: 5,
    iconSvg:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><ellipse cx="8.2" cy="12" rx="5.2" ry="6"/><ellipse cx="15.8" cy="12" rx="5.2" ry="6"/><circle cx="8.2" cy="12" r="1.4" fill="currentColor"/><circle cx="15.8" cy="12" r="1.4" fill="currentColor"/></svg>',
    effectSummary: (lvl) => {
      const i = Math.max(0, Math.min(4, (lvl || 1) - 1));
      return `1×/run: revive ${MITOSIS_REVIVE_PCT[i]}% HP, ${MITOSIS_INVULN_DURATION}s invuln, purge`;
    },
  },
  {
    id: 'phageHijack',
    name: 'Bacteriophage Hijack',
    shortName: 'Hijack',
    rarity: 'rare',
    role: 'Summon',
    shortDesc: 'Lysed microbes may become hunter drones',
    maxLevel: 5,
    iconSvg:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 3 16 6 16 11 12 14 8 11 8 6"/><path d="M12 14v5M9 17l-3 4M15 17l3 4"/></svg>',
    effectSummary: (lvl) => {
      const i = Math.max(0, Math.min(4, (lvl || 1) - 1));
      return `${PHAGE_HIJACK_CHANCE_PCT[i]}% kill chance: drone (${PHAGE_HIJACK_DMG_MULT[i].toFixed(1)}× DMG)`;
    },
  },
  {
    id: 'phagocyticOverfill',
    name: 'Phagocytic Overfill',
    shortName: 'Overfill',
    rarity: 'common',
    role: 'Barrier',
    shortDesc: 'Excess healing charges temporary shield',
    maxLevel: 5,
    iconSvg:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M12 8v8M8 12h8"/></svg>',
    effectSummary: (lvl) => {
      const i = Math.max(0, Math.min(4, (lvl || 1) - 1));
      return `Overheal charges shield up to ${OVERFILL_SHIELD_CAP_PCT[i]}% Max HP`;
    },
  },
  {
    id: 'catalyticPulse',
    name: 'Catalytic Pulse',
    shortName: 'Catalyst',
    rarity: 'rare',
    role: 'Cooldown',
    shortDesc: 'Crit kills shave Response cooldowns',
    maxLevel: 5,
    iconSvg:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 3"/></svg>',
    effectSummary: (lvl) => {
      const i = Math.max(0, Math.min(4, (lvl || 1) - 1));
      return `Crit kills cut Response CDs by ${CATALYTIC_CD_SHAVE_SEC[i].toFixed(2)}s`;
    },
  },
  {
    id: 'osmoticAdrenaline',
    name: 'Osmotic Adrenaline',
    shortName: 'Osmotic',
    rarity: 'epic',
    role: 'Clutch',
    shortDesc: 'Fire rate ramps up as Integrity drops',
    maxLevel: 5,
    iconSvg:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12h4l3-7 4 14 3-7h4"/></svg>',
    effectSummary: (lvl) => {
      const i = Math.max(0, Math.min(4, (lvl || 1) - 1));
      return `Up to +${OSMOTIC_MAX_FIRE_RATE_PCT[i]}% fire rate at low HP`;
    },
  },
];

export const MUTAGEN_MAP: Record<MutagenId, MutagenDefinition> = Object.fromEntries(
  MUTAGEN_DEFINITIONS.map((m) => [m.id, m]),
) as Record<MutagenId, MutagenDefinition>;

export const VALID_MUTAGEN_IDS: ReadonlySet<string> = new Set(
  MUTAGEN_DEFINITIONS.map((m) => m.id),
);

export const DEFAULT_MUTAGEN_MODIFIERS: MutagenModifiers = {
  spawnRateMult: 1,
  killResourceMult: 1,
  damageMult: 1,
  dnaMult: 1,
  cryoSlowFactor: 0,
  bonusTCells: 0,
  tCellSpeedMult: 1,
  lysisCascadePct: 0,
  symbioticShieldPct: 0,
  mitosisRevivePct: 0,
  phageHijackChance: 0,
  phageHijackDmgMult: 0,
  overfillShieldCapPct: 0,
  catalyticCdShaveSec: 0,
  osmoticMaxFireRateBonus: 0,
};

export function getMutagenLevel(copies: number): number {
  const c = Math.max(0, Math.floor(copies));
  let lvl = 0;
  for (let i = 0; i < MUTAGEN_COPY_THRESHOLDS.length; i++) {
    if (c >= MUTAGEN_COPY_THRESHOLDS[i]) {
      lvl = i + 1;
    }
  }
  return lvl;
}

export function getMutagenProgress(copies: number): {
  level: number;
  copies: number;
  prevThreshold: number;
  nextThreshold: number;
  isMaxed: boolean;
  progressRatio: number;
} {
  const c = Math.max(0, Math.min(MUTAGEN_MAX_COPIES, Math.floor(copies)));
  const level = getMutagenLevel(c);
  if (level >= 5) {
    return {
      level: 5,
      copies: MUTAGEN_MAX_COPIES,
      prevThreshold: MUTAGEN_MAX_COPIES,
      nextThreshold: MUTAGEN_MAX_COPIES,
      isMaxed: true,
      progressRatio: 1,
    };
  }
  const prevThreshold = level === 0 ? 0 : MUTAGEN_COPY_THRESHOLDS[level - 1];
  const nextThreshold = MUTAGEN_COPY_THRESHOLDS[level];
  const span = Math.max(1, nextThreshold - prevThreshold);
  return {
    level,
    copies: c,
    prevThreshold,
    nextThreshold,
    isMaxed: false,
    progressRatio: Math.max(0, Math.min(1, (c - prevThreshold) / span)),
  };
}

export function isMutagenBayUnlocked(save: SaveData): boolean {
  return (
    save.mutagenBayUnlocked ||
    save.unlockedStrains >= 2 ||
    (save.highestWaveByStrain['1'] ?? 0) >= 100 ||
    (save.highestWaveByStrain['2'] ?? 0) >= 50
  );
}

export function getNextSlotUnlockCost(slotsUnlocked: number): number | null {
  if (slotsUnlocked >= MUTAGEN_MAX_SLOTS) return null;
  const idx = Math.max(1, slotsUnlocked);
  return MUTAGEN_SLOT_COSTS[idx] ?? null;
}

export function getEligibleSynthesisPool(
  copiesMap: Partial<Record<MutagenId, number>>,
): MutagenDefinition[] {
  return MUTAGEN_DEFINITIONS.filter((def) => getMutagenLevel(copiesMap[def.id] ?? 0) < def.maxLevel);
}

export function rollSynthesisMutagen(
  copiesMap: Partial<Record<MutagenId, number>>,
  rng: () => number = Math.random,
): MutagenDefinition | null {
  const eligible = getEligibleSynthesisPool(copiesMap);
  if (eligible.length === 0) return null;

  const byRarity: Record<MutagenRarity, MutagenDefinition[]> = {
    common: [],
    rare: [],
    epic: [],
  };
  for (const def of eligible) {
    byRarity[def.rarity].push(def);
  }

  const rarities = (['common', 'rare', 'epic'] as MutagenRarity[]).filter(
    (r) => byRarity[r].length > 0,
  );
  const totalWeight = rarities.reduce((sum, r) => sum + MUTAGEN_RARITY_WEIGHTS[r], 0);
  let pick = rng() * totalWeight;
  let chosenRarity = rarities[rarities.length - 1];
  for (const r of rarities) {
    pick -= MUTAGEN_RARITY_WEIGHTS[r];
    if (pick < 0) {
      chosenRarity = r;
      break;
    }
  }

  const group = byRarity[chosenRarity];
  const idx = Math.min(group.length - 1, Math.floor(rng() * group.length));
  return group[idx];
}

export function getEquippedMutagenStates(save: SaveData): EquippedMutagenState[] {
  const out: EquippedMutagenState[] = [];
  const cap = Math.max(1, Math.min(MUTAGEN_MAX_SLOTS, save.mutagenSlotsUnlocked));
  for (const id of save.equippedMutagens) {
    if (out.length >= cap) break;
    const copies = save.mutagenCopies[id] ?? 0;
    const lvl = getMutagenLevel(copies);
    if (lvl >= 1 && !out.some((e) => e.id === id)) {
      const rawOc = save.mutagenOverclock?.[id] ?? 0;
      const oc =
        lvl >= 5 && typeof rawOc === 'number' && Number.isFinite(rawOc) && rawOc > 0
          ? Math.min(MUTAGEN_MAX_OVERCLOCK, Math.floor(rawOc))
          : 0;
      out.push(oc > 0 ? { id, level: lvl, overclock: oc } : { id, level: lvl });
    }
  }
  return out;
}

export function computeMutagenModifiers(equipped: EquippedMutagenState[]): MutagenModifiers {
  if (!equipped || equipped.length === 0) {
    return { ...DEFAULT_MUTAGEN_MODIFIERS };
  }

  const mod: MutagenModifiers = { ...DEFAULT_MUTAGEN_MODIFIERS };
  for (const entry of equipped) {
    if (
      !entry ||
      typeof entry.level !== 'number' ||
      !Number.isFinite(entry.level) ||
      entry.level <= 0
    ) {
      continue;
    }
    const lvl = Math.max(1, Math.min(5, Math.floor(entry.level)));
    const idx = lvl - 1;
    const ocMult = lvl >= 5 ? getOverclockMultiplier(entry.overclock ?? 0) : 1;
    switch (entry.id) {
      case 'hyperProliferation':
        mod.spawnRateMult *= 1 + (HYPER_SPAWN_PCT[idx] / 100) * ocMult;
        mod.killResourceMult *= 1 + (HYPER_RESOURCE_PCT[idx] / 100) * ocMult;
        break;
      case 'cytotoxicSurge':
        mod.damageMult *= 1 + (CYTOTOXIC_MULT[idx] - 1) * ocMult;
        break;
      case 'metabolicOverclock':
        mod.dnaMult *= 1 + (METABOLIC_DNA_MULT[idx] - 1) * ocMult;
        break;
      case 'cryoViscosity':
        mod.cryoSlowFactor = Math.max(
          mod.cryoSlowFactor,
          Math.min(0.6, (CRYO_SLOW_PCT[idx] / 100) * ocMult),
        );
        break;
      case 'tCellOverdrive':
        mod.bonusTCells += TCELL_BONUS_COUNT[idx];
        mod.tCellSpeedMult *= 1 + (TCELL_SPEED_PCT[idx] / 100) * ocMult;
        break;
      case 'lysisCascade':
        mod.lysisCascadePct = Math.max(
          mod.lysisCascadePct,
          Math.min(1.2, (LYSIS_CASCADE_PCT[idx] / 100) * ocMult),
        );
        break;
      case 'symbioticShield':
        mod.symbioticShieldPct = Math.max(
          mod.symbioticShieldPct,
          Math.min(0.9, (SYMBIOTIC_SHIELD_PCT[idx] / 100) * ocMult),
        );
        break;
      case 'cellularMitosis':
        mod.mitosisRevivePct = Math.max(
          mod.mitosisRevivePct,
          Math.min(1, (MITOSIS_REVIVE_PCT[idx] / 100) * ocMult),
        );
        break;
      case 'phageHijack':
        mod.phageHijackChance = Math.max(
          mod.phageHijackChance,
          Math.min(0.45, (PHAGE_HIJACK_CHANCE_PCT[idx] / 100) * ocMult),
        );
        mod.phageHijackDmgMult = Math.max(
          mod.phageHijackDmgMult,
          PHAGE_HIJACK_DMG_MULT[idx] * ocMult,
        );
        break;
      case 'phagocyticOverfill':
        mod.overfillShieldCapPct = Math.max(
          mod.overfillShieldCapPct,
          Math.min(0.95, (OVERFILL_SHIELD_CAP_PCT[idx] / 100) * ocMult),
        );
        break;
      case 'catalyticPulse':
        mod.catalyticCdShaveSec = Math.max(
          mod.catalyticCdShaveSec,
          CATALYTIC_CD_SHAVE_SEC[idx] * ocMult,
        );
        break;
      case 'osmoticAdrenaline':
        mod.osmoticMaxFireRateBonus = Math.max(
          mod.osmoticMaxFireRateBonus,
          (OSMOTIC_MAX_FIRE_RATE_PCT[idx] / 100) * ocMult,
        );
        break;
    }
  }
  return mod;
}

const STRAIN_PLASMID_MULTS: readonly number[] = [1, 2.2, 4.0, 7.0, 12.0];

export function getBossPlasmidReward(wave: number, strainId: number): number {
  const sIdx = Number.isFinite(strainId) ? Math.max(0, Math.min(4, Math.floor(strainId) - 1)) : 0;
  const waveBase = 2 + Math.floor(Math.max(10, wave) / 10) * 1.25;
  return Math.max(1, Math.round(waveBase * STRAIN_PLASMID_MULTS[sIdx]));
}

export function getMilestonePlasmidReward(strainId: number, milestoneWave: number): number {
  if (milestoneWave !== 50 && milestoneWave !== 100 && milestoneWave !== 150) {
    return 0;
  }
  const sIdx = Number.isFinite(strainId) ? Math.max(0, Math.min(4, Math.floor(strainId) - 1)) : 0;
  const base = milestoneWave === 50 ? 15 : milestoneWave === 100 ? 35 : 65;
  return Math.round(base * STRAIN_PLASMID_MULTS[sIdx]);
}

export function getMilestoneDnaReward(
  strainId: number,
  milestoneWave: number = DNA_MILESTONE_WAVE,
): number {
  if (milestoneWave !== DNA_MILESTONE_WAVE) return 0;
  const sIdx = Number.isFinite(strainId) ? Math.max(0, Math.min(4, Math.floor(strainId) - 1)) : 0;
  return MILESTONE_DNA_REWARDS[sIdx];
}

export function getStrainMilestones(strainId: number): StrainMilestoneDef[] {
  const sId = Number.isFinite(strainId) ? Math.max(1, Math.min(5, Math.floor(strainId))) : 1;
  const w50: StrainMilestoneDef = {
    wave: 50,
    rewardType: 'plasmids',
    amount: getMilestonePlasmidReward(sId, 50),
    ...(sId === 2 ? { unlocksMutagenBay: true } : {}),
  };
  const w100: StrainMilestoneDef = {
    wave: 100,
    rewardType: 'plasmids',
    amount: getMilestonePlasmidReward(sId, 100),
    ...(sId < 5 ? { unlocksStrain: sId + 1 } : {}),
    ...(sId === 1 ? { unlocksMutagenBay: true } : {}),
  };
  return [
    {
      wave: 25,
      rewardType: 'dna',
      amount: getMilestoneDnaReward(sId, 25),
    },
    w50,
    w100,
    {
      wave: 150,
      rewardType: 'plasmids',
      amount: getMilestonePlasmidReward(sId, 150),
    },
  ];
}

export function createDefaultMutagenPresets(): MutagenPreset[] {
  return MUTAGEN_PRESET_NAMES.map((name) => ({ name, mutagens: [] }));
}

export function sanitizePresetMutagens(
  raw: unknown,
  copiesMap?: Partial<Record<MutagenId, number>>,
  maxSlots: number = MUTAGEN_MAX_SLOTS,
): MutagenId[] {
  if (!Array.isArray(raw)) return [];
  const cap =
    typeof maxSlots === 'number' && Number.isFinite(maxSlots)
      ? Math.max(0, Math.min(MUTAGEN_MAX_SLOTS, Math.floor(maxSlots)))
      : 0;
  if (cap === 0) return [];

  const out: MutagenId[] = [];
  for (const entry of raw) {
    if (typeof entry !== 'string' || !VALID_MUTAGEN_IDS.has(entry)) continue;
    const id = entry as MutagenId;
    if (out.includes(id)) continue;
    if (copiesMap) {
      const rawCopies = Object.prototype.hasOwnProperty.call(copiesMap, id) ? copiesMap[id] : 0;
      const copies =
        typeof rawCopies === 'number' && Number.isFinite(rawCopies) ? rawCopies : 0;
      if (getMutagenLevel(copies) < 1) continue;
    }
    out.push(id);
    if (out.length >= cap) break;
  }
  return out;
}

export function applyMutagenPreset(
  save: Pick<SaveData, 'mutagenPresets' | 'mutagenCopies' | 'mutagenSlotsUnlocked' | 'equippedMutagens'>,
  presetIndex: number,
): MutagenId[] {
  if (
    typeof presetIndex !== 'number' ||
    !Number.isInteger(presetIndex) ||
    presetIndex < 0 ||
    presetIndex >= save.mutagenPresets.length
  ) {
    return [...save.equippedMutagens];
  }
  const preset = save.mutagenPresets[presetIndex];
  const next = sanitizePresetMutagens(
    preset?.mutagens,
    save.mutagenCopies,
    save.mutagenSlotsUnlocked,
  );
  save.equippedMutagens = next;
  return [...next];
}
