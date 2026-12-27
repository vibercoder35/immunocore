import type {
  CombatTelemetrySnapshot,
  DamageSource,
  PathogenBaseConfig,
  PathogenCodexMeta,
  PathogenType,
  StrainConfig,
} from './types';

export const WAVE_SPAWN_DURATION = 20;
export const WAVE_LULL_DURATION = 4;
export const WAVE_TOTAL_DURATION = WAVE_SPAWN_DURATION + WAVE_LULL_DURATION;
export const STRAIN_UNLOCK_WAVE = 100;

export const BIOFILM_AURA_RADIUS = 74;
export const BIOFILM_AURA_DR = 0.38;
export const PHAGE_LATCH_SLOW_PER_STACK = 0.12;
export const PHAGE_LATCH_MAX_SLOW = 0.45;

export const PATHOGEN_TYPES: readonly PathogenType[] = [
  'bacillus',
  'virus',
  'spore',
  'amoeba',
  'coccus',
  'biofilm',
  'phage',
  'superbug',
] as const;

export const DAMAGE_SOURCES: readonly DamageSource[] = [
  'antibody',
  'crit',
  'chainBind',
  'lysisCascade',
  'tCell',
  'antigenSpikes',
  'immuneResponse',
] as const;

export function createEmptyTelemetrySnapshot(): CombatTelemetrySnapshot {
  return {
    damageDealt: {
      antibody: 0,
      crit: 0,
      chainBind: 0,
      lysisCascade: 0,
      tCell: 0,
      antigenSpikes: 0,
      immuneResponse: 0,
    },
    damageTakenByPathogen: {
      bacillus: 0,
      virus: 0,
      spore: 0,
      amoeba: 0,
      coccus: 0,
      biofilm: 0,
      phage: 0,
      superbug: 0,
    },
    killsByPathogen: {
      bacillus: 0,
      virus: 0,
      spore: 0,
      amoeba: 0,
      coccus: 0,
      biofilm: 0,
      phage: 0,
      superbug: 0,
    },
  };
}

export const STRAINS: readonly StrainConfig[] = [
  {
    id: 1,
    name: 'Strain I · Mild Flora',
    subtitle: 'Baseline culture',
    hpMult: 1,
    dmgMult: 1,
    dnaMult: 1,
    atpMult: 1,
    unlockWaveRequired: 0,
    tintHex: '#38e8d6',
    environment: {
      name: 'Neutral Culture',
      description: 'Standard laboratory growth medium with baseline pathogen behavior.',
    },
  },
  {
    id: 2,
    name: 'Strain II · Resistant Biofilm',
    subtitle: 'Reinforced envelopes',
    hpMult: 3.8,
    dmgMult: 2.6,
    dnaMult: 2.2,
    atpMult: 1.35,
    unlockWaveRequired: STRAIN_UNLOCK_WAVE,
    tintHex: '#7ed957',
    environment: {
      name: 'Calcified Agar',
      description:
        'Armored Spores emerge from Wave 2 at higher density; Chaperone Biofilms appear earlier.',
      minWaveOverrides: { spore: 2, biofilm: 18 },
      weightMults: { spore: 1.55, biofilm: 1.3 },
    },
  },
  {
    id: 3,
    name: 'Strain III · Virulent Mutation',
    subtitle: 'Aggressive replication',
    hpMult: 14.5,
    dmgMult: 6.8,
    dnaMult: 4.8,
    atpMult: 1.85,
    unlockWaveRequired: STRAIN_UNLOCK_WAVE,
    tintHex: '#f5c249',
    environment: {
      name: 'Hyper-Virulent Broth',
      description:
        'Viruses move +18% faster and surge in viral swarm bursts from Wave 6; Mitotic daughters accelerate.',
      speedMultByType: { virus: 1.18 },
      weightMults: { virus: 1.45, coccus: 1.25 },
      daughterSpeedMult: 1.15,
      viralBurstWaveMin: 6,
      viralBurstCount: 4,
    },
  },
  {
    id: 4,
    name: 'Strain IV · Hyper-Pathogen',
    subtitle: 'Extreme host stress',
    hpMult: 55,
    dmgMult: 18,
    dnaMult: 10.5,
    atpMult: 2.5,
    unlockWaveRequired: STRAIN_UNLOCK_WAVE,
    tintHex: '#ff8a5c',
    environment: {
      name: 'Acidic Matrix',
      description:
        'Toxin Amoebas emerge from Wave 4 in dense packs alongside earlier Parasitic Phages.',
      minWaveOverrides: { amoeba: 4, phage: 24 },
      weightMults: { amoeba: 1.75, phage: 1.35 },
    },
  },
  {
    id: 5,
    name: 'Strain V · Apex Pandemic',
    subtitle: 'Terminal biofilm load',
    hpMult: 220,
    dmgMult: 48,
    dnaMult: 24,
    atpMult: 3.5,
    unlockWaveRequired: STRAIN_UNLOCK_WAVE,
    tintHex: '#ff4769',
    environment: {
      name: 'Apex Biohazard',
      description:
        'All specialist microbes emerge early and Superbugs trigger dual-phase Apex Combos at 50% HP.',
      minWaveOverrides: { spore: 2, amoeba: 4, coccus: 10, biofilm: 16, phage: 20 },
      weightMults: { spore: 1.3, amoeba: 1.35, coccus: 1.35, biofilm: 1.4, phage: 1.4 },
      speedMultByType: { virus: 1.12, phage: 1.12 },
      daughterSpeedMult: 1.2,
      viralBurstWaveMin: 8,
      viralBurstCount: 5,
      bossApexCombo: true,
    },
  },
];

