import type {
  BuyMultiplier,
  SaveData,
  StatCategory,
  StatDefinition,
  StatId,
  TraitDefinition,
  TraitId,
} from './types';

export const CRISPR_UNLOCK_WAVE = 50;
export const CRISPR_RESPEC_PLASMID_COST = 10;

export const TRAIT_DEFINITIONS: readonly TraitDefinition[] = [
  {
    id: 'knockback',
    category: 'antibodies',
    name: 'Repulsion Wave',
    shortDesc: 'Unlocks knockback chance & impulse force against non-boss pathogens.',
    unlockCostDna: 35,
    stats: ['knockbackChance', 'knockbackForce'],
  },
  {
    id: 'multishot',
    category: 'antibodies',
    name: 'Split-Release',
    shortDesc: 'Chance to emit simultaneous antibody bolts at multiple targets.',
    unlockCostDna: 75,
    stats: ['multishotChance', 'multishotTargets'],
  },
  {
    id: 'bounce',
    category: 'antibodies',
    name: 'Chain-Bind',
    shortDesc: 'Antibodies leap to nearby pathogens after impact with luminous tethers.',
    unlockCostDna: 95,
    stats: ['bounceChance', 'bounceCount'],
  },
  {
    id: 'antigenSpikes',
    category: 'membrane',
    name: 'Antigen Spikes',
    shortDesc: 'Reflect % of attacker max HP back on contact (50% vs Superbug).',
    unlockCostDna: 45,
    stats: ['antigenSpikes'],
  },
  {
    id: 'phagocytosis',
    category: 'membrane',
    name: 'Phagocytosis',
    shortDesc: 'Antibody hits restore Membrane Integrity based on damage dealt.',
    unlockCostDna: 60,
    stats: ['phagocytosis'],
  },
  {
    id: 'orbitingTCells',
    category: 'membrane',
    name: 'Orbiting T-Cells',
    shortDesc: 'Killer lymphocytes orbit the core and lyse non-boss microbes on contact.',
    unlockCostDna: 140,
    stats: ['orbitingTCells'],
  },
  {
    id: 'spontaneous',
    category: 'metabolism',
    name: 'Spontaneous Adaptations',
    shortDesc: 'Chance each wave for a free live Adaptation level in each category.',
    unlockCostDna: 110,
    stats: ['spontaneousAntibodies', 'spontaneousMembrane', 'spontaneousMetabolism'],
  },
];

export const TRAIT_MAP: Record<TraitId, TraitDefinition> = Object.fromEntries(
  TRAIT_DEFINITIONS.map((t) => [t.id, t]),
) as Record<TraitId, TraitDefinition>;

