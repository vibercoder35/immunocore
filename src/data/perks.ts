import type {
  CorePhenotypeId,
  EquippedMutagenState,
  MutagenId,
  PerkDefinition,
  PerkId,
  PerkModifiers,
  ResponseId,
  TraitId,
} from './types';

export const PERK_WAVE_INTERVAL = 15;
export const MAX_PENDING_DRAFTS = 5;
export const PERK_DRAFT_CHOICE_COUNT = 3;

export const PERK_DEFINITIONS: readonly PerkDefinition[] = [
  // ===================== PURE BOOSTS (6) =====================
  {
    id: 'hyperAntibodies',
    name: 'Hyper-Antibodies',
    category: 'pure',
    shortDesc: '+25% Antibody Damage per stack.',
    accentHex: '#38e8d6',
    maxStacks: 3,
    weight: 18,
  },
  {
    id: 'rapidSecretion',
    name: 'Rapid Secretion',
    category: 'pure',
    shortDesc: '+20% Secretion Rate per stack.',
    accentHex: '#5ef2e2',
    maxStacks: 3,
    weight: 18,
  },
  {
    id: 'osmoticReserve',
    name: 'Osmotic Reserve',
    category: 'pure',
    shortDesc: '+30% Max Integrity & +25% Cellular Regen per stack.',
    accentHex: '#5ee6a8',
    maxStacks: 3,
    weight: 16,
  },
  {
    id: 'genomicSiphon',
    name: 'Genomic Siphon',
    category: 'pure',
    shortDesc: '+25% DNA earned per stack.',
    accentHex: '#7ed957',
    maxStacks: 3,
    weight: 15,
  },
  {
    id: 'atpCatalyst',
    name: 'ATP Catalyst',
    category: 'pure',
    shortDesc: '+30% ATP earned per stack.',
    accentHex: '#f5c249',
    maxStacks: 3,
    weight: 16,
  },
  {
    id: 'criticalResonance',
    name: 'Critical Resonance',
    category: 'pure',
    shortDesc: '+8% Crit Chance & +0.40× Crit Multiplier per stack.',
    accentHex: '#ffd973',
    maxStacks: 2,
    weight: 14,
  },

  // ===================== TRADE-OFF MUTATIONS (5) =====================
  {
    id: 'cytokineOverload',
    name: 'Cytokine Overload',
    category: 'tradeoff',
    shortDesc: '+65% Antibody Damage',
    tradeoffDesc: '-25% Max Integrity',
    accentHex: '#ff8a5c',
    maxStacks: 1,
    weight: 12,
  },
  {
    id: 'biofilmHarvest',
    name: 'Biofilm Harvest',
    category: 'tradeoff',
    shortDesc: '+50% DNA Earned',
    tradeoffDesc: 'Pathogens move +20% faster',
    accentHex: '#a3f745',
    maxStacks: 1,
    weight: 12,
  },
  {
    id: 'glassLysosome',
    name: 'Glass Lysosome',
    category: 'tradeoff',
    shortDesc: '+0.80× Crit Multiplier',
    tradeoffDesc: '-12% Lipid Barrier',
    accentHex: '#ff6b7a',
    maxStacks: 1,
    weight: 11,
  },
  {
    id: 'hyperMetabolism',
    name: 'Hyper-Metabolism',
    category: 'tradeoff',
    shortDesc: '+45% Spawn Rate & +60% ATP Earned',
    tradeoffDesc: 'Pathogens deal +20% damage',
    accentHex: '#f5c249',
    maxStacks: 1,
    weight: 11,
  },
  {
    id: 'berserkMembrane',
    name: 'Berserk Membrane',
    category: 'tradeoff',
    shortDesc: '+40% Secretion Rate',
    tradeoffDesc: '-50% Cellular Regen',
    accentHex: '#ff9c6e',
    maxStacks: 1,
    weight: 11,
  },

  // ===================== SYNERGY MUTATIONS (5) =====================
  {
    id: 'pyrogenicLysis',
    name: 'Pyrogenic Lysis',
    category: 'synergy',
    shortDesc: 'Fever Pulse burn kills detonate a Lysis Cascade blast.',
    accentHex: '#ff785a',
    maxStacks: 1,
    weight: 13,
    prerequisite: { anyResponses: ['feverPulse'] },
  },
  {
    id: 'cryoShatter',
    name: 'Cryo-Shatter',
    category: 'synergy',
    shortDesc: 'Slowed pathogens take bonus crit damage and shatter on critical hits.',
    accentHex: '#6ee7ff',
    maxStacks: 1,
    weight: 13,
    prerequisite: { anyResponses: ['cytokineStorm'], anyMutagens: ['cryoViscosity'] },
  },
  {
    id: 'chainVampirism',
    name: 'Chain Vampirism',
    category: 'synergy',
    shortDesc: '+1 Chain-Bind bounce; each bounce restores Membrane Integrity.',
    accentHex: '#5ee6a8',
    maxStacks: 1,
    weight: 13,
    prerequisite: { anyTraits: ['bounce'] },
  },
  {
    id: 'spikeFeedback',
    name: 'Spike Feedback',
    category: 'synergy',
    shortDesc: 'Antigen Spikes contact triggers emit an electric feedback arc.',
    accentHex: '#7df9e8',
    maxStacks: 1,
    weight: 13,
    prerequisite: { anyTraits: ['antigenSpikes'] },
  },
  {
    id: 'tCellFrenzy',
    name: 'T-Cell Frenzy',
    category: 'synergy',
    shortDesc: 'Orbiting T-Cell kills trigger a temporary velocity surge.',
    accentHex: '#38e8d6',
    maxStacks: 1,
    weight: 13,
    prerequisite: { anyTraits: ['orbitingTCells'], anyMutagens: ['tCellOverdrive'] },
  },
];

