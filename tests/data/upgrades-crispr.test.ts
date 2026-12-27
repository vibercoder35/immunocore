import { describe, expect, it } from 'vitest';
import type { StatId } from '../../src/data/types';
import {
  computeBulkPurchase,
  computeStatSpentDna,
  computeTotalGenomeSpentDna,
  CRISPR_RESPEC_PLASMID_COST,
  CRISPR_UNLOCK_WAVE,
  getSingleCost,
  isCrisprUnlocked,
  STAT_MAP,
} from '../../src/data/upgrades';

describe('CRISPR Re-Sequencing constants & balance lock', () => {
  it('preserves cellularRegen baseValue === 0 lock and exposes CRISPR constants', () => {
    expect(STAT_MAP.cellularRegen.baseValue).toBe(0);
    expect(CRISPR_UNLOCK_WAVE).toBe(50);
    expect(CRISPR_RESPEC_PLASMID_COST).toBe(10);
  });
});

describe('computeStatSpentDna() & computeTotalGenomeSpentDna() — exact parity with bulk purchase', () => {
  it('matches sequential x1, x5, x10, and MAX Genome Lab DNA purchases to the exact integer', () => {
    const testCases: Array<{ id: StatId; levels: number }> = [
      { id: 'cytotoxicity', levels: 15 },
      { id: 'secretionRate', levels: 10 },
      { id: 'maxIntegrity', levels: 12 },
      { id: 'cellularRegen', levels: 8 },
      { id: 'orbitingTCells', levels: 3 },
      { id: 'dnaPerKillBonus', levels: 6 },
    ];

    for (const { id, levels } of testCases) {
      const def = STAT_MAP[id];

      // 1. Parity with x1 loop
      let x1Total = 0;
      for (let i = 0; i < levels; i++) {
        const step = computeBulkPurchase(def, i, i, Number.MAX_SAFE_INTEGER, 1, 'dna');
        expect(step.count).toBe(1);
        x1Total += step.totalCost;
      }
      expect(computeStatSpentDna(id, levels)).toBe(x1Total);

      // 2. Parity with x5 + x10 chunks when levels >= 15
      if (levels === 15) {
        const first5 = computeBulkPurchase(def, 0, 0, Number.MAX_SAFE_INTEGER, 5, 'dna');
        const next10 = computeBulkPurchase(def, 5, 5, Number.MAX_SAFE_INTEGER, 10, 'dna');
        expect(first5.totalCost + next10.totalCost).toBe(computeStatSpentDna(id, 15));
      }

      // 3. Parity with MAX purchase using exact budget
      const budget = computeStatSpentDna(id, levels);
      const maxBuy = computeBulkPurchase(def, 0, 0, budget, 'MAX', 'dna');
      expect(maxBuy.count).toBe(levels);
      expect(maxBuy.totalCost).toBe(budget);
    }
  });

  it('clamps over-maxLevel and handles <= 0, NaN, Infinity, floats, and unknown/prototype keys safely', () => {
    const tCellMaxCost =
      getSingleCost(STAT_MAP.orbitingTCells, 0, 'dna') +
      getSingleCost(STAT_MAP.orbitingTCells, 1, 'dna') +
      getSingleCost(STAT_MAP.orbitingTCells, 2, 'dna');

    expect(computeStatSpentDna('orbitingTCells', 3)).toBe(tCellMaxCost);
    expect(computeStatSpentDna('orbitingTCells', 50)).toBe(tCellMaxCost);

    // Floats floor cleanly
    expect(computeStatSpentDna('cytotoxicity', 4.9)).toBe(computeStatSpentDna('cytotoxicity', 4));
    expect(computeStatSpentDna('cytotoxicity', 0.9)).toBe(0);

    // Non-positive and non-finite return 0
    expect(computeStatSpentDna('cytotoxicity', 0)).toBe(0);
    expect(computeStatSpentDna('cytotoxicity', -5)).toBe(0);
    expect(computeStatSpentDna('cytotoxicity', Number.NaN)).toBe(0);
    expect(computeStatSpentDna('cytotoxicity', Number.POSITIVE_INFINITY)).toBe(0);
    expect(computeStatSpentDna('cytotoxicity', Number.NEGATIVE_INFINITY)).toBe(0);

    // Unknown and prototype keys return 0
    expect(computeStatSpentDna('nonExistent' as StatId, 10)).toBe(0);
    expect(computeStatSpentDna('toString' as StatId, 10)).toBe(0);
    expect(computeStatSpentDna('__proto__' as StatId, 10)).toBe(0);
  });

  it('sums only valid genomeLevels stats and ignores corrupt/non-genome keys and inherited properties', () => {
    const expected =
      computeStatSpentDna('cytotoxicity', 5) +
      computeStatSpentDna('maxIntegrity', 4) +
      computeStatSpentDna('orbitingTCells', 2);

    const poisonedProto = { detectionRange: 20 };
    const genomeLevels = Object.assign(Object.create(poisonedProto), {
      cytotoxicity: 5,
      maxIntegrity: 4,
      orbitingTCells: 2,
      cellularRegen: -3,
      lipidBarrier: Number.NaN,
      thickenedWall: Number.POSITIVE_INFINITY,
      // Non-genome keys that must never be counted
      feverPulse: 5,
      knockback: 1,
      primedCytoplasm: 3,
      unknownStat: 99,
    }) as Partial<Record<StatId, number>>;

    expect(computeTotalGenomeSpentDna(genomeLevels)).toBe(expected);
    expect(computeTotalGenomeSpentDna({})).toBe(0);
  });
});

