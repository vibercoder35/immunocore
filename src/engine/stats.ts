import { formatNumber, formatStatValue } from '../data/format';
import { getOfflineIncubatorParams } from '../data/incubator';
import { computeImmuneMemoryModifiers } from '../data/memory';
import { computeMutagenModifiers } from '../data/mutagens';
import { computePerkModifiers } from '../data/perks';
import { CORE_PHENOTYPE_MAP } from '../data/phenotypes';
import {
  computePressureModifiers,
  PHAGE_LATCH_MAX_SLOW,
  PHAGE_LATCH_SLOW_PER_STACK,
} from '../data/strains';
import type {
  BiohazardPressureId,
  ComputedStats,
  CorePhenotypeId,
  EquippedMutagenState,
  PathogenCodexEntry,
  PathogenType,
  PerkId,
  ResearchId,
  StatBreakdown,
  StatId,
  TraitId,
} from '../data/types';
import { evaluateStatValue, STAT_MAP } from '../data/upgrades';

export interface StatsContext {
  genomeLevels: Partial<Record<StatId, number>>;
  runLevels: Partial<Record<StatId, number>>;
  unlockedTraits?: Partial<Record<TraitId, boolean>>;
  researchLevels?: Partial<Record<ResearchId, number>>;
  equippedMutagens?: EquippedMutagenState[];
  activePerks?: Partial<Record<PerkId, number>>;
  codex?: Partial<Record<PathogenType, PathogenCodexEntry>>;
  phenotype?: CorePhenotypeId;
  pressureModifiers?: BiohazardPressureId[];
  adrenalineActive?: boolean;
  adrenalineBoostMult?: number;
}

export function getPhageSecretionSlow(latchedPhageCount: number, phageResist = 0): number {
  if (
    typeof latchedPhageCount !== 'number' ||
    !Number.isFinite(latchedPhageCount) ||
    latchedPhageCount <= 0
  ) {
    return 0;
  }
  const resist =
    typeof phageResist === 'number' && Number.isFinite(phageResist)
      ? Math.max(0, Math.min(0.8, phageResist))
      : 0;
  const count = Math.floor(latchedPhageCount);
  return Math.min(PHAGE_LATCH_MAX_SLOW, count * PHAGE_LATCH_SLOW_PER_STACK) * (1 - resist);
}

export function getPhageSecretionMult(latchedPhageCount: number, phageResist = 0): number {
  return 1 - getPhageSecretionSlow(latchedPhageCount, phageResist);
}

export function getTotalLevel(
  id: StatId,
  genomeLevels: Partial<Record<StatId, number>>,
  runLevels: Partial<Record<StatId, number>>,
): number {
  const g = genomeLevels[id] ?? 0;
  const r = runLevels[id] ?? 0;
  return Math.min(STAT_MAP[id].maxLevel, g + r);
}