export const PERK_MAP: Record<PerkId, PerkDefinition> = Object.fromEntries(
  PERK_DEFINITIONS.map((p) => [p.id, p]),
) as Record<PerkId, PerkDefinition>;

export const VALID_PERK_IDS: ReadonlySet<string> = new Set(PERK_DEFINITIONS.map((p) => p.id));

export const DEFAULT_PERK_MODIFIERS: Readonly<PerkModifiers> = Object.freeze({
  damageMult: 1,
  secretionMult: 1,
  critChanceAdd: 0,
  critMultAdd: 0,
  maxIntegrityMult: 1,
  regenMult: 1,
  lipidBarrierAdd: 0,
  dnaMult: 1,
  atpMult: 1,
  spawnRateMult: 1,
  enemySpeedMult: 1,
  enemyDamageMult: 1,
  pyrogenicLysis: false,
  cryoShatter: false,
  chainVampirism: false,
  spikeFeedback: false,
  tCellFrenzy: false,
});

export function computePerkModifiers(
  activePerks?: Partial<Record<PerkId, number>> | null,
): PerkModifiers {
  const mod: PerkModifiers = { ...DEFAULT_PERK_MODIFIERS };
  if (!activePerks || typeof activePerks !== 'object') {
    return mod;
  }

  for (const def of PERK_DEFINITIONS) {
    if (!Object.prototype.hasOwnProperty.call(activePerks, def.id)) continue;
    if (!VALID_PERK_IDS.has(def.id)) continue;
    const raw = activePerks[def.id];
    if (typeof raw !== 'number' || !Number.isFinite(raw) || raw <= 0) continue;
    const stacks = Math.min(def.maxStacks, Math.floor(raw));
    if (stacks <= 0) continue;

    switch (def.id) {
      case 'hyperAntibodies':
        mod.damageMult *= Math.pow(1.25, stacks);
        break;
      case 'rapidSecretion':
        mod.secretionMult *= Math.pow(1.2, stacks);
        break;
      case 'osmoticReserve':
        mod.maxIntegrityMult *= Math.pow(1.3, stacks);
        mod.regenMult *= Math.pow(1.25, stacks);
        break;
      case 'genomicSiphon':
        mod.dnaMult *= Math.pow(1.25, stacks);
        break;
      case 'atpCatalyst':
        mod.atpMult *= Math.pow(1.3, stacks);
        break;
      case 'criticalResonance':
        mod.critChanceAdd += 8 * stacks;
        mod.critMultAdd += 0.4 * stacks;
        break;
      case 'cytokineOverload':
        mod.damageMult *= 1.65;
        mod.maxIntegrityMult *= 0.75;
        break;
      case 'biofilmHarvest':
        mod.dnaMult *= 1.5;
        mod.enemySpeedMult *= 1.2;
        break;
      case 'glassLysosome':
        mod.critMultAdd += 0.8;
        mod.lipidBarrierAdd -= 12;
        break;
      case 'hyperMetabolism':
        mod.spawnRateMult *= 1.45;
        mod.atpMult *= 1.6;
        mod.enemyDamageMult *= 1.2;
        break;
      case 'berserkMembrane':
        mod.secretionMult *= 1.4;
        mod.regenMult *= 0.5;
        break;
      case 'pyrogenicLysis':
        mod.pyrogenicLysis = true;
        break;
      case 'cryoShatter':
        mod.cryoShatter = true;
        break;
      case 'chainVampirism':
        mod.chainVampirism = true;
        break;
      case 'spikeFeedback':
        mod.spikeFeedback = true;
        break;
      case 'tCellFrenzy':
        mod.tCellFrenzy = true;
        break;
    }
  }

  mod.maxIntegrityMult = Math.max(0.25, mod.maxIntegrityMult);
  mod.regenMult = Math.max(0.1, mod.regenMult);
  return mod;
}