describe('isCrisprUnlocked() — Wave 50 & Mutagen Bay boundary gates', () => {
  it('enforces exact wave 50 and mutagenBayUnlocked gates without false positives', () => {
    expect(
      isCrisprUnlocked({
        mutagenBayUnlocked: false,
        highestWaveByStrain: { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0 },
      }),
    ).toBe(false);

    expect(
      isCrisprUnlocked({
        mutagenBayUnlocked: false,
        highestWaveByStrain: { '1': 49, '2': 49, '3': 0, '4': 0, '5': 0 },
      }),
    ).toBe(false);

    // Exact boundary wave 50 unlocks
    expect(
      isCrisprUnlocked({
        mutagenBayUnlocked: false,
        highestWaveByStrain: { '1': 50, '2': 0, '3': 0, '4': 0, '5': 0 },
      }),
    ).toBe(true);

    // Any strain reaching >= 50 unlocks
    expect(
      isCrisprUnlocked({
        mutagenBayUnlocked: false,
        highestWaveByStrain: { '1': 20, '2': 100, '3': 0, '4': 0, '5': 0 },
      }),
    ).toBe(true);

    // Non-finite wave values do NOT falsely unlock
    expect(
      isCrisprUnlocked({
        mutagenBayUnlocked: false,
        highestWaveByStrain: {
          '1': Number.NaN,
          '2': Number.POSITIVE_INFINITY,
          '3': -100,
        },
      }),
    ).toBe(false);

    // Mutagen Bay unlock always unlocks CRISPR even at Wave 0
    expect(
      isCrisprUnlocked({
        mutagenBayUnlocked: true,
        highestWaveByStrain: { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0 },
      }),
    ).toBe(true);
  });

  it('rejects prototype keys, array injection, non-strain keys, inherited waves, and non-boolean mutagenBayUnlocked (C1-1)', () => {
    const hostileMaps: Array<Record<string, number>> = [
      JSON.parse('{"__proto__":100}') as Record<string, number>,
      { constructor: 50 } as unknown as Record<string, number>,
      { toString: 60 } as unknown as Record<string, number>,
      { valueOf: 75 } as unknown as Record<string, number>,
      [50] as unknown as Record<string, number>,
      [0, 50] as unknown as Record<string, number>,
      { '0': 50 },
      { '99': 50 },
      { bogus: 100 },
      Object.create({ '1': 100 }) as Record<string, number>,
    ];

    for (const hw of hostileMaps) {
      expect(
        isCrisprUnlocked({
          mutagenBayUnlocked: false,
          highestWaveByStrain: hw,
        }),
      ).toBe(false);
    }

    // Truthy non-boolean mutagenBayUnlocked must fail closed
    for (const nonBool of ['true', 1, {}, []]) {
      expect(
        isCrisprUnlocked({
          mutagenBayUnlocked: nonBool as unknown as boolean,
          highestWaveByStrain: { '1': 0 },
        }),
      ).toBe(false);
    }
  });
});