export const STAT_DEFINITIONS: readonly StatDefinition[] = [
  // ===================== ANTIBODIES (11) =====================
  {
    id: 'cytotoxicity',
    category: 'antibodies',
    name: 'Cytotoxicity',
    shortDesc: 'Attack Damage',
    maxLevel: 999,
    baseValue: 8.5,
    valuePerLevel: 2.5,
    valueCurve: 'compound',
    compoundFactor: 1.042,
    unit: 'flat',
    atpBaseCost: 16,
    atpGrowth: 1.28,
    dnaBaseCost: 14,
    dnaGrowth: 1.44,
  },
  {
    id: 'secretionRate',
    category: 'antibodies',
    name: 'Secretion Rate',
    shortDesc: 'Attack Speed',
    maxLevel: 80,
    baseValue: 1.15,
    valuePerLevel: 0.1,
    unit: 'rate',
    atpBaseCost: 22,
    atpGrowth: 1.34,
    dnaBaseCost: 18,
    dnaGrowth: 1.48,
  },
  {
    id: 'critChance',
    category: 'antibodies',
    name: 'Crit Chance',
    shortDesc: 'Critical Hit Chance',
    maxLevel: 70,
    baseValue: 3,
    valuePerLevel: 1.0,
    unit: 'percent',
    atpBaseCost: 26,
    atpGrowth: 1.34,
    dnaBaseCost: 20,
    dnaGrowth: 1.48,
  },
  {
    id: 'critMultiplier',
    category: 'antibodies',
    name: 'Crit Multiplier',
    shortDesc: 'Critical Hit Damage',
    maxLevel: 120,
    baseValue: 1.5,
    valuePerLevel: 0.1,
    unit: 'mult',
    atpBaseCost: 26,
    atpGrowth: 1.32,
    dnaBaseCost: 20,
    dnaGrowth: 1.46,
  },
  {
    id: 'detectionRange',
    category: 'antibodies',
    name: 'Detection Range',
    shortDesc: 'Targeting Range',
    maxLevel: 40,
    baseValue: 112,
    valuePerLevel: 2.4,
    unit: 'range',
    atpBaseCost: 24,
    atpGrowth: 1.38,
    dnaBaseCost: 22,
    dnaGrowth: 1.52,
  },
  {
    id: 'multishotChance',
    category: 'antibodies',
    name: 'Split-Release %',
    shortDesc: 'Multishot Chance',
    traitRequired: 'multishot',
    maxLevel: 60,
    baseValue: 12,
    valuePerLevel: 1.4,
    unit: 'percent',
    atpBaseCost: 36,
    atpGrowth: 1.32,
    dnaBaseCost: 26,
    dnaGrowth: 1.45,
  },
  {
    id: 'multishotTargets',
    category: 'antibodies',
    name: 'Split Targets',
    shortDesc: 'Multishot Targets',
    traitRequired: 'multishot',
    maxLevel: 5,
    baseValue: 2,
    valuePerLevel: 1,
    unit: 'int',
    atpBaseCost: 90,
    atpGrowth: 2.25,
    dnaBaseCost: 65,
    dnaGrowth: 2.4,
  },
  {
    id: 'bounceChance',
    category: 'antibodies',
    name: 'Chain-Bind %',
    shortDesc: 'Bounce Shot Chance',
    traitRequired: 'bounce',
    maxLevel: 60,
    baseValue: 15,
    valuePerLevel: 1.35,
    unit: 'percent',
    atpBaseCost: 42,
    atpGrowth: 1.33,
    dnaBaseCost: 30,
    dnaGrowth: 1.45,
  },
  {
    id: 'bounceCount',
    category: 'antibodies',
    name: 'Chain Bounces',
    shortDesc: 'Max Bounce Hops',
    traitRequired: 'bounce',
    maxLevel: 6,
    baseValue: 1,
    valuePerLevel: 1,
    unit: 'int',
    atpBaseCost: 95,
    atpGrowth: 2.15,
    dnaBaseCost: 70,
    dnaGrowth: 2.3,
  },
  {
    id: 'knockbackChance',
    category: 'antibodies',
    name: 'Repulsion %',
    shortDesc: 'Knockback Chance',
    traitRequired: 'knockback',
    maxLevel: 65,
    baseValue: 18,
    valuePerLevel: 1.25,
    unit: 'percent',
    atpBaseCost: 28,
    atpGrowth: 1.29,
    dnaBaseCost: 22,
    dnaGrowth: 1.42,
  },
  {
    id: 'knockbackForce',
    category: 'antibodies',
    name: 'Repulsion Force',
    shortDesc: 'Knockback Distance',
    traitRequired: 'knockback',
    maxLevel: 50,
    baseValue: 95,
    valuePerLevel: 6.5,
    unit: 'force',
    atpBaseCost: 30,
    atpGrowth: 1.3,
    dnaBaseCost: 24,
    dnaGrowth: 1.42,
  },

  // ===================== MEMBRANE (7) =====================
  {
    id: 'maxIntegrity',
    category: 'membrane',
    name: 'Max Integrity',
    shortDesc: 'Max Health (HP)',
    maxLevel: 999,
    baseValue: 90,
    valuePerLevel: 18,
    valueCurve: 'compound',
    compoundFactor: 1.042,
    unit: 'flat',
    atpBaseCost: 16,
    atpGrowth: 1.27,
    dnaBaseCost: 14,
    dnaGrowth: 1.43,
  },
  {
    id: 'cellularRegen',
    category: 'membrane',
    name: 'Cellular Regen',
    shortDesc: 'Health Regen / sec',
    maxLevel: 999,
    baseValue: 0,
    valuePerLevel: 0.65,
    valueCurve: 'compound',
    compoundFactor: 1.038,
    unit: 'rate',
    atpBaseCost: 22,
    atpGrowth: 1.3,
    dnaBaseCost: 18,
    dnaGrowth: 1.45,
  },
  {
    id: 'lipidBarrier',
    category: 'membrane',
    name: 'Lipid Barrier %',
    shortDesc: 'Damage Reduction %',
    maxLevel: 60,
    baseValue: 0,
    valuePerLevel: 0.9,
    unit: 'percent',
    atpBaseCost: 28,
    atpGrowth: 1.38,
    dnaBaseCost: 24,
    dnaGrowth: 1.5,
  },
  {
    id: 'thickenedWall',
    category: 'membrane',
    name: 'Thickened Wall',
    shortDesc: 'Flat Damage Block',
    maxLevel: 999,
    baseValue: 0,
    valuePerLevel: 0.85,
    valueCurve: 'compound',
    compoundFactor: 1.035,
    unit: 'flat',
    atpBaseCost: 24,
    atpGrowth: 1.32,
    dnaBaseCost: 20,
    dnaGrowth: 1.46,
  },
  {
    id: 'antigenSpikes',
    category: 'membrane',
    name: 'Antigen Spikes %',
    shortDesc: 'Contact Thorns % HP',
    traitRequired: 'antigenSpikes',
    maxLevel: 60,
    baseValue: 18,
    valuePerLevel: 2.2,
    unit: 'percent',
    atpBaseCost: 34,
    atpGrowth: 1.31,
    dnaBaseCost: 28,
    dnaGrowth: 1.44,
  },
  {
    id: 'phagocytosis',
    category: 'membrane',
    name: 'Phagocytosis %',
    shortDesc: 'Lifesteal % on Hit',
    traitRequired: 'phagocytosis',
    maxLevel: 50,
    baseValue: 1.5,
    valuePerLevel: 0.45,
    unit: 'percent',
    atpBaseCost: 38,
    atpGrowth: 1.34,
    dnaBaseCost: 30,
    dnaGrowth: 1.46,
  },
  {
    id: 'orbitingTCells',
    category: 'membrane',
    name: 'Orbiting T-Cells',
    shortDesc: 'Killer Orbs (Non-Boss)',
    traitRequired: 'orbitingTCells',
    maxLevel: 3,
    baseValue: 1,
    valuePerLevel: 1,
    unit: 'int',
    atpBaseCost: 185,
    atpGrowth: 2.9,
    dnaBaseCost: 130,
    dnaGrowth: 2.8,
  },

  // ===================== METABOLISM (7) =====================
  {
    id: 'atpPerKillBonus',
    category: 'metabolism',
    name: 'ATP / Kill Bonus',
    shortDesc: 'Bonus ATP / Kill',
    maxLevel: 99,
    baseValue: 0,
    valuePerLevel: 8,
    unit: 'percent',
    atpBaseCost: 26,
    atpGrowth: 1.36,
    dnaBaseCost: 22,
    dnaGrowth: 1.5,
  },
  {
    id: 'atpPerWave',
    category: 'metabolism',
    name: 'ATP / Wave',
    shortDesc: 'Bonus ATP / Wave',
    maxLevel: 150,
    baseValue: 0,
    valuePerLevel: 5,
    valueCurve: 'compound',
    compoundFactor: 1.03,
    unit: 'perWave',
    atpBaseCost: 28,
    atpGrowth: 1.35,
    dnaBaseCost: 24,
    dnaGrowth: 1.48,
  },
  {
    id: 'dnaPerKillBonus',
    category: 'metabolism',
    name: 'DNA / Kill Bonus',
    shortDesc: 'Bonus DNA / Kill',
    maxLevel: 80,
    baseValue: 0,
    valuePerLevel: 7,
    unit: 'percent',
    atpBaseCost: 36,
    atpGrowth: 1.4,
    dnaBaseCost: 28,
    dnaGrowth: 1.54,
  },
  {
    id: 'dnaPerWave',
    category: 'metabolism',
    name: 'DNA / Wave',
    shortDesc: 'Bonus DNA / Wave',
    maxLevel: 120,
    baseValue: 0,
    valuePerLevel: 0.9,
    valueCurve: 'compound',
    compoundFactor: 1.028,
    unit: 'perWave',
    atpBaseCost: 42,
    atpGrowth: 1.4,
    dnaBaseCost: 30,
    dnaGrowth: 1.52,
  },
  {
    id: 'spontaneousAntibodies',
    category: 'metabolism',
    name: 'Spont. Antibodies',
    shortDesc: 'Free Attack Lv / Wave',
    traitRequired: 'spontaneous',
    maxLevel: 50,
    baseValue: 5,
    valuePerLevel: 1.4,
    unit: 'percent',
    atpBaseCost: 46,
    atpGrowth: 1.35,
    dnaBaseCost: 34,
    dnaGrowth: 1.48,
  },
  {
    id: 'spontaneousMembrane',
    category: 'metabolism',
    name: 'Spont. Membrane',
    shortDesc: 'Free Defense Lv / Wave',
    traitRequired: 'spontaneous',
    maxLevel: 50,
    baseValue: 5,
    valuePerLevel: 1.4,
    unit: 'percent',
    atpBaseCost: 46,
    atpGrowth: 1.35,
    dnaBaseCost: 34,
    dnaGrowth: 1.48,
  },
  {
    id: 'spontaneousMetabolism',
    category: 'metabolism',
    name: 'Spont. Metabolism',
    shortDesc: 'Free Utility Lv / Wave',
    traitRequired: 'spontaneous',
    maxLevel: 50,
    baseValue: 5,
    valuePerLevel: 1.4,
    unit: 'percent',
    atpBaseCost: 46,
    atpGrowth: 1.35,
    dnaBaseCost: 34,
    dnaGrowth: 1.48,
  },
];