export interface PerkDraftContext {
  activePerks: Partial<Record<PerkId, number>>;
  unlockedTraits?: Partial<Record<TraitId, boolean>>;
  responseLevels?: Partial<Record<ResponseId, number>>;
  equippedMutagens?: EquippedMutagenState[];
  excludeIds?: ReadonlySet<PerkId> | readonly PerkId[];
}

export function isPerkEligible(def: PerkDefinition, ctx: PerkDraftContext): boolean {
  if (ctx.excludeIds) {
    if (Array.isArray(ctx.excludeIds)) {
      if (ctx.excludeIds.includes(def.id)) return false;
    } else if ((ctx.excludeIds as ReadonlySet<PerkId>).has(def.id)) {
      return false;
    }
  }

  const rawStacks =
    ctx.activePerks && Object.prototype.hasOwnProperty.call(ctx.activePerks, def.id)
      ? ctx.activePerks[def.id]
      : 0;
  const currentStacks =
    typeof rawStacks === 'number' && Number.isFinite(rawStacks)
      ? Math.max(0, Math.floor(rawStacks))
      : 0;
  if (currentStacks >= def.maxStacks) {
    return false;
  }

  const prereq = def.prerequisite;
  if (!prereq) return true;

  const hasTraitReq = Boolean(prereq.anyTraits && prereq.anyTraits.length > 0);
  const hasRespReq = Boolean(prereq.anyResponses && prereq.anyResponses.length > 0);
  const hasMutReq = Boolean(prereq.anyMutagens && prereq.anyMutagens.length > 0);
  if (!hasTraitReq && !hasRespReq && !hasMutReq) return true;

  if (hasTraitReq && ctx.unlockedTraits) {
    for (const traitId of prereq.anyTraits!) {
      if (
        Object.prototype.hasOwnProperty.call(ctx.unlockedTraits, traitId) &&
        ctx.unlockedTraits[traitId] === true
      ) {
        return true;
      }
    }
  }

  if (hasRespReq && ctx.responseLevels) {
    for (const respId of prereq.anyResponses!) {
      if (!Object.prototype.hasOwnProperty.call(ctx.responseLevels, respId)) continue;
      const lvl = ctx.responseLevels[respId];
      if (typeof lvl === 'number' && Number.isFinite(lvl) && lvl >= 1) {
        return true;
      }
    }
  }

  if (hasMutReq && Array.isArray(ctx.equippedMutagens)) {
    for (const mutId of prereq.anyMutagens!) {
      if (
        ctx.equippedMutagens.some(
          (eq) =>
            Boolean(eq) &&
            eq.id === mutId &&
            typeof eq.level === 'number' &&
            Number.isFinite(eq.level) &&
            eq.level >= 1,
        )
      ) {
        return true;
      }
    }
  }

  return false;
}