export function computeEffectiveStats(ctx: StatsContext): ComputedStats {
  const g = ctx.genomeLevels;
  const r = ctx.runLevels;
  const res = ctx.researchLevels ?? {};
  const val = (id: StatId): number => evaluateStatValue(STAT_MAP[id], getTotalLevel(id, g, r));

  const accelLvl = res.acceleratedCulture ?? 0;
  const primedLvl = res.primedCytoplasm ?? 0;
  const fluxLvl = res.cytoskeletalFlux ?? 0;
  const helixLvl = res.helixAmplification ?? 0;
  const targetLvl = res.adaptiveTargeting ?? 0;
  const reinforceLvl = res.membraneReinforcement ?? 0;
  const autoPickLvl = res.evolutionAutopick ?? 0;
  const autonomicLvl = res.autonomicReflex ?? 0;
  const offlineLvl = res.offlineIncubator ?? 0;
  const autoReInocLvl = res.autoReInoculate ?? 0;

  const phenotypeId: CorePhenotypeId =
    ctx.phenotype && ctx.phenotype in CORE_PHENOTYPE_MAP ? ctx.phenotype : 'macrophage';
  const pheno = CORE_PHENOTYPE_MAP[phenotypeId];
  const memory = computeImmuneMemoryModifiers(ctx.codex);
  const pressure = computePressureModifiers(ctx.pressureModifiers);
  const offline = getOfflineIncubatorParams(offlineLvl);

  const lipidBarrierCap = Math.min(85, 65 + reinforceLvl * 4);
  const adrenalineMult = ctx.adrenalineActive ? (ctx.adrenalineBoostMult ?? 1.55) : 1;
  const mut = computeMutagenModifiers(ctx.equippedMutagens ?? []);
  const perks = computePerkModifiers(ctx.activePerks ?? {});
  const baseTCells = ctx.unlockedTraits?.orbitingTCells
    ? Math.min(4, Math.round(val('orbitingTCells')))
    : 0;
  const safeAutoPickLvl =
    typeof autoPickLvl === 'number' && Number.isFinite(autoPickLvl)
      ? Math.max(0, Math.floor(autoPickLvl))
      : 0;
  const safeAutonomicLvl =
    typeof autonomicLvl === 'number' && Number.isFinite(autonomicLvl)
      ? Math.max(0, Math.floor(autonomicLvl))
      : 0;

  return {
    cytotoxicity: val('cytotoxicity') * mut.damageMult * perks.damageMult * pheno.damageMult,
    secretionRate: val('secretionRate') * adrenalineMult * perks.secretionMult * pheno.secretionMult,
    critChance: Math.max(0, Math.min(95, val('critChance') + perks.critChanceAdd)),
    critMultiplier: Math.max(1, val('critMultiplier') + perks.critMultAdd + pheno.critMultAdd),
    detectionRange: Math.min(248, val('detectionRange') * pheno.rangeMult),
    multishotChance: Math.min(100, val('multishotChance')),
    multishotTargets: Math.round(val('multishotTargets')),
    bounceChance: Math.min(100, val('bounceChance')),
    bounceCount: Math.round(val('bounceCount')) + (perks.chainVampirism ? 1 : 0),
    knockbackChance: Math.min(100, val('knockbackChance')),
    knockbackForce: val('knockbackForce'),
    maxIntegrity: Math.max(1, val('maxIntegrity') * perks.maxIntegrityMult),
    cellularRegen: Math.max(0, val('cellularRegen') * perks.regenMult * pressure.regenMult),
    lipidBarrier: Math.max(0, Math.min(lipidBarrierCap, val('lipidBarrier') + perks.lipidBarrierAdd)),
    thickenedWall: val('thickenedWall'),
    antigenSpikes: val('antigenSpikes'),
    phagocytosis: Math.min(35, val('phagocytosis')),
    orbitingTCells: Math.min(6, baseTCells + mut.bonusTCells),
    atpPerKillBonus: val('atpPerKillBonus') + (ctx.adrenalineActive ? 50 : 0),
    atpPerWave: val('atpPerWave'),
    dnaPerKillBonus: val('dnaPerKillBonus') + (ctx.adrenalineActive ? 40 : 0),
    dnaPerWave: val('dnaPerWave'),
    spontaneousAntibodies: Math.min(85, val('spontaneousAntibodies')),
    spontaneousMembrane: Math.min(85, val('spontaneousMembrane')),
    spontaneousMetabolism: Math.min(85, val('spontaneousMetabolism')),
    tCellOrbitSpeed: (1.55 + fluxLvl * 0.28) * mut.tCellSpeedMult,
    globalDnaMult: (1 + helixLvl * 0.15) * mut.dnaMult * perks.dnaMult * pressure.dnaMult,
    startingAtp: primedLvl * 40,
    lipidBarrierCap,
    maxGameSpeed: Math.min(6, 4 + accelLvl),
    targetingUnlocked: targetLvl >= 1,
    targetMatrixUnlocked: targetLvl >= 2,
    perkAutoPickUnlocked: safeAutoPickLvl >= 1,
    autonomicSlots: Math.min(3, safeAutonomicLvl),
    autonomicCategoryUnlocked: safeAutonomicLvl >= 3,
    offlineRatePct: offline.ratePct,
    offlineCapHours: offline.capHours,
    autoReInoculateUnlocked: autoReInocLvl >= 1,
    phenotype: phenotypeId,
    memory,
    pressure,
    mutagens: mut,
    perks,
  };
}