export const PATHOGEN_CONFIGS: Record<PathogenType, PathogenBaseConfig> = {
  bacillus: {
    type: 'bacillus',
    name: 'Bacillus',
    minWave: 1,
    hpMult: 1.0,
    dmgMult: 1.0,
    speed: 38,
    radius: 10,
    atpMult: 1.0,
    dnaMult: 1.0,
    weight: 55,
    attackCooldown: 1.15,
  },
  virus: {
    type: 'virus',
    name: 'Virus',
    minWave: 2,
    hpMult: 0.55,
    dmgMult: 0.85,
    speed: 70,
    radius: 7.5,
    atpMult: 1.2,
    dnaMult: 1.3,
    weight: 30,
    attackCooldown: 0.85,
  },
  spore: {
    type: 'spore',
    name: 'Armored Spore',
    minWave: 4,
    hpMult: 3.2,
    dmgMult: 1.6,
    speed: 24,
    radius: 15,
    atpMult: 2.8,
    dnaMult: 2.5,
    weight: 16,
    attackCooldown: 1.5,
  },
  amoeba: {
    type: 'amoeba',
    name: 'Toxin Amoeba',
    minWave: 7,
    hpMult: 1.4,
    dmgMult: 1.1,
    speed: 30,
    radius: 12,
    atpMult: 2.2,
    dnaMult: 2.2,
    weight: 13,
    attackCooldown: 2.6,
  },
  coccus: {
    type: 'coccus',
    name: 'Mitotic Coccus',
    minWave: 15,
    hpMult: 1.55,
    dmgMult: 0.95,
    speed: 44,
    radius: 11.5,
    atpMult: 1.8,
    dnaMult: 1.85,
    weight: 14,
    attackCooldown: 1.05,
  },
  biofilm: {
    type: 'biofilm',
    name: 'Chaperone Biofilm',
    minWave: 25,
    hpMult: 3.6,
    dmgMult: 1.15,
    speed: 22,
    radius: 15.5,
    atpMult: 3.0,
    dnaMult: 3.2,
    weight: 10,
    attackCooldown: 1.45,
  },
  phage: {
    type: 'phage',
    name: 'Parasitic Phage',
    minWave: 35,
    hpMult: 1.85,
    dmgMult: 0.75,
    speed: 52,
    radius: 10.5,
    atpMult: 2.6,
    dnaMult: 2.8,
    weight: 10,
    attackCooldown: 1.1,
  },
  superbug: {
    type: 'superbug',
    name: 'Superbug',
    minWave: 10,
    hpMult: 14,
    dmgMult: 2.2,
    speed: 17,
    radius: 26,
    atpMult: 12,
    dnaMult: 15,
    weight: 0,
    attackCooldown: 1.25,
  },
};