export function getEligiblePerks(ctx: PerkDraftContext): PerkDefinition[] {
  return PERK_DEFINITIONS.filter((def) => isPerkEligible(def, ctx));
}

export function rollPerkDraftChoices(
  ctx: PerkDraftContext,
  count: number = PERK_DRAFT_CHOICE_COUNT,
  rng: () => number = Math.random,
): PerkId[] {
  const targetCount = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
  if (targetCount === 0) return [];

  const pool = getEligiblePerks(ctx);
  const picks = Math.min(targetCount, pool.length);
  const chosen: PerkId[] = [];

  for (let p = 0; p < picks; p++) {
    let totalWeight = 0;
    for (let i = 0; i < pool.length; i++) {
      totalWeight += Math.max(0, pool[i].weight);
    }

    const rawRoll = rng();
    const clampedR = Number.isFinite(rawRoll) ? Math.max(0, Math.min(0.9999999, rawRoll)) : 0;

    let selectedIdx = pool.length - 1;
    if (totalWeight <= 0) {
      selectedIdx = Math.min(pool.length - 1, Math.floor(clampedR * pool.length));
    } else {
      let cursor = clampedR * totalWeight;
      for (let i = 0; i < pool.length; i++) {
        cursor -= Math.max(0, pool[i].weight);
        if (cursor < 0) {
          selectedIdx = i;
          break;
        }
      }
    }

    chosen.push(pool[selectedIdx].id);
    pool.splice(selectedIdx, 1);
  }

  return chosen;
}

export interface AutoPickContext {
  phenotype?: CorePhenotypeId;
  equippedMutagens?: readonly EquippedMutagenState[];
  unlockedTraits?: Partial<Record<TraitId, boolean>>;
  responseLevels?: Partial<Record<ResponseId, number>>;
  activePerks?: Partial<Record<PerkId, number>>;
  /** Current Membrane Integrity ratio in [0, 1] (default 1). */
  integrityRatio?: number;
}

export interface SmartAutoPickResult {
  perkId: PerkId;
  reason: string;
}

