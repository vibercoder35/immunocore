import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_PERK_MODIFIERS } from '../../src/data/perks';
import { PATHOGEN_TYPES } from '../../src/data/strains';
import type { PathogenType, StatId } from '../../src/data/types';
import { getPathogenBurstColor, Simulation } from '../../src/engine/simulation';
import {
  computeEffectiveStats,
  computeStatBreakdowns,
  getPhageSecretionMult,
  getPhageSecretionSlow,
  type StatsContext,
} from '../../src/engine/stats';
import { drawPathogenPreview } from '../../src/render/microbes';

function isPurpleHex(hex: string): boolean {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return false;
  const r = parseInt(m[1].slice(0, 2), 16);
  const g = parseInt(m[1].slice(2, 4), 16);
  const b = parseInt(m[1].slice(4, 6), 16);
  return r > 90 && b > 120 && g < Math.min(r, b) * 0.72;
}

function createMockCanvasContext(includeRoundRect: boolean): CanvasRenderingContext2D {
  const gradient = { addColorStop: vi.fn() };
  const mock: Record<string, unknown> = {
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    scale: vi.fn(),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    arc: vi.fn(),
    ellipse: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    fillRect: vi.fn(),
    setLineDash: vi.fn(),
    createRadialGradient: vi.fn(() => gradient),
    createLinearGradient: vi.fn(() => gradient),
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    lineDashOffset: 0,
  };
  if (includeRoundRect) {
    mock.roundRect = vi.fn();
  }
  return mock as unknown as CanvasRenderingContext2D;
}