export const PATHOGEN_CODEX_META: Record<PathogenType, PathogenCodexMeta> = {
  bacillus: {
    type: 'bacillus',
    name: 'Bacillus',
    role: 'Baseline Striker',
    accentHex: '#b8e986',
    minWave: PATHOGEN_CONFIGS.bacillus.minWave,
    summary: 'Flagellated rod bacterium advancing steadily toward the Immune Core.',
    specialRules: ['Standard melee contact attacker with balanced integrity and speed.'],
    counterplay: 'Scale Cytotoxicity and Secretion Rate to clear early waves cleanly.',
  },
  virus: {
    type: 'virus',
    name: 'Virus',
    role: 'Rapid Swarmer',
    accentHex: '#ff785a',
    minWave: PATHOGEN_CONFIGS.virus.minWave,
    summary: 'High-velocity hexagonal virion that slips past slow targeting cadence.',
    specialRules: [
      'Low HP but high movement speed and rapid contact attack cadence.',
      'Appears in amplified speed bursts on Strain III and Strain V.',
    ],
    counterplay: 'Use Cryo-Viscosity, Split-Release multishot, or Orbiting T-Cells.',
  },
  spore: {
    type: 'spore',
    name: 'Armored Spore',
    role: 'Heavy Vanguard',
    accentHex: '#d9b46c',
    minWave: PATHOGEN_CONFIGS.spore.minWave,
    summary: 'Thick-walled chitin spore engineered to absorb sustained antibody fire.',
    specialRules: [
      '3.2× base HP and heavy contact damage, moving slowly toward the membrane.',
      'Emerges early at Wave 2 on Strain II and Strain V.',
    ],
    counterplay: 'Build Crit Chance/Multiplier, Orbiting T-Cells, or Antigen Spikes.',
  },
  amoeba: {
    type: 'amoeba',
    name: 'Toxin Amoeba',
    role: 'Ranged Artillery',
    accentHex: '#a3f745',
    minWave: PATHOGEN_CONFIGS.amoeba.minWave,
    summary: 'Pseudopod predator that halts at mid-range to launch corrosive acid vesicles.',
    specialRules: [
      'Halts at 106u range and fires ranged acid vesicles instead of closing to melee.',
      'Does not trigger melee Antigen Spikes from afar.',
    ],
    counterplay: 'Extend Detection Range past 112u and leverage Lipid Barrier + Phagocytosis.',
  },
  coccus: {
    type: 'coccus',
    name: 'Mitotic Coccus',
    role: 'Fission Splitter',
    accentHex: '#f5c249',
    minWave: PATHOGEN_CONFIGS.coccus.minWave,
    summary: 'Dividing diplococcus that ruptures into twin fast daughter cells upon normal lysis.',
    specialRules: [
      'Splits into 2 rapid daughter cells on death.',
      'Split is suppressed when killed by a Critical Hit, Orbiting T-Cell, Fever Pulse/burn, or Cellular Mitosis.',
    ],
    counterplay: 'Invest in Crit Chance, Fever Pulse, or Orbiting T-Cells to cauterize fission.',
  },
  biofilm: {
    type: 'biofilm',
    name: 'Chaperone Biofilm',
    role: 'Aura Protector',
    accentHex: '#5ee6a8',
    minWave: PATHOGEN_CONFIGS.biofilm.minWave,
    summary: 'Colonial matrix cluster shielding nearby microbes beneath a protective mucus field.',
    specialRules: [
      `Projects a ${Math.round(BIOFILM_AURA_DR * 100)}% non-stacking damage-reduction aura to nearby microbes within ${BIOFILM_AURA_RADIUS}u.`,
      'Aura collapses immediately once the Chaperone Biofilm is eliminated.',
    ],
    counterplay: 'Switch Adaptive Targeting to Tough (Highest HP) to snipe Biofilms first.',
  },
  phage: {
    type: 'phage',
    name: 'Parasitic Phage',
    role: 'Perimeter Siphon',
    accentHex: '#6ee7ff',
    minWave: PATHOGEN_CONFIGS.phage.minWave,
    summary: 'Bacteriophage infiltrator that docks on the Detection Perimeter to disrupt secretion.',
    specialRules: [
      `Latches onto the Detection Perimeter, slowing Secretion Rate by ${Math.round(PHAGE_LATCH_SLOW_PER_STACK * 100)}% per stack (up to ${Math.round(PHAGE_LATCH_MAX_SLOW * 100)}%).`,
      'Continuously drains Symbiotic Shield while latched until killed or knocked loose.',
    ],
    counterplay: 'Use Repulsion Wave knockback, Fast targeting, or Cytokine Storm to dislodge.',
  },
  superbug: {
    type: 'superbug',
    name: 'Superbug',
    role: 'Apex Boss',
    accentHex: '#ff4769',
    minWave: PATHOGEN_CONFIGS.superbug.minWave,
    summary: 'Multi-nucleated apex pathogen spawning every 10 waves with heavy immunities and Phase II.',
    specialRules: [
      'Immune to Orbiting T-Cell instant lysis (takes periodic slice damage instead).',
      'Immune to Repulsion Wave knockback (only Cellular Mitosis purge pushes it back).',
      'Takes 50% reduced reflection damage from Antigen Spikes.',
      'At 50% HP triggers a 1.2s telegraphed Phase II pulse: Viral Shed, Carapace Harden (50% DR for 4s), or Apex Combo on Strain V.',
    ],
    counterplay: 'Set Immune Responses to Boss-Sync, stack Crit + Boss targeting, and brace for Phase II.',
  },
};

export function getStrain(strainId: number): StrainConfig {
  const found = STRAINS.find((s) => s.id === strainId);
  return found ?? STRAINS[0];
}

export function getWaveBaseHp(wave: number, strain: StrainConfig): number {
  const w = Math.max(1, wave);
  return (14 + 5.5 * (w - 1)) * Math.pow(1.15, w - 1) * strain.hpMult;
}

