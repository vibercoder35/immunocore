import { describe, expect, it } from 'vitest';
import {
  chooseSmartAutoPickPerk,
  computePerkModifiers,
  DEFAULT_PERK_MODIFIERS,
  getEligiblePerks,
  isPerkEligible,
  MAX_PENDING_DRAFTS,
  PERK_DEFINITIONS,
  PERK_DRAFT_CHOICE_COUNT,
  PERK_MAP,
  PERK_WAVE_INTERVAL,
  rollPerkDraftChoices,
  VALID_PERK_IDS,
} from '../../src/data/perks';
import type { PerkId } from '../../src/data/types';

function isPurpleHex(hex: string): boolean {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return false;
  const r = parseInt(m[1].slice(0, 2), 16);
  const g = parseInt(m[1].slice(2, 4), 16);
  const b = parseInt(m[1].slice(4, 6), 16);
  // Purple/violet has elevated red & blue relative to significantly lower green
  return r > 90 && b > 120 && g < Math.min(r, b) * 0.72;
}

describe('Adaptive Evolution Perks catalog & constants', () => {
  it('defines exact 16 perks (6 pure, 5 trade-off, 5 synergy) with valid dark-field non-purple hexes', () => {
    expect(PERK_WAVE_INTERVAL).toBe(15);
    expect(MAX_PENDING_DRAFTS).toBe(5);
    expect(PERK_DRAFT_CHOICE_COUNT).toBe(3);
    expect(PERK_DEFINITIONS).toHaveLength(16);
    expect(VALID_PERK_IDS.size).toBe(16);

    const pure = PERK_DEFINITIONS.filter((p) => p.category === 'pure');
    const tradeoff = PERK_DEFINITIONS.filter((p) => p.category === 'tradeoff');
    const synergy = PERK_DEFINITIONS.filter((p) => p.category === 'synergy');
    expect(pure).toHaveLength(6);
    expect(tradeoff).toHaveLength(5);
    expect(synergy).toHaveLength(5);

    for (const def of PERK_DEFINITIONS) {
      expect(PERK_MAP[def.id]).toBe(def);
      expect(VALID_PERK_IDS.has(def.id)).toBe(true);
      expect(def.weight).toBeGreaterThan(0);
      expect(def.maxStacks).toBeGreaterThanOrEqual(1);
      expect(def.accentHex).toMatch(/^#[0-9a-f]{6}$/i);
      expect(isPurpleHex(def.accentHex)).toBe(false);
    }

    for (const t of tradeoff) {
      expect(t.maxStacks).toBe(1);
      expect(t.tradeoffDesc).toBeTruthy();
    }
    for (const s of synergy) {
      expect(s.maxStacks).toBe(1);
      expect(s.prerequisite).toBeDefined();
    }
  });
});

describe('computePerkModifiers() — exact math for all 16 perks & all 17 modifier fields', () => {
  it('returns a fresh default copy when empty, null, or undefined and does not alias DEFAULT_PERK_MODIFIERS', () => {
    const a = computePerkModifiers({});
    const b = computePerkModifiers(undefined);
    const c = computePerkModifiers(null);

    expect(a).toEqual(DEFAULT_PERK_MODIFIERS);
    expect(b).toEqual(DEFAULT_PERK_MODIFIERS);
    expect(c).toEqual(DEFAULT_PERK_MODIFIERS);
    expect(a).not.toBe(DEFAULT_PERK_MODIFIERS);
    expect(a).not.toBe(b);

    a.damageMult = 99;
    expect(DEFAULT_PERK_MODIFIERS.damageMult).toBe(1);
    expect(computePerkModifiers({}).damageMult).toBe(1);
  });

  it('computes exact stacking multipliers and additions for all 6 Pure perks', () => {
    const hyper2 = computePerkModifiers({ hyperAntibodies: 2 });
    expect(hyper2.damageMult).toBeCloseTo(1.25 ** 2, 10);

    const rapid3 = computePerkModifiers({ rapidSecretion: 3 });
    expect(rapid3.secretionMult).toBeCloseTo(1.2 ** 3, 10);

    const osmotic2 = computePerkModifiers({ osmoticReserve: 2 });
    expect(osmotic2.maxIntegrityMult).toBeCloseTo(1.3 ** 2, 10);
    expect(osmotic2.regenMult).toBeCloseTo(1.25 ** 2, 10);

    const siphon3 = computePerkModifiers({ genomicSiphon: 3 });
    expect(siphon3.dnaMult).toBeCloseTo(1.25 ** 3, 10);

    const atp2 = computePerkModifiers({ atpCatalyst: 2 });
    expect(atp2.atpMult).toBeCloseTo(1.3 ** 2, 10);

    const crit2 = computePerkModifiers({ criticalResonance: 2 });
    expect(crit2.critChanceAdd).toBe(16);
    expect(crit2.critMultAdd).toBeCloseTo(0.8, 10);
  });

  it('computes exact risk/reward math for all 5 Trade-Off perks', () => {
    const overload = computePerkModifiers({ cytokineOverload: 1 });
    expect(overload.damageMult).toBeCloseTo(1.65, 10);
    expect(overload.maxIntegrityMult).toBeCloseTo(0.75, 10);

    const harvest = computePerkModifiers({ biofilmHarvest: 1 });
    expect(harvest.dnaMult).toBeCloseTo(1.5, 10);
    expect(harvest.enemySpeedMult).toBeCloseTo(1.2, 10);

    const glass = computePerkModifiers({ glassLysosome: 1 });
    expect(glass.critMultAdd).toBeCloseTo(0.8, 10);
    expect(glass.lipidBarrierAdd).toBe(-12);

    const hyper = computePerkModifiers({ hyperMetabolism: 1 });
    expect(hyper.spawnRateMult).toBeCloseTo(1.45, 10);
    expect(hyper.atpMult).toBeCloseTo(1.6, 10);
    expect(hyper.enemyDamageMult).toBeCloseTo(1.2, 10);

    const berserk = computePerkModifiers({ berserkMembrane: 1 });
    expect(berserk.secretionMult).toBeCloseTo(1.4, 10);
    expect(berserk.regenMult).toBeCloseTo(0.5, 10);
  });

  it('activates all 5 Synergy boolean flags and exercises all 17 PerkModifiers fields simultaneously', () => {
    const allActive: Partial<Record<PerkId, number>> = {
      hyperAntibodies: 2,
      rapidSecretion: 1,
      osmoticReserve: 1,
      genomicSiphon: 1,
      atpCatalyst: 1,
      criticalResonance: 1,
      cytokineOverload: 1,
      biofilmHarvest: 1,
      glassLysosome: 1,
      hyperMetabolism: 1,
      berserkMembrane: 1,
      pyrogenicLysis: 1,
      cryoShatter: 1,
      chainVampirism: 1,
      spikeFeedback: 1,
      tCellFrenzy: 1,
    };

    const mod = computePerkModifiers(allActive);
    expect(mod.damageMult).toBeCloseTo(1.25 ** 2 * 1.65, 10);
    expect(mod.secretionMult).toBeCloseTo(1.2 * 1.4, 10);
    expect(mod.critChanceAdd).toBe(8);
    expect(mod.critMultAdd).toBeCloseTo(0.4 + 0.8, 10);
    expect(mod.maxIntegrityMult).toBeCloseTo(1.3 * 0.75, 10);
    expect(mod.regenMult).toBeCloseTo(1.25 * 0.5, 10);
    expect(mod.lipidBarrierAdd).toBe(-12);
    expect(mod.dnaMult).toBeCloseTo(1.25 * 1.5, 10);
    expect(mod.atpMult).toBeCloseTo(1.3 * 1.6, 10);
    expect(mod.spawnRateMult).toBeCloseTo(1.45, 10);
    expect(mod.enemySpeedMult).toBeCloseTo(1.2, 10);
    expect(mod.enemyDamageMult).toBeCloseTo(1.2, 10);
    expect(mod.pyrogenicLysis).toBe(true);
    expect(mod.cryoShatter).toBe(true);
    expect(mod.chainVampirism).toBe(true);
    expect(mod.spikeFeedback).toBe(true);
    expect(mod.tCellFrenzy).toBe(true);

    // Every single one of the 17 fields changed away from default
    expect(Object.keys(mod)).toHaveLength(17);
    for (const key of Object.keys(mod) as Array<keyof typeof mod>) {
      expect(mod[key]).not.toBe(DEFAULT_PERK_MODIFIERS[key]);
    }
  });

  it('clamps stacks to maxStacks, floors floats, ignores invalid/unknown/inherited entries, and enforces safety floors', () => {
    const inherited = Object.create({ hyperAntibodies: 3 }) as Partial<Record<PerkId, number>>;
    expect(computePerkModifiers(inherited)).toEqual(DEFAULT_PERK_MODIFIERS);

    const messy = computePerkModifiers({
      hyperAntibodies: 99, // clamped to 3
      criticalResonance: 2.9, // floored to 2 (maxStacks 2)
      rapidSecretion: 0.9, // floored to 0 -> ignored
      osmoticReserve: -4,
      genomicSiphon: Number.NaN,
      atpCatalyst: Number.POSITIVE_INFINITY,
      cytokineOverload: 5, // maxStacks 1 -> applied once
      berserkMembrane: 5, // maxStacks 1 -> applied once
      ...({ fakePerk: 3 } as Record<string, number>),
    });

    expect(messy.damageMult).toBeCloseTo(1.25 ** 3 * 1.65, 10);
    expect(messy.critChanceAdd).toBe(16);
    expect(messy.critMultAdd).toBeCloseTo(0.8, 10);
    expect(messy.secretionMult).toBeCloseTo(1.4, 10);
    expect(messy.maxIntegrityMult).toBeCloseTo(0.75, 10);
    expect(messy.maxIntegrityMult).toBeGreaterThanOrEqual(0.25);
    expect(messy.regenMult).toBeCloseTo(0.5, 10);
    expect(messy.regenMult).toBeGreaterThanOrEqual(0.1);
    expect(messy.dnaMult).toBe(1);
    expect(messy.atpMult).toBe(1);
  });
});

describe('isPerkEligible(), getEligiblePerks(), and rollPerkDraftChoices()', () => {
  it('enforces OR prerequisites across all 5 Synergy perks', () => {
    const emptyCtx = { activePerks: {} };
    const baseEligible = getEligiblePerks(emptyCtx).map((p) => p.id);
    // 6 pure + 5 trade-off = 11 eligible with zero traits/responses/mutagens
    expect(baseEligible).toHaveLength(11);
    expect(isPerkEligible(PERK_MAP.pyrogenicLysis, emptyCtx)).toBe(false);
    expect(isPerkEligible(PERK_MAP.cryoShatter, emptyCtx)).toBe(false);
    expect(isPerkEligible(PERK_MAP.chainVampirism, emptyCtx)).toBe(false);
    expect(isPerkEligible(PERK_MAP.spikeFeedback, emptyCtx)).toBe(false);
    expect(isPerkEligible(PERK_MAP.tCellFrenzy, emptyCtx)).toBe(false);

    // 1. pyrogenicLysis: feverPulse >= 1
    expect(
      isPerkEligible(PERK_MAP.pyrogenicLysis, {
        activePerks: {},
        responseLevels: { feverPulse: 0 },
      }),
    ).toBe(false);
    expect(
      isPerkEligible(PERK_MAP.pyrogenicLysis, {
        activePerks: {},
        responseLevels: { feverPulse: 1 },
      }),
    ).toBe(true);

    // 2. cryoShatter: cytokineStorm >= 1 OR cryoViscosity equipped >= 1
    expect(
      isPerkEligible(PERK_MAP.cryoShatter, {
        activePerks: {},
        responseLevels: { cytokineStorm: 1 },
      }),
    ).toBe(true);
    expect(
      isPerkEligible(PERK_MAP.cryoShatter, {
        activePerks: {},
        equippedMutagens: [{ id: 'cryoViscosity', level: 1 }],
      }),
    ).toBe(true);
    expect(
      isPerkEligible(PERK_MAP.cryoShatter, {
        activePerks: {},
        equippedMutagens: [{ id: 'cryoViscosity', level: 0 }],
      }),
    ).toBe(false);

    // 3. chainVampirism: bounce trait
    expect(
      isPerkEligible(PERK_MAP.chainVampirism, {
        activePerks: {},
        unlockedTraits: { bounce: true },
      }),
    ).toBe(true);

    // 4. spikeFeedback: antigenSpikes trait
    expect(
      isPerkEligible(PERK_MAP.spikeFeedback, {
        activePerks: {},
        unlockedTraits: { antigenSpikes: true },
      }),
    ).toBe(true);

    // 5. tCellFrenzy: orbitingTCells trait OR tCellOverdrive equipped >= 1
    expect(
      isPerkEligible(PERK_MAP.tCellFrenzy, {
        activePerks: {},
        unlockedTraits: { orbitingTCells: true },
      }),
    ).toBe(true);
    expect(
      isPerkEligible(PERK_MAP.tCellFrenzy, {
        activePerks: {},
        equippedMutagens: [{ id: 'tCellOverdrive', level: 2 }],
      }),
    ).toBe(true);

    // Malformed null/undefined entries in equippedMutagens must not throw TypeError (C1-Adv1)
    expect(
      isPerkEligible(PERK_MAP.cryoShatter, {
        activePerks: {},
        equippedMutagens: [null as unknown as { id: 'cryoViscosity'; level: number }, undefined as unknown as { id: 'cryoViscosity'; level: number }],
      }),
    ).toBe(false);
    expect(
      isPerkEligible(PERK_MAP.cryoShatter, {
        activePerks: {},
        equippedMutagens: [
          null as unknown as { id: 'cryoViscosity'; level: number },
          { id: 'cryoViscosity', level: 1 },
        ],
      }),
    ).toBe(true);
  });

  it('excludes maxed perks and excludeIds (Set or Array)', () => {
    expect(
      isPerkEligible(PERK_MAP.hyperAntibodies, {
        activePerks: { hyperAntibodies: 2 },
      }),
    ).toBe(true);
    expect(
      isPerkEligible(PERK_MAP.hyperAntibodies, {
        activePerks: { hyperAntibodies: 3 },
      }),
    ).toBe(false);
    expect(
      isPerkEligible(PERK_MAP.hyperAntibodies, {
        activePerks: {},
        excludeIds: new Set<PerkId>(['hyperAntibodies']),
      }),
    ).toBe(false);
    expect(
      isPerkEligible(PERK_MAP.hyperAntibodies, {
        activePerks: {},
        excludeIds: ['hyperAntibodies'],
      }),
    ).toBe(false);
  });

  it('rolls 3 unique choices deterministically and handles boundary RNG values and exhausted pools safely', () => {
    const ctx = { activePerks: {} };

    // Boundary RNG values (0, 1, -1, NaN, Infinity) must produce 3 unique valid perks
    for (const constant of [0, 0.5, 1, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
      const choices = rollPerkDraftChoices(ctx, 3, () => constant);
      expect(choices).toHaveLength(3);
      expect(new Set(choices).size).toBe(3);
      for (const id of choices) {
        expect(VALID_PERK_IDS.has(id)).toBe(true);
      }
    }

    // Deterministic RNG repeatability
    const seqA = [0.1, 0.7, 0.99];
    const seqB = [0.1, 0.7, 0.99];
    let iA = 0;
    let iB = 0;
    const rollA = rollPerkDraftChoices(ctx, 3, () => seqA[iA++] ?? 0);
    const rollB = rollPerkDraftChoices(ctx, 3, () => seqB[iB++] ?? 0);
    expect(rollA).toEqual(rollB);
    expect(new Set(rollA).size).toBe(3);

    // count <= 0 or NaN returns empty
    expect(rollPerkDraftChoices(ctx, 0, () => 0.5)).toEqual([]);
    expect(rollPerkDraftChoices(ctx, -2, () => 0.5)).toEqual([]);
    expect(rollPerkDraftChoices(ctx, Number.NaN, () => 0.5)).toEqual([]);

    // Pool with < 3 remaining eligible perks returns exact remaining count with zero duplicates
    const almostMaxed: Partial<Record<PerkId, number>> = {};
    for (const def of PERK_DEFINITIONS) {
      if (def.id !== 'hyperAntibodies' && def.id !== 'atpCatalyst') {
        almostMaxed[def.id] = def.maxStacks;
      }
    }
    const twoLeft = rollPerkDraftChoices({ activePerks: almostMaxed }, 3, () => 0.4);
    expect(twoLeft).toHaveLength(2);
    expect(new Set(twoLeft)).toEqual(new Set(['hyperAntibodies', 'atpCatalyst']));

    // Pool with 0 eligible perks returns []
    const allMaxed: Partial<Record<PerkId, number>> = {};
    for (const def of PERK_DEFINITIONS) {
      allMaxed[def.id] = def.maxStacks;
    }
    expect(rollPerkDraftChoices({ activePerks: allMaxed }, 3, () => 0.5)).toEqual([]);
  });
});

describe('chooseSmartAutoPickPerk() — build-aware scoring and reasons', () => {
  it('favors synergy perks matching equipped Mutagens and Phenotype with descriptive reasons', () => {
    const cryoPick = chooseSmartAutoPickPerk(['hyperAntibodies', 'cryoShatter', 'atpCatalyst'], {
      phenotype: 'neutrophil',
      equippedMutagens: [{ id: 'cryoViscosity', level: 2 }],
    });
    expect(cryoPick?.perkId).toBe('cryoShatter');
    expect(cryoPick?.reason).toContain('Cryo-Viscosity');

    const nkPick = chooseSmartAutoPickPerk(['atpCatalyst', 'criticalResonance', 'osmoticReserve'], {
      phenotype: 'nkCell',
    });
    expect(nkPick?.perkId).toBe('criticalResonance');
    expect(nkPick?.reason).toContain('NK');

    const farmPick = chooseSmartAutoPickPerk(['atpCatalyst', 'genomicSiphon', 'osmoticReserve'], {
      equippedMutagens: [{ id: 'metabolicOverclock', level: 3 }],
    });
    expect(farmPick?.perkId).toBe('genomicSiphon');
    expect(farmPick?.reason).toContain('DNA');

    const tCellPick = chooseSmartAutoPickPerk(['rapidSecretion', 'tCellFrenzy', 'atpCatalyst'], {
      equippedMutagens: [{ id: 'tCellOverdrive', level: 2 }],
    });
    expect(tCellPick?.perkId).toBe('tCellFrenzy');
    expect(tCellPick?.reason).toContain('T-Cell');
  });

  it('prioritizes survivability and avoids risky trade-offs when Membrane Integrity is low', () => {
    const lowHpSafe = chooseSmartAutoPickPerk(
      ['cytokineOverload', 'osmoticReserve', 'hyperAntibodies'],
      {
        phenotype: 'nkCell',
        integrityRatio: 0.3,
      },
    );
    expect(lowHpSafe?.perkId).toBe('osmoticReserve');
    expect(lowHpSafe?.reason).toBe('Low-integrity safety');

    const lowHpAvoidTradeoff = chooseSmartAutoPickPerk(
      ['cytokineOverload', 'glassLysosome', 'hyperAntibodies'],
      {
        phenotype: 'nkCell',
        integrityRatio: 0.25,
      },
    );
    expect(lowHpAvoidTradeoff?.perkId).toBe('hyperAntibodies');
  });

  it('returns null when no offered choices are eligible', () => {
    expect(chooseSmartAutoPickPerk([], {})).toBeNull();
    expect(
      chooseSmartAutoPickPerk(['cytokineOverload'], { activePerks: { cytokineOverload: 1 } }),
    ).toBeNull();
  });
});