export const STAT_MAP: Record<StatId, StatDefinition> = Object.fromEntries(
  STAT_DEFINITIONS.map((d) => [d.id, d]),
) as Record<StatId, StatDefinition>;

export const STATS_BY_CATEGORY: Record<StatCategory, StatDefinition[]> = {
  antibodies: STAT_DEFINITIONS.filter((d) => d.category === 'antibodies'),
  membrane: STAT_DEFINITIONS.filter((d) => d.category === 'membrane'),
  metabolism: STAT_DEFINITIONS.filter((d) => d.category === 'metabolism'),
};

export function evaluateStatValue(def: StatDefinition, totalLevel: number): number {
  const lvl = Math.max(0, Math.min(totalLevel, def.maxLevel));
  if (def.valueCurve === 'compound' && def.compoundFactor) {
    return (def.baseValue + def.valuePerLevel * lvl) * Math.pow(def.compoundFactor, lvl);
  }
  return def.baseValue + def.valuePerLevel * lvl;
}

export function getSingleCost(
  def: StatDefinition,
  currentLevel: number,
  currency: 'atp' | 'dna',
): number {
  const base = currency === 'atp' ? def.atpBaseCost : def.dnaBaseCost;
  const growth = currency === 'atp' ? def.atpGrowth : def.dnaGrowth;
  return Math.max(1, Math.round(base * Math.pow(growth, currentLevel)));
}