export function chooseSmartAutoPickPerk(
  choices: readonly PerkId[],
  ctx: AutoPickContext = {},
): SmartAutoPickResult | null {
  const activePerks = ctx.activePerks ?? {};
  const eligible = choices.filter((id) => {
    if (!VALID_PERK_IDS.has(id)) return false;
    const def = PERK_MAP[id];
    const stacks = activePerks[id] ?? 0;
    return stacks < def.maxStacks;
  });
  if (eligible.length === 0) return null;

  const equippedIds = new Set<MutagenId>();
  if (Array.isArray(ctx.equippedMutagens)) {
    for (const m of ctx.equippedMutagens) {
      if (m && typeof m.level === 'number' && Number.isFinite(m.level) && m.level >= 1) {
        equippedIds.add(m.id);
      }
    }
  }
  const hasMut = (id: MutagenId): boolean => equippedIds.has(id);
  const hasTrait = (id: TraitId): boolean => Boolean(ctx.unlockedTraits?.[id]);
  const hasResp = (id: ResponseId): boolean => (ctx.responseLevels?.[id] ?? 0) >= 1;

  const phenotype: CorePhenotypeId = ctx.phenotype ?? 'macrophage';
  const rawHp = ctx.integrityRatio;
  const hpRatio =
    typeof rawHp === 'number' && Number.isFinite(rawHp) ? Math.max(0, Math.min(1, rawHp)) : 1;
  const isLowHp = hpRatio < 0.45;
  const isHealthy = hpRatio >= 0.72;

  const hasSafetyNet =
    hasMut('symbioticShield') || hasMut('cellularMitosis') || hasMut('phagocyticOverfill');
  const isFarmBuild = hasMut('metabolicOverclock') || hasMut('hyperProliferation');
  const isCritBuild = phenotype === 'nkCell' || hasMut('lysisCascade');
  const isSlowBuild =
    hasMut('cryoViscosity') || hasResp('cytokineStorm') || phenotype === 'neutrophil';
  const isTCellBuild = hasMut('tCellOverdrive') || hasTrait('orbitingTCells');

  const scorePerk = (id: PerkId): { score: number; reason: string } => {
    switch (id) {
      // Synergy perks
      case 'pyrogenicLysis': {
        if (!hasResp('feverPulse')) return { score: 20, reason: 'Fallback synergy' };
        let score = 75;
        let reason = 'Fever Pulse synergy';
        if (hasMut('lysisCascade')) {
          score += 18;
          reason = 'Fever + Lysis synergy';
        }
        return { score, reason };
      }
      case 'cryoShatter': {
        if (!isSlowBuild) return { score: 20, reason: 'Fallback synergy' };
        let score = 74;
        let reason = 'Cytokine slow synergy';
        if (hasMut('cryoViscosity')) {
          score += 14;
          reason = 'Cryo-Viscosity synergy';
        }
        if (phenotype === 'neutrophil') {
          score += 10;
          if (!hasMut('cryoViscosity')) reason = 'NET snare synergy';
        }
        if (isCritBuild) {
          score += 8;
          if (!hasMut('cryoViscosity') && phenotype !== 'neutrophil') reason = 'Crit + Slow synergy';
        }
        return { score, reason };
      }
      case 'chainVampirism': {
        if (!hasTrait('bounce')) return { score: 20, reason: 'Fallback synergy' };
        let score = 74;
        let reason = 'Chain-Bind synergy';
        if (isLowHp) {
          score += 16;
          reason = 'Low-HP Chain heal';
        } else if (hasMut('phagocyticOverfill')) {
          score += 12;
          reason = 'Overfill Chain synergy';
        }
        return { score, reason };
      }
      case 'spikeFeedback': {
        if (!hasTrait('antigenSpikes')) return { score: 20, reason: 'Fallback synergy' };
        let score = 70;
        let reason = 'Antigen Spikes synergy';
        if (hasMut('symbioticShield')) {
          score += 10;
          reason = 'Shield + Spikes synergy';
        }
        return { score, reason };
      }
      case 'tCellFrenzy': {
        if (!isTCellBuild) return { score: 20, reason: 'Fallback synergy' };
        let score = 74;
        let reason = 'Orbiting T-Cell synergy';
        if (hasMut('tCellOverdrive')) {
          score += 16;
          reason = 'T-Cell Overdrive synergy';
        }
        return { score, reason };
      }

      // Pure perks
      case 'hyperAntibodies': {
        let score = 56;
        let reason = 'Best DPS boost';
        if (hasMut('cytotoxicSurge')) {
          score += 14;
          reason = 'Cytotoxic Surge synergy';
        } else if (phenotype === 'nkCell') {
          score += 10;
          reason = 'NK Killer burst';
        }
        return { score, reason };
      }
      case 'rapidSecretion': {
        let score = 54;
        let reason = 'Steady fire-rate boost';
        if (phenotype === 'neutrophil') {
          score += 15;
          reason = 'Neutrophil fire rate';
        } else if (hasMut('catalyticPulse')) {
          score += 12;
          reason = 'Catalytic fire rate';
        } else if (hasTrait('multishot') || hasTrait('bounce')) {
          score += 8;
          reason = 'Proc-rate boost';
        }
        return { score, reason };
      }
      case 'criticalResonance': {
        let score = 52;
        let reason = 'Strong crit scaling';
        if (phenotype === 'nkCell') {
          score += 22;
          reason = 'NK Crit synergy';
        } else if (hasMut('lysisCascade')) {
          score += 18;
          reason = 'Lysis Cascade crit';
        } else if ((activePerks.cryoShatter ?? 0) > 0) {
          score += 10;
          reason = 'Cryo-Shatter crit';
        }
        return { score, reason };
      }
      case 'osmoticReserve': {
        if (isLowHp) return { score: 86, reason: 'Low-integrity safety' };
        let score = 44;
        let reason = 'Membrane survivability';
        if (hasMut('symbioticShield') || hasMut('phagocyticOverfill')) {
          score += 18;
          reason = 'Shield/Overfill HP synergy';
        }
        return { score, reason };
      }
      case 'genomicSiphon': {
        let score = 50;
        let reason = 'DNA economy boost';
        if (hasMut('metabolicOverclock')) {
          score += 22;
          reason = 'Metabolic DNA synergy';
        } else if (hasMut('hyperProliferation')) {
          score += 16;
          reason = 'Farm DNA synergy';
        }
        return { score, reason };
      }
      case 'atpCatalyst': {
        let score = 48;
        let reason = 'ATP scaling boost';
        if (hasMut('hyperProliferation')) {
          score += 16;
          reason = 'Proliferation ATP farm';
        }
        return { score, reason };
      }

      // Trade-off perks
      case 'cytokineOverload': {
        if (isLowHp) return { score: 14, reason: 'Fallback damage trade-off' };
        let score = 46;
        let reason = 'High-DPS trade-off';
        if (hasSafetyNet) {
          score += 18;
          reason = 'Shielded DPS spike';
        } else if (hasMut('cytotoxicSurge') || phenotype === 'nkCell') {
          score += 12;
          reason = 'Glass-cannon DPS';
        }
        if (isHealthy) score += 6;
        return { score, reason };
      }
      case 'biofilmHarvest': {
        if (isLowHp) return { score: 16, reason: 'Fallback DNA trade-off' };
        let score = 42;
        let reason = 'High-DNA trade-off';
        if (hasMut('cryoViscosity') || phenotype === 'neutrophil') {
          score += 20;
          reason = 'Snare offsets speed';
        } else if (isFarmBuild) {
          score += 16;
          reason = 'Farm build DNA surge';
        }
        return { score, reason };
      }
      case 'glassLysosome': {
        if (isLowHp) return { score: 15, reason: 'Fallback crit trade-off' };
        let score = 40;
        let reason = 'High-crit trade-off';
        if (isCritBuild) {
          score += 24;
          reason = phenotype === 'nkCell' ? 'NK crit spike' : 'Lysis crit spike';
        }
        if (hasSafetyNet) score += 10;
        return { score, reason };
      }
      case 'hyperMetabolism': {
        if (isLowHp) return { score: 12, reason: 'Fallback ATP trade-off' };
        let score = 38;
        let reason = 'Swarm ATP surge';
        if (hasMut('hyperProliferation')) {
          score += 22;
          reason = 'Proliferation farm synergy';
        } else if (hasSafetyNet && isHealthy) {
          score += 12;
          reason = 'Shielded swarm farm';
        }
        return { score, reason };
      }
      case 'berserkMembrane': {
        if (isLowHp) return { score: 18, reason: 'Fallback fire-rate trade-off' };
        let score = 45;
        let reason = 'Fire-rate trade-off';
        if (phenotype === 'neutrophil') {
          score += 18;
          reason = 'Neutrophil burst rate';
        } else if (hasMut('symbioticShield') || hasTrait('phagocytosis')) {
          score += 14;
          reason = 'Sustain offsets regen cut';
        }
        return { score, reason };
      }
    }
  };

  let bestId = eligible[0];
  let bestEval = scorePerk(bestId);
  for (let i = 1; i < eligible.length; i++) {
    const id = eligible[i];
    const nextEval = scorePerk(id);
    if (nextEval.score > bestEval.score) {
      bestId = id;
      bestEval = nextEval;
    }
  }
  return { perkId: bestId, reason: bestEval.reason };
}
