import { describe, expect, it } from 'vitest';
import { computeOfflineIncubation, getOfflineIncubatorParams } from '../../src/data/incubator';
import {
  computeImmuneMemoryModifiers,
  getMemoryProgress,
  getMemoryRank,
} from '../../src/data/memory';
import {
  computeMutagenModifiers,
  getOverclockCost,
  getOverclockMultiplier,
  MUTAGEN_DEFINITIONS,
  MUTAGEN_MAX_COPIES,
  MUTAGEN_MAX_OVERCLOCK,
} from '../../src/data/mutagens';
import { CORE_PHENOTYPE_DEFINITIONS, CORE_PHENOTYPE_MAP } from '../../src/data/phenotypes';
import { computePressureModifiers } from '../../src/data/strains';
import { computeEffectiveStats, computeStatBreakdowns } from '../../src/engine/stats';

describe('v4 Data Catalogs & Math', () => {
  it('computes Immune Memory ranks, progress, and species modifiers cleanly', () => {
    expect(getMemoryRank(0)).toBe(0);
    expect(getMemoryRank(99)).toBe(0);
    expect(getMemoryRank(100)).toBe(1);
    expect(getMemoryRank(1000)).toBe(2);
    expect(getMemoryRank(10000)).toBe(3);
    expect(getMemoryRank(50000)).toBe(4);
    expect(getMemoryRank(250000)).toBe(5);
    expect(getMemoryRank(999999)).toBe(5);
    expect(getMemoryProgress(550).rank).toBe(1);
    expect(getMemoryProgress(550).progressRatio).toBeCloseTo(0.5, 2);

    const mod = computeImmuneMemoryModifiers({
      bacillus: { discovered: true, kills: 1000, firstSeenWave: 1 }, // R2
      biofilm: { discovered: true, kills: 50000, firstSeenWave: 25 }, // R4
      phage: { discovered: true, kills: 10000, firstSeenWave: 35 }, // R3
      superbug: { discovered: true, kills: 100, firstSeenWave: 10 }, // R1
    });
    expect(mod.bacillusDnaMult).toBeCloseTo(1.08, 6);
    expect(mod.biofilmPenetration).toBeCloseTo(0.32, 6);
    expect(mod.phageResist).toBeCloseTo(0.3, 6);
    expect(mod.superbugDmgMult).toBeCloseTo(1.05, 6);
    expect(mod.superbugBonusPlasmidChance).toBeCloseTo(0.04, 6);
  });

  it('defines 3 Core Phenotypes and applies them to stats and breakdowns', () => {
    expect(CORE_PHENOTYPE_DEFINITIONS).toHaveLength(3);
    expect(CORE_PHENOTYPE_MAP.macrophage.unlockCostDna).toBe(0);

    const base = computeEffectiveStats({ genomeLevels: {}, runLevels: {}, phenotype: 'macrophage' });
    const neut = computeEffectiveStats({ genomeLevels: {}, runLevels: {}, phenotype: 'neutrophil' });
    const nk = computeEffectiveStats({ genomeLevels: {}, runLevels: {}, phenotype: 'nkCell' });

    expect(neut.secretionRate).toBeCloseTo(base.secretionRate * 1.3, 4);
    expect(neut.detectionRange).toBeCloseTo(base.detectionRange * 0.85, 4);
    expect(nk.cytotoxicity).toBeCloseTo(base.cytotoxicity * 1.65, 4);
    expect(nk.critMultiplier).toBeCloseTo(base.critMultiplier + 0.45, 4);

    const bd = computeStatBreakdowns({ genomeLevels: {}, runLevels: {}, phenotype: 'nkCell' });
    expect(bd.find((r) => r.statId === 'cytotoxicity')?.factors.some((f) => f.source.includes('NK'))).toBe(true);
  });

  it('computes Biohazard Pressure modifiers and Mutagen Overclock tiers', () => {
    const p = computePressureModifiers(['hypoxicMedium', 'hyperMitosis', 'denseBiofilm', 'acceleratedSurge']);
    expect(p.regenMult).toBeCloseTo(0.7, 5);
    expect(p.coccusSplitCount).toBe(3);
    expect(p.biofilmRadiusMult).toBe(1.5);
    expect(p.dnaMult).toBeCloseTo(2.0, 5);
    expect(p.plasmidMult).toBeCloseTo(1.8, 5);

    expect(MUTAGEN_DEFINITIONS).toHaveLength(12);
    expect(getOverclockMultiplier(0)).toBe(1);
    expect(getOverclockMultiplier(Number.NaN)).toBe(1);
    expect(getOverclockMultiplier(5)).toBeGreaterThan(1.2);
    expect(getOverclockMultiplier(MUTAGEN_MAX_OVERCLOCK)).toBeLessThanOrEqual(1.65);
    expect(getOverclockCost(0)).toBe(35);
    expect(getOverclockCost(2)).toBeGreaterThan(getOverclockCost(1));

    const baseLv5 = computeMutagenModifiers([{ id: 'cytotoxicSurge', level: 5 }]);
    const ocLv5 = computeMutagenModifiers([{ id: 'cytotoxicSurge', level: 5, overclock: 5 }]);
    expect(ocLv5.damageMult).toBeGreaterThan(baseLv5.damageMult);

    const newMuts = computeMutagenModifiers([
      { id: 'phageHijack', level: 3 },
      { id: 'phagocyticOverfill', level: 2 },
      { id: 'catalyticPulse', level: 4 },
      { id: 'osmoticAdrenaline', level: 5, overclock: 0 },
    ]);
    expect(newMuts.phageHijackChance).toBeGreaterThan(0);
    expect(newMuts.overfillShieldCapPct).toBeCloseTo(0.25, 5);
    expect(newMuts.catalyticCdShaveSec).toBeCloseTo(0.9, 5);
    expect(newMuts.osmoticMaxFireRateBonus).toBeCloseTo(0.95, 5);
    expect(MUTAGEN_MAX_COPIES).toBe(15);
  });

  it('computes capped Offline Incubator yield and blocks negative clock skew or <5m gaps', () => {
    const now = 1_700_000_000_000;
    const baseSave = {
      lastActiveAt: now - 3600 * 1000, // 1h ago
      bestDnaPerMinByStrain: { '1': 10, '2': 25 },
      researchLevels: { offlineIncubator: 2 }, // 30%, 7h cap
      lifetimeStats: {
        runsCompleted: 3,
        totalKills: 100,
        totalBossKills: 1,
        totalDnaEarned: 500,
        totalPlasmidsEarned: 10,
      },
      mutagenBayUnlocked: true,
      unlockedStrains: 2,
    };
    const params = getOfflineIncubatorParams(2);
    expect(params).toEqual({ ratePct: 30, capHours: 7 });

    const rep = computeOfflineIncubation(baseSave, now);
    expect(rep).not.toBeNull();
    expect(rep!.dnaEarned).toBe(Math.floor(25 * 0.3 * 60));
    expect(rep!.plasmidsEarned).toBeGreaterThan(0);

    // Clock skew (future timestamp)
    expect(computeOfflineIncubation({ ...baseSave, lastActiveAt: now + 60000 }, now)).toBeNull();
    // Sub-5m gap
    expect(computeOfflineIncubation({ ...baseSave, lastActiveAt: now - 120000 }, now)).toBeNull();
    // Exceeds cap -> clamped to 7h
    const longRep = computeOfflineIncubation({ ...baseSave, lastActiveAt: now - 48 * 3600 * 1000 }, now);
    expect(longRep!.cappedSec).toBe(7 * 3600);
    // 0 completed runs
    expect(
      computeOfflineIncubation(
        { ...baseSave, lifetimeStats: { ...baseSave.lifetimeStats, runsCompleted: 0 } },
        now,
      ),
    ).toBeNull();
  });
});