export interface BulkPurchaseInfo {
  count: number;
  totalCost: number;
  canAfford: boolean;
  isMaxed: boolean;
  nextTotalLevel: number;
}

export function computeBulkPurchase(
  def: StatDefinition,
  currentTotalLevel: number,
  costLevelIndex: number,
  availableCurrency: number,
  multiplier: BuyMultiplier,
  currency: 'atp' | 'dna',
): BulkPurchaseInfo {
  const remaining = Math.max(0, def.maxLevel - currentTotalLevel);
  if (remaining <= 0) {
    return {
      count: 0,
      totalCost: 0,
      canAfford: false,
      isMaxed: true,
      nextTotalLevel: def.maxLevel,
    };
  }

  if (multiplier === 'MAX') {
    let count = 0;
    let totalCost = 0;
    const cap = Math.min(remaining, 100);
    while (count < cap) {
      const stepCost = getSingleCost(def, costLevelIndex + count, currency);
      if (totalCost + stepCost <= availableCurrency) {
        totalCost += stepCost;
        count++;
      } else {
        break;
      }
    }
    if (count === 0) {
      const oneCost = getSingleCost(def, costLevelIndex, currency);
      return {
        count: 1,
        totalCost: oneCost,
        canAfford: false,
        isMaxed: false,
        nextTotalLevel: currentTotalLevel + 1,
      };
    }
    return {
      count,
      totalCost,
      canAfford: true,
      isMaxed: false,
      nextTotalLevel: currentTotalLevel + count,
    };
  }

  const targetCount = Math.min(multiplier, remaining);
  let totalCost = 0;
  for (let i = 0; i < targetCount; i++) {
    totalCost += getSingleCost(def, costLevelIndex + i, currency);
  }
  return {
    count: targetCount,
    totalCost,
    canAfford: availableCurrency >= totalCost,
    isMaxed: false,
    nextTotalLevel: currentTotalLevel + targetCount,
  };
}

