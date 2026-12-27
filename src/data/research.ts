import type {
  ResearchDefinition,
  ResearchId,
  ResponseDefinition,
  ResponseId,
} from './types';

export const RESEARCH_DEFINITIONS: readonly ResearchDefinition[] = [
  {
    id: 'acceleratedCulture',
    name: 'Accelerated Culture',
    shortDesc: 'Unlocks higher maximum Game Speed multipliers during runs.',
    maxLevel: 2,
    baseCostDna: 110,
    growth: 2.8,
    effectLabel: (lvl) => `Max Speed: ${Math.min(6, 4 + lvl)}x`,
  },
  {
    id: 'primedCytoplasm',
    name: 'Primed Cytoplasm',
    shortDesc: 'Begin every run with bonus synthesized ATP.',
    maxLevel: 10,
    baseCostDna: 40,
    growth: 1.55,
    effectLabel: (lvl) => `Start ATP: +${lvl * 40}`,
  },
  {
    id: 'cytoskeletalFlux',
    name: 'Cytoskeletal Flux',
    shortDesc: 'Increases Orbiting T-Cell angular rotation velocity.',
    maxLevel: 8,
    baseCostDna: 55,
    growth: 1.6,
    effectLabel: (lvl) => `Orbit Speed: ${(1.55 + lvl * 0.28).toFixed(2)} rad/s`,
  },
  {
    id: 'helixAmplification',
    name: 'Helix Amplification',
    shortDesc: 'Global permanent multiplier to all DNA extracted.',
    maxLevel: 15,
    baseCostDna: 80,
    growth: 1.68,
    effectLabel: (lvl) => `Global DNA: ×${(1 + lvl * 0.15).toFixed(2)}`,
  },
  {
    id: 'adaptiveTargeting',
    name: 'Adaptive Targeting',
    shortDesc: 'Lv 1: Priority cycling (Closest/Tough/Fast/Boss). Lv 2: Custom top-3 Target Priority Matrix.',
    maxLevel: 2,
    baseCostDna: 65,
    growth: 2.35,
    effectLabel: (lvl) =>
      lvl >= 2 ? 'Matrix Unlocked' : lvl === 1 ? 'Priority Cycling' : 'Closest Only',
  },
  {
    id: 'membraneReinforcement',
    name: 'Membrane Reinforcement',
    shortDesc: 'Raises maximum Lipid Barrier % cap up to 85%.',
    maxLevel: 5,
    baseCostDna: 90,
    growth: 1.85,
    effectLabel: (lvl) => `Barrier Cap: ${Math.min(85, 65 + lvl * 4)}%`,
  },
  {
    id: 'evolutionAutopick',
    name: 'Adaptive Autopilot',
    shortDesc: 'Automatically picks an Adaptive Evolution perk when enabled during idle runs.',
    maxLevel: 1,
    baseCostDna: 180,
    growth: 1,
    effectLabel: (lvl) => (lvl >= 1 ? 'Auto-Pick Unlocked' : 'Manual Drafts'),
  },
  {
    id: 'autonomicReflex',
    name: 'Autonomic Reflex',
    shortDesc: 'Pin in-run Adaptations to auto-buy with surplus ATP; Lv 3 unlocks category auto-buy.',
    maxLevel: 3,
    baseCostDna: 95,
    growth: 2.15,
    effectLabel: (lvl) => {
      if (lvl <= 0) return 'Locked (0 Pins)';
      if (lvl >= 3) return '3 Pins + Category Auto';
      return `${lvl} Pinned Stat${lvl > 1 ? 's' : ''}`;
    },
  },
  {
    id: 'offlineIncubator',
    name: 'Incubator Synthesis',
    shortDesc: 'Increases offline idle DNA yield rate and maximum away duration cap.',
    maxLevel: 5,
    baseCostDna: 75,
    growth: 1.9,
    effectLabel: (lvl) => `Offline: ${20 + lvl * 5}% · Cap ${(4 + lvl * 1.5).toFixed(1)}h`,
  },
  {
    id: 'autoReInoculate',
    name: 'Auto-Re-Inoculate',
    shortDesc: 'Automatically restart the current Strain after a 5s cancelable countdown on breach.',
    maxLevel: 1,
    baseCostDna: 160,
    growth: 1,
    effectLabel: (lvl) => (lvl >= 1 ? 'Auto-Restart Unlocked' : 'Manual Restart'),
  },
];