describe('computeEffectiveStats() — M1 identity, PerkModifiers, new Research & Phage slow', () => {
  it('preserves bit-for-bit M1 stat values when activePerks is omitted/empty and new research is 0', () => {
    const baseCtx: StatsContext = {
      genomeLevels: { cytotoxicity: 8, secretionRate: 5, maxIntegrity: 6, lipidBarrier: 10 },
      runLevels: { cytotoxicity: 3, critChance: 4 },
      unlockedTraits: { bounce: true, orbitingTCells: true },
      researchLevels: { helixAmplification: 2, membraneReinforcement: 2 },
      equippedMutagens: [
        { id: 'cytotoxicSurge', level: 3 },
        { id: 'metabolicOverclock', level: 2 },
      ],
      adrenalineActive: true,
    };

    const omitted = computeEffectiveStats(baseCtx);
    const emptyPerks = computeEffectiveStats({ ...baseCtx, activePerks: {} });

    expect(emptyPerks).toEqual(omitted);
    expect(omitted.perks).toEqual(DEFAULT_PERK_MODIFIERS);
    expect(omitted.perkAutoPickUnlocked).toBe(false);
    expect(omitted.autonomicSlots).toBe(0);
    expect(omitted.autonomicCategoryUnlocked).toBe(false);

    // Cellular regen remains strictly 0 at Lv 0 even when regenMult > 1
    const regenLv0WithPerk = computeEffectiveStats({
      genomeLevels: {},
      runLevels: {},
      activePerks: { osmoticReserve: 3 },
    });
    expect(regenLv0WithPerk.cellularRegen).toBe(0);
  });

  it('applies all PerkModifiers accurately including caps, floors, and Chain Vampirism +1 bounce', () => {
    const base = computeEffectiveStats({
      genomeLevels: {
        cytotoxicity: 10,
        secretionRate: 10,
        critChance: 10,
        critMultiplier: 5,
        maxIntegrity: 10,
        cellularRegen: 10,
        lipidBarrier: 20,
        bounceCount: 2,
      },
      runLevels: {},
      unlockedTraits: { bounce: true },
      researchLevels: { helixAmplification: 2, membraneReinforcement: 3 },
      equippedMutagens: [{ id: 'cytotoxicSurge', level: 2 }],
    });

    const buffed = computeEffectiveStats({
      genomeLevels: {
        cytotoxicity: 10,
        secretionRate: 10,
        critChance: 10,
        critMultiplier: 5,
        maxIntegrity: 10,
        cellularRegen: 10,
        lipidBarrier: 20,
        bounceCount: 2,
      },
      runLevels: {},
      unlockedTraits: { bounce: true },
      researchLevels: { helixAmplification: 2, membraneReinforcement: 3 },
      equippedMutagens: [{ id: 'cytotoxicSurge', level: 2 }],
      activePerks: {
        hyperAntibodies: 2,
        cytokineOverload: 1,
        rapidSecretion: 1,
        berserkMembrane: 1,
        criticalResonance: 2,
        glassLysosome: 1,
        osmoticReserve: 1,
        genomicSiphon: 2,
        biofilmHarvest: 1,
        chainVampirism: 1,
      },
    });

    expect(buffed.cytotoxicity).toBeCloseTo(base.cytotoxicity * 1.25 ** 2 * 1.65, 8);
    expect(buffed.secretionRate).toBeCloseTo(base.secretionRate * 1.2 * 1.4, 8);
    expect(buffed.critChance).toBeCloseTo(base.critChance + 16, 8);
    expect(buffed.critMultiplier).toBeCloseTo(base.critMultiplier + 0.8 + 0.8, 8);
    expect(buffed.maxIntegrity).toBeCloseTo(base.maxIntegrity * 1.3 * 0.75, 8);
    expect(buffed.cellularRegen).toBeCloseTo(base.cellularRegen * 1.25 * 0.5, 8);
    expect(buffed.lipidBarrier).toBeCloseTo(base.lipidBarrier - 12, 8);
    expect(buffed.bounceCount).toBe(base.bounceCount + 1);
    expect(buffed.globalDnaMult).toBeCloseTo(base.globalDnaMult * 1.25 ** 2 * 1.5, 8);

    // Crit chance at maxLevel (70 -> 3 + 70 = 73%) + 2 stacks criticalResonance (+16%) = 89% (<= 95% cap)
    const critMax = computeEffectiveStats({
      genomeLevels: { critChance: 70 },
      runLevels: {},
      activePerks: { criticalResonance: 2 },
    });
    expect(critMax.critChance).toBe(89);
    expect(critMax.critChance).toBeLessThanOrEqual(95);

    // Lipid barrier negative trade-off floor at 0 and cap at lipidBarrierCap
    const barrierFloor = computeEffectiveStats({
      genomeLevels: { lipidBarrier: 5 }, // 4.5% - 12% -> floor 0
      runLevels: {},
      activePerks: { glassLysosome: 1 },
    });
    expect(barrierFloor.lipidBarrier).toBe(0);

    const barrierCap = computeEffectiveStats({
      genomeLevels: { lipidBarrier: 60 },
      runLevels: {},
      researchLevels: { membraneReinforcement: 5 },
    });
    expect(barrierCap.lipidBarrierCap).toBe(85);
    expect(barrierCap.lipidBarrier).toBeLessThanOrEqual(85);
  });

  it('derives perkAutoPickUnlocked, autonomicSlots (0..3), and autonomicCategoryUnlocked accurately', () => {
    const lv0 = computeEffectiveStats({ genomeLevels: {}, runLevels: {}, researchLevels: {} });
    expect(lv0.perkAutoPickUnlocked).toBe(false);
    expect(lv0.autonomicSlots).toBe(0);
    expect(lv0.autonomicCategoryUnlocked).toBe(false);

    const lv1 = computeEffectiveStats({
      genomeLevels: {},
      runLevels: {},
      researchLevels: { evolutionAutopick: 1, autonomicReflex: 1 },
    });
    expect(lv1.perkAutoPickUnlocked).toBe(true);
    expect(lv1.autonomicSlots).toBe(1);
    expect(lv1.autonomicCategoryUnlocked).toBe(false);

    const lv2 = computeEffectiveStats({
      genomeLevels: {},
      runLevels: {},
      researchLevels: { autonomicReflex: 2 },
    });
    expect(lv2.autonomicSlots).toBe(2);
    expect(lv2.autonomicCategoryUnlocked).toBe(false);

    const lv3 = computeEffectiveStats({
      genomeLevels: {},
      runLevels: {},
      researchLevels: { autonomicReflex: 3 },
    });
    expect(lv3.autonomicSlots).toBe(3);
    expect(lv3.autonomicCategoryUnlocked).toBe(true);

    // Over-level clamps cleanly at 3
    const lvOver = computeEffectiveStats({
      genomeLevels: {},
      runLevels: {},
      researchLevels: { autonomicReflex: 9 },
    });
    expect(lvOver.autonomicSlots).toBe(3);
    expect(lvOver.autonomicCategoryUnlocked).toBe(true);

    // Non-finite / non-number / sub-1 evolutionAutopick fails closed to false (C1-2)
    for (const badAutoPick of [
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
      Number.NaN,
      -1,
      0.9,
      '1' as unknown as number,
      true as unknown as number,
    ]) {
      const badRes = computeEffectiveStats({
        genomeLevels: {},
        runLevels: {},
        researchLevels: { evolutionAutopick: badAutoPick },
      });
      expect(badRes.perkAutoPickUnlocked).toBe(false);
    }
  });

  it('computes getPhageSecretionSlow() and getPhageSecretionMult() across 0..6, negative, and non-finite inputs', () => {
    expect(getPhageSecretionSlow(0)).toBe(0);
    expect(getPhageSecretionMult(0)).toBe(1);

    expect(getPhageSecretionSlow(1)).toBeCloseTo(0.12, 10);
    expect(getPhageSecretionMult(1)).toBeCloseTo(0.88, 10);

    expect(getPhageSecretionSlow(2)).toBeCloseTo(0.24, 10);
    expect(getPhageSecretionMult(2)).toBeCloseTo(0.76, 10);

    expect(getPhageSecretionSlow(3)).toBeCloseTo(0.36, 10);
    expect(getPhageSecretionMult(3)).toBeCloseTo(0.64, 10);

    expect(getPhageSecretionSlow(4)).toBeCloseTo(0.45, 10);
    expect(getPhageSecretionMult(4)).toBeCloseTo(0.55, 10);

    expect(getPhageSecretionSlow(6)).toBeCloseTo(0.45, 10);
    expect(getPhageSecretionMult(6)).toBeCloseTo(0.55, 10);

    // Negative and non-finite inputs fail closed to 0 slow / 1 mult
    for (const bad of [-1, -99, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(getPhageSecretionSlow(bad)).toBe(0);
      expect(getPhageSecretionMult(bad)).toBe(1);
    }
  });
});

describe('computeStatBreakdowns() — exact mathematical parity with computeEffectiveStats()', () => {
  it('returns 15 primary rows with no unlocked traits and 26 rows with all traits unlocked', () => {
    const minimal = computeStatBreakdowns({ genomeLevels: {}, runLevels: {} });
    expect(minimal).toHaveLength(15);

    const allTraits = computeStatBreakdowns({
      genomeLevels: {},
      runLevels: {},
      unlockedTraits: {
        knockback: true,
        multishot: true,
        bounce: true,
        antigenSpikes: true,
        phagocytosis: true,
        orbitingTCells: true,
        spontaneous: true,
      },
    });
    expect(allTraits).toHaveLength(26);
  });

  it('maintains 100% exact effectiveValue parity across rich builds, Adrenaline, Perks, Mutagens, and latched Phages', () => {
    const richCtx: StatsContext = {
      genomeLevels: {
        cytotoxicity: 12,
        secretionRate: 8,
        critChance: 15,
        critMultiplier: 6,
        detectionRange: 10,
        maxIntegrity: 14,
        cellularRegen: 9,
        lipidBarrier: 25,
        thickenedWall: 7,
        orbitingTCells: 2,
        bounceCount: 2,
        atpPerKillBonus: 4,
        dnaPerKillBonus: 5,
      },
      runLevels: {
        cytotoxicity: 4,
        secretionRate: 3,
        maxIntegrity: 5,
        bounceCount: 1,
      },
      unlockedTraits: {
        knockback: true,
        multishot: true,
        bounce: true,
        antigenSpikes: true,
        phagocytosis: true,
        orbitingTCells: true,
        spontaneous: true,
      },
      researchLevels: {
        helixAmplification: 4,
        membraneReinforcement: 3,
        cytoskeletalFlux: 2,
      },
      equippedMutagens: [
        { id: 'cytotoxicSurge', level: 4 },
        { id: 'metabolicOverclock', level: 3 },
        { id: 'tCellOverdrive', level: 4 },
      ],
      activePerks: {
        hyperAntibodies: 2,
        rapidSecretion: 1,
        criticalResonance: 1,
        glassLysosome: 1,
        cytokineOverload: 1,
        osmoticReserve: 1,
        biofilmHarvest: 1,
        chainVampirism: 1,
      },
      adrenalineActive: true,
      adrenalineBoostMult: 1.55,
    };

    const computed = computeEffectiveStats(richCtx);
    const breakdownsNoPhage = computeStatBreakdowns(richCtx);

    for (const row of breakdownsNoPhage) {
      expect(row.label.length).toBeGreaterThan(0);
      expect(row.factors.length).toBeGreaterThanOrEqual(1);
      expect(row.formattedValue.length).toBeGreaterThan(0);

      if (row.statId === 'globalDnaMult') {
        expect(row.effectiveValue).toBe(computed.globalDnaMult);
      } else {
        expect(row.effectiveValue).toBe(computed[row.statId as StatId]);
      }
    }

    // Verify Chain Vampirism factor is surfaced on bounceCount row
    const bounceRow = breakdownsNoPhage.find((r) => r.statId === 'bounceCount')!;
    expect(bounceRow.effectiveValue).toBe(computed.bounceCount);
    expect(bounceRow.factors.some((f) => f.source === 'Adaptive Perks')).toBe(true);

    // Verify latched Phage runtime slow modifies secretionRate row exactly and adds factor
    const breakdownsWithPhages = computeStatBreakdowns(richCtx, { latchedPhageCount: 3 });
    const secRow = breakdownsWithPhages.find((r) => r.statId === 'secretionRate')!;
    expect(secRow.effectiveValue).toBeCloseTo(computed.secretionRate * getPhageSecretionMult(3), 10);
    expect(secRow.factors.some((f) => f.source === 'Parasitic Phage' && f.detail.includes('-36%'))).toBe(true);
  });
});

describe('Microbe preview & burst color smoke tests across all 8 PathogenTypes', () => {
  it('draws drawPathogenPreview without error across all 8 types both with and without ctx.roundRect', () => {
    for (const hasRoundRect of [true, false]) {
      for (const type of PATHOGEN_TYPES) {
        const ctx = createMockCanvasContext(hasRoundRect);
        expect(() => drawPathogenPreview(ctx, type, 1.25, 32, 32, 64)).not.toThrow();
        expect(ctx.save).toHaveBeenCalled();
        expect(ctx.translate).toHaveBeenCalledWith(32, 32);
        expect(ctx.scale).toHaveBeenCalled();
        expect(ctx.restore).toHaveBeenCalled();
      }
    }
  });

  it('returns distinct valid non-purple dark-field burst hex colors for all 8 PathogenTypes', () => {
    const colors = PATHOGEN_TYPES.map((t: PathogenType) => getPathogenBurstColor(t));
    for (const hex of colors) {
      expect(hex).toMatch(/^#[0-9a-f]{6}$/i);
      expect(isPurpleHex(hex)).toBe(false);
    }
    expect(new Set(colors).size).toBe(8);
  });

  it('guards non-finite time (NaN / ±Infinity) in drawPathogenPreview with zero NaN canvas arguments (C2-Adv2)', () => {
    const spyKeys = [
      'translate',
      'rotate',
      'scale',
      'moveTo',
      'lineTo',
      'arc',
      'ellipse',
      'roundRect',
      'fillRect',
      'createRadialGradient',
      'createLinearGradient',
    ] as const;

    for (const badTime of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      for (const type of PATHOGEN_TYPES) {
        const ctx = createMockCanvasContext(true);
        expect(() => drawPathogenPreview(ctx, type, badTime, 32, 32, 64)).not.toThrow();

        const record = ctx as unknown as Record<string, ReturnType<typeof vi.fn>>;
        for (const key of spyKeys) {
          for (const callArgs of record[key].mock.calls) {
            for (const arg of callArgs) {
              if (typeof arg === 'number') {
                expect(Number.isFinite(arg)).toBe(true);
              }
            }
          }
        }
      }
    }
  });

  it('resets burnDps alongside new entity fields inside Simulation pathogens pool resetFn (C2-Adv1)', () => {
    const sim = new Simulation();
    const p = sim.pathogens.acquire()!;
    p.burnDps = 77;
    p.burnTimer = 4;
    p.isDaughter = true;
    p.auraDr = 0.38;
    p.latched = true;
    p.bossPhaseTriggered = true;
    p.bossTelegraphTimer = 1.2;
    p.bossArmorTimer = 4;
    p.bossPhaseKind = 'viralShed';

    sim.pathogens.releaseAt(0);
    const recycled = sim.pathogens.acquire()!;
    expect(recycled).toBe(p);
    expect(recycled.burnDps).toBe(0);
    expect(recycled.burnTimer).toBe(0);
    expect(recycled.isDaughter).toBe(false);
    expect(recycled.auraDr).toBe(0);
    expect(recycled.latched).toBe(false);
    expect(recycled.bossPhaseTriggered).toBe(false);
    expect(recycled.bossTelegraphTimer).toBe(0);
    expect(recycled.bossArmorTimer).toBe(0);
    expect(recycled.bossPhaseKind).toBe('none');
  });
});