function formatSignedDelta(value: number, suffix: string, decimals = 2): string {
  const sign = value >= 0 ? '+' : '-';
  const abs = Math.abs(value);
  const num = Number.isInteger(abs) ? String(abs) : abs.toFixed(decimals).replace(/0+$/, '').replace(/\.$/, '');
  return `${sign}${num}${suffix}`;
}

function formatMultFactor(mult: number): string {
  return mult >= 1000 ? `×${formatNumber(mult, 2)}` : `×${mult.toFixed(2)}`;
}

export function computeStatBreakdowns(
  ctx: StatsContext,
  runtime?: { latchedPhageCount?: number },
): StatBreakdown[] {
  const computed = computeEffectiveStats(ctx);
  const g = ctx.genomeLevels;
  const r = ctx.runLevels;
  const res = ctx.researchLevels ?? {};
  const traits = ctx.unlockedTraits ?? {};
  const mut = computed.mutagens;
  const perks = computed.perks;
  const pheno = CORE_PHENOTYPE_MAP[computed.phenotype];
  const adrenalineMult = ctx.adrenalineActive ? (ctx.adrenalineBoostMult ?? 1.55) : 1;
  const helixLvl = res.helixAmplification ?? 0;
  const reinforceLvl = res.membraneReinforcement ?? 0;
  const rawPhageCount = runtime?.latchedPhageCount ?? 0;
  const phageCount =
    typeof rawPhageCount === 'number' && Number.isFinite(rawPhageCount) && rawPhageCount > 0
      ? Math.floor(rawPhageCount)
      : 0;
  const phageSlow = getPhageSecretionSlow(phageCount, computed.memory.phageResist);
  const phageMult = getPhageSecretionMult(phageCount, computed.memory.phageResist);

  const buildBaseFactors = (id: StatId): Array<{ source: string; detail: string }> => {
    const def = STAT_MAP[id];
    const gLvl = Math.max(0, Math.floor(g[id] ?? 0));
    const rLvl = Math.max(0, Math.floor(r[id] ?? 0));
    const totalLvl = getTotalLevel(id, g, r);
    const factors: Array<{ source: string; detail: string }> = [
      { source: 'Base', detail: formatStatValue(def, def.baseValue) },
    ];
    if (gLvl > 0) {
      const gVal = evaluateStatValue(def, Math.min(def.maxLevel, gLvl));
      factors.push({
        source: 'Genome Lab',
        detail: `Lv ${gLvl} → ${formatStatValue(def, gVal)}`,
      });
    }
    if (rLvl > 0) {
      const totalVal = evaluateStatValue(def, totalLvl);
      factors.push({
        source: 'In-Run Adaptations',
        detail: `+${rLvl} Lv (Total Lv ${totalLvl} → ${formatStatValue(def, totalVal)})`,
      });
    }
    return factors;
  };

  const makeStatRow = (
    id: StatId,
    extraFactors: Array<{ source: string; detail: string }>,
    effectiveValue: number,
  ): StatBreakdown => {
    const def = STAT_MAP[id];
    return {
      statId: id,
      label: def.name,
      factors: [...buildBaseFactors(id), ...extraFactors],
      effectiveValue,
      formattedValue: formatStatValue(def, effectiveValue),
    };
  };

  const rows: StatBreakdown[] = [];

  // 1. Cytotoxicity
  {
    const extra: Array<{ source: string; detail: string }> = [];
    if (mut.damageMult !== 1) {
      extra.push({ source: 'Mutagens', detail: formatMultFactor(mut.damageMult) });
    }
    if (perks.damageMult !== 1) {
      extra.push({ source: 'Adaptive Perks', detail: formatMultFactor(perks.damageMult) });
    }
    if (pheno.damageMult !== 1) {
      extra.push({ source: `Phenotype (${pheno.shortName})`, detail: formatMultFactor(pheno.damageMult) });
    }
    rows.push(makeStatRow('cytotoxicity', extra, computed.cytotoxicity));
  }

  // 2. Secretion Rate (includes live Parasitic Phage latch slow if present)
  {
    const extra: Array<{ source: string; detail: string }> = [];
    if (ctx.adrenalineActive) {
      extra.push({ source: 'Adrenaline Surge', detail: formatMultFactor(adrenalineMult) });
    }
    if (perks.secretionMult !== 1) {
      extra.push({ source: 'Adaptive Perks', detail: formatMultFactor(perks.secretionMult) });
    }
    if (pheno.secretionMult !== 1) {
      extra.push({ source: `Phenotype (${pheno.shortName})`, detail: formatMultFactor(pheno.secretionMult) });
    }
    if (phageSlow > 0) {
      extra.push({
        source: 'Parasitic Phage',
        detail: `-${Math.round(phageSlow * 100)}% (${phageCount} latched)`,
      });
    }
    rows.push(makeStatRow('secretionRate', extra, computed.secretionRate * phageMult));
  }

  // 3. Crit Chance
  {
    const extra: Array<{ source: string; detail: string }> = [];
    if (perks.critChanceAdd !== 0) {
      extra.push({
        source: 'Adaptive Perks',
        detail: formatSignedDelta(perks.critChanceAdd, '%', 1),
      });
    }
    const rawCrit =
      evaluateStatValue(STAT_MAP.critChance, getTotalLevel('critChance', g, r)) +
      perks.critChanceAdd;
    if (rawCrit > 95) {
      extra.push({ source: 'Cap', detail: 'Max 95%' });
    }
    rows.push(makeStatRow('critChance', extra, computed.critChance));
  }

  // 4. Crit Multiplier
  {
    const extra: Array<{ source: string; detail: string }> = [];
    if (perks.critMultAdd !== 0) {
      extra.push({
        source: 'Adaptive Perks',
        detail: formatSignedDelta(perks.critMultAdd, '×', 2),
      });
    }
    if (pheno.critMultAdd !== 0) {
      extra.push({
        source: `Phenotype (${pheno.shortName})`,
        detail: formatSignedDelta(pheno.critMultAdd, '×', 2),
      });
    }
    rows.push(makeStatRow('critMultiplier', extra, computed.critMultiplier));
  }

  // 5. Detection Range
  {
    const extra: Array<{ source: string; detail: string }> = [];
    if (pheno.rangeMult !== 1) {
      extra.push({
        source: `Phenotype (${pheno.shortName})`,
        detail: formatMultFactor(pheno.rangeMult),
      });
    }
    const rawRange =
      evaluateStatValue(STAT_MAP.detectionRange, getTotalLevel('detectionRange', g, r)) *
      pheno.rangeMult;
    if (rawRange > 232) {
      extra.push({ source: 'Cap', detail: 'Max 232u' });
    }
    rows.push(makeStatRow('detectionRange', extra, computed.detectionRange));
  }

  // 6. Max Integrity
  {
    const extra: Array<{ source: string; detail: string }> = [];
    if (perks.maxIntegrityMult !== 1) {
      extra.push({ source: 'Adaptive Perks', detail: formatMultFactor(perks.maxIntegrityMult) });
    }
    rows.push(makeStatRow('maxIntegrity', extra, computed.maxIntegrity));
  }

  // 7. Cellular Regen
  {
    const extra: Array<{ source: string; detail: string }> = [];
    if (perks.regenMult !== 1) {
      extra.push({ source: 'Adaptive Perks', detail: formatMultFactor(perks.regenMult) });
    }
    if (computed.pressure.regenMult !== 1) {
      extra.push({ source: 'Biohazard Pressure', detail: formatMultFactor(computed.pressure.regenMult) });
    }
    rows.push(makeStatRow('cellularRegen', extra, computed.cellularRegen));
  }

  // 8. Lipid Barrier %
  {
    const extra: Array<{ source: string; detail: string }> = [];
    if (perks.lipidBarrierAdd !== 0) {
      extra.push({
        source: 'Adaptive Perks',
        detail: formatSignedDelta(perks.lipidBarrierAdd, '%', 1),
      });
    }
    if (reinforceLvl > 0) {
      extra.push({
        source: 'Bio-Research',
        detail: `Barrier Cap ${computed.lipidBarrierCap}%`,
      });
    }
    rows.push(makeStatRow('lipidBarrier', extra, computed.lipidBarrier));
  }

  // 9. Thickened Wall
  rows.push(makeStatRow('thickenedWall', [], computed.thickenedWall));

  // 10. Orbiting T-Cells
  {
    const def = STAT_MAP.orbitingTCells;
    const factors: Array<{ source: string; detail: string }> = traits.orbitingTCells
      ? buildBaseFactors('orbitingTCells')
      : [{ source: 'Trait', detail: 'Locked (0 Base)' }];
    if (mut.bonusTCells > 0) {
      factors.push({ source: 'Mutagens', detail: `+${mut.bonusTCells} T-Cell Overdrive` });
    }
    rows.push({
      statId: 'orbitingTCells',
      label: def.name,
      factors,
      effectiveValue: computed.orbitingTCells,
      formattedValue: formatStatValue(def, computed.orbitingTCells),
    });
  }

  // 11. ATP / Kill Bonus
  {
    const extra: Array<{ source: string; detail: string }> = [];
    if (ctx.adrenalineActive) {
      extra.push({ source: 'Adrenaline Surge', detail: '+50%' });
    }
    rows.push(makeStatRow('atpPerKillBonus', extra, computed.atpPerKillBonus));
  }

  // 12. ATP / Wave
  rows.push(makeStatRow('atpPerWave', [], computed.atpPerWave));

  // 13. DNA / Kill Bonus
  {
    const extra: Array<{ source: string; detail: string }> = [];
    if (ctx.adrenalineActive) {
      extra.push({ source: 'Adrenaline Surge', detail: '+40%' });
    }
    rows.push(makeStatRow('dnaPerKillBonus', extra, computed.dnaPerKillBonus));
  }

  // 14. DNA / Wave
  rows.push(makeStatRow('dnaPerWave', [], computed.dnaPerWave));

  // 15. Global DNA Multiplier
  {
    const factors: Array<{ source: string; detail: string }> = [
      { source: 'Base', detail: '×1.00' },
    ];
    if (helixLvl > 0) {
      factors.push({
        source: 'Bio-Research',
        detail: `Helix Amp Lv ${helixLvl} (${formatMultFactor(1 + helixLvl * 0.15)})`,
      });
    }
    if (mut.dnaMult !== 1) {
      factors.push({ source: 'Mutagens', detail: formatMultFactor(mut.dnaMult) });
    }
    if (perks.dnaMult !== 1) {
      factors.push({ source: 'Adaptive Perks', detail: formatMultFactor(perks.dnaMult) });
    }
    if (computed.pressure.dnaMult !== 1) {
      factors.push({ source: 'Biohazard Pressure', detail: formatMultFactor(computed.pressure.dnaMult) });
    }
    rows.push({
      statId: 'globalDnaMult',
      label: 'Global DNA Multiplier',
      factors,
      effectiveValue: computed.globalDnaMult,
      formattedValue: formatMultFactor(computed.globalDnaMult),
    });
  }

  // Conditional Trait Rows (up to 11)
  if (traits.knockback) {
    rows.push(makeStatRow('knockbackChance', [], computed.knockbackChance));
    rows.push(makeStatRow('knockbackForce', [], computed.knockbackForce));
  }

  if (traits.multishot) {
    rows.push(makeStatRow('multishotChance', [], computed.multishotChance));
    rows.push(makeStatRow('multishotTargets', [], computed.multishotTargets));
  }

  if (traits.bounce) {
    rows.push(makeStatRow('bounceChance', [], computed.bounceChance));
    const bounceExtra: Array<{ source: string; detail: string }> = [];
    if (perks.chainVampirism) {
      bounceExtra.push({ source: 'Adaptive Perks', detail: '+1 (Chain Vampirism)' });
    }
    rows.push(makeStatRow('bounceCount', bounceExtra, computed.bounceCount));
  }

  if (traits.antigenSpikes) {
    rows.push(makeStatRow('antigenSpikes', [], computed.antigenSpikes));
  }

  if (traits.phagocytosis) {
    rows.push(makeStatRow('phagocytosis', [], computed.phagocytosis));
  }

  if (traits.spontaneous) {
    rows.push(makeStatRow('spontaneousAntibodies', [], computed.spontaneousAntibodies));
    rows.push(makeStatRow('spontaneousMembrane', [], computed.spontaneousMembrane));
    rows.push(makeStatRow('spontaneousMetabolism', [], computed.spontaneousMetabolism));
  }

  return rows;
}