export function isStatUnlocked(
  def: StatDefinition,
  unlockedTraits: Partial<Record<TraitId, boolean>>,
): boolean {
  if (!def.traitRequired) return true;
  return Boolean(unlockedTraits[def.traitRequired]);
}

export function computeStatSpentDna(id: StatId, level: number): number {
  if (!Object.prototype.hasOwnProperty.call(STAT_MAP, id)) return 0;
  if (typeof level !== 'number' || !Number.isFinite(level) || level <= 0) return 0;
  const def = STAT_MAP[id];
  const clampedLevel = Math.min(def.maxLevel, Math.floor(level));
  let total = 0;
  for (let i = 0; i < clampedLevel; i++) {
    total += getSingleCost(def, i, 'dna');
  }
  return total;
}

export function computeTotalGenomeSpentDna(
  genomeLevels: Partial<Record<StatId, number>>,
): number {
  if (!genomeLevels || typeof genomeLevels !== 'object') return 0;
  let total = 0;
  for (const def of STAT_DEFINITIONS) {
    if (!Object.prototype.hasOwnProperty.call(genomeLevels, def.id)) continue;
    const lvl = genomeLevels[def.id];
    if (typeof lvl === 'number') {
      total += computeStatSpentDna(def.id, lvl);
    }
  }
  return total;
}

const VALID_STRAIN_KEYS = ['1', '2', '3', '4', '5'] as const;

export function isCrisprUnlocked(
  save: Pick<SaveData, 'highestWaveByStrain' | 'mutagenBayUnlocked'>,
): boolean {
  if (!save || typeof save !== 'object') return false;
  if (save.mutagenBayUnlocked === true) return true;
  const hw = save.highestWaveByStrain;
  if (!hw || typeof hw !== 'object' || Array.isArray(hw)) return false;
  for (const key of VALID_STRAIN_KEYS) {
    if (!Object.prototype.hasOwnProperty.call(hw, key)) continue;
    const wave = hw[key];
    if (typeof wave === 'number' && Number.isFinite(wave) && wave >= CRISPR_UNLOCK_WAVE) {
      return true;
    }
  }
  return false;
}