export function getWaveBaseDmg(wave: number, strain: StrainConfig): number {
  const w = Math.max(1, wave);
  return (3.2 + 1.25 * (w - 1)) * Math.pow(1.11, w - 1) * strain.dmgMult;
}

export function getWaveSpawnCount(wave: number): number {
  return Math.min(11 + Math.floor(wave * 1.4), 120);
}

export function getWaveBaseAtpPerKill(wave: number, strain: StrainConfig): number {
  const w = Math.max(1, wave);
  return (1 + (w - 1) * 0.38) * strain.atpMult;
}

export function getWaveBaseDnaPerKill(wave: number, strain: StrainConfig): number {
  return (0.24 + wave * 0.055) * strain.dnaMult;
}

export function getWaveBaseAtpReward(wave: number, strain: StrainConfig): number {
  return (10 + wave * 4.5) * strain.atpMult;
}

export function getWaveBaseDnaReward(wave: number, strain: StrainConfig): number {
  return (1.5 + wave * 0.65) * strain.dnaMult;
}

import type { BiohazardPressureDef, BiohazardPressureId, PressureModifiers } from './types';

export const BIOHAZARD_PRESSURE_DEFS: readonly BiohazardPressureDef[] = [
  {
    id: 'hypoxicMedium',
    name: 'Hypoxic Medium',
    shortName: 'Hypoxia',
    shortDesc: '-30% Cellular Regen',
    dnaBonusPct: 25,
    plasmidBonusPct: 20,
  },
  {
    id: 'hyperMitosis',
    name: 'Hyper-Mitosis',
    shortName: '3× Split',
    shortDesc: 'Mitotic Coccus splits into 3 daughters',
    dnaBonusPct: 25,
    plasmidBonusPct: 20,
  },
  {
    id: 'denseBiofilm',
    name: 'Dense Biofilm',
    shortName: 'Biofilm+',
    shortDesc: '+50% Biofilm aura radius & +8% DR',
    dnaBonusPct: 25,
    plasmidBonusPct: 20,
  },
  {
    id: 'acceleratedSurge',
    name: 'Accelerated Surge',
    shortName: 'Surge+',
    shortDesc: '+15% pathogen speed & +20% spawns',
    dnaBonusPct: 25,
    plasmidBonusPct: 20,
  },
];

export const BIOHAZARD_PRESSURE_MAP: Record<BiohazardPressureId, BiohazardPressureDef> =
  Object.fromEntries(BIOHAZARD_PRESSURE_DEFS.map((p) => [p.id, p])) as Record<
    BiohazardPressureId,
    BiohazardPressureDef
  >;

export const VALID_PRESSURE_IDS: ReadonlySet<string> = new Set(
  BIOHAZARD_PRESSURE_DEFS.map((p) => p.id),
);

export const DEFAULT_PRESSURE_MODIFIERS: Readonly<PressureModifiers> = Object.freeze({
  active: [],
  regenMult: 1,
  coccusSplitCount: 2,
  biofilmRadiusMult: 1,
  biofilmDrAdd: 0,
  enemySpeedMult: 1,
  spawnRateMult: 1,
  dnaMult: 1,
  plasmidMult: 1,
});

export function computePressureModifiers(
  active?: readonly BiohazardPressureId[] | null,
): PressureModifiers {
  if (!Array.isArray(active) || active.length === 0) {
    return { ...DEFAULT_PRESSURE_MODIFIERS, active: [] };
  }
  const unique: BiohazardPressureId[] = [];
  for (const id of active) {
    if (typeof id === 'string' && VALID_PRESSURE_IDS.has(id) && !unique.includes(id as BiohazardPressureId)) {
      unique.push(id as BiohazardPressureId);
    }
  }
  if (unique.length === 0) {
    return { ...DEFAULT_PRESSURE_MODIFIERS, active: [] };
  }

  let dnaBonus = 0;
  let plasmidBonus = 0;
  const mod: PressureModifiers = { ...DEFAULT_PRESSURE_MODIFIERS, active: unique };
  for (const id of unique) {
    const def = BIOHAZARD_PRESSURE_MAP[id];
    dnaBonus += def.dnaBonusPct / 100;
    plasmidBonus += def.plasmidBonusPct / 100;
    switch (id) {
      case 'hypoxicMedium':
        mod.regenMult *= 0.7;
        break;
      case 'hyperMitosis':
        mod.coccusSplitCount = 3;
        break;
      case 'denseBiofilm':
        mod.biofilmRadiusMult = 1.5;
        mod.biofilmDrAdd = 0.08;
        break;
      case 'acceleratedSurge':
        mod.enemySpeedMult *= 1.15;
        mod.spawnRateMult *= 1.2;
        break;
    }
  }
  mod.dnaMult = 1 + dnaBonus;
  mod.plasmidMult = 1 + plasmidBonus;
  return mod;
}