export const RESEARCH_MAP: Record<ResearchId, ResearchDefinition> = Object.fromEntries(
  RESEARCH_DEFINITIONS.map((r) => [r.id, r]),
) as Record<ResearchId, ResearchDefinition>;

export const RESPONSE_DEFINITIONS: readonly ResponseDefinition[] = [
  {
    id: 'feverPulse',
    name: 'Fever Pulse',
    shortLabel: 'FEV',
    shortDesc: 'Emits a thermal AoE shockwave ring that scorches nearby pathogens with burn DoT.',
    unlockCostDna: 75,
    maxLevel: 10,
    upgradeBaseCostDna: 55,
    upgradeGrowth: 1.65,
    baseCooldown: 24,
    cooldownPerLevel: 1.5,
    duration: 4.5,
    accentHex: '#ff8a5c',
    effectLabel: (lvl) => {
      const cd = Math.max(8, 24 - (lvl - 1) * 1.5);
      const mult = (2.6 + (lvl - 1) * 0.75).toFixed(1);
      return `CD ${cd.toFixed(1)}s · ${mult}x Blast`;
    },
  },
  {
    id: 'cytokineStorm',
    name: 'Cytokine Storm',
    shortLabel: 'CYT',
    shortDesc: 'Arcs bioelectric chains across nearby pathogens, dealing damage and slowing them.',
    unlockCostDna: 95,
    maxLevel: 10,
    upgradeBaseCostDna: 65,
    upgradeGrowth: 1.68,
    baseCooldown: 28,
    cooldownPerLevel: 1.8,
    duration: 3.5,
    accentHex: '#6ee7ff',
    effectLabel: (lvl) => {
      const cd = Math.max(8, 28 - (lvl - 1) * 1.8);
      const targets = Math.min(12, 4 + lvl);
      return `CD ${cd.toFixed(1)}s · ${targets} Arcs`;
    },
  },
  {
    id: 'adrenalineSurge',
    name: 'Adrenaline Surge',
    shortLabel: 'ADR',
    shortDesc: 'Temporarily boosts Secretion Rate (+55%), ATP/Kill (+50%), and DNA/Kill (+40%).',
    unlockCostDna: 120,
    maxLevel: 10,
    upgradeBaseCostDna: 75,
    upgradeGrowth: 1.72,
    baseCooldown: 34,
    cooldownPerLevel: 2.0,
    duration: 6.5,
    accentHex: '#f5c249',
    effectLabel: (lvl) => {
      const cd = Math.max(10, 34 - (lvl - 1) * 2.0);
      const dur = (6.5 + (lvl - 1) * 0.6).toFixed(1);
      return `CD ${cd.toFixed(1)}s · ${dur}s Surge`;
    },
  },
];

export const RESPONSE_MAP: Record<ResponseId, ResponseDefinition> = Object.fromEntries(
  RESPONSE_DEFINITIONS.map((r) => [r.id, r]),
) as Record<ResponseId, ResponseDefinition>;

export function getResearchCost(def: ResearchDefinition, currentLevel: number): number {
  return Math.round(def.baseCostDna * Math.pow(def.growth, currentLevel));
}

export function getResponseCost(def: ResponseDefinition, currentLevel: number): number {
  if (currentLevel <= 0) return def.unlockCostDna;
  return Math.round(def.upgradeBaseCostDna * Math.pow(def.upgradeGrowth, currentLevel - 1));
}

export function getResponseCooldown(def: ResponseDefinition, level: number): number {
  const minCd = def.id === 'adrenalineSurge' ? 10 : 8;
  return Math.max(minCd, def.baseCooldown - Math.max(0, level - 1) * def.cooldownPerLevel);
}
