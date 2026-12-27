import { afterEach, describe, expect, it, vi } from 'vitest';
import { getWaveBaseAtpPerKill, STRAINS } from '../../src/data/strains';
import type { PathogenType } from '../../src/data/types';
import { computeBulkPurchase, evaluateStatValue, STAT_MAP } from '../../src/data/upgrades';
import { Simulation } from '../../src/engine/simulation';

interface SimTestHooks {
  spawnPathogen(type: PathogenType): void;
}

function getSimHooks(sim: Simulation): SimTestHooks {
  return sim as unknown as SimTestHooks;
}

function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('simulation baseline economy, balance locks, and long-run invariants', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('computes bulk purchase costs and monotonic stat scaling accurately', () => {
    const cyto = STAT_MAP.cytotoxicity;

    const x1 = computeBulkPurchase(cyto, 0, 0, 100, 1, 'atp');
    expect(x1.count).toBe(1);
    expect(x1.totalCost).toBe(16);
    expect(x1.canAfford).toBe(true);

    const x5 = computeBulkPurchase(cyto, 0, 0, 1000, 5, 'atp');
    expect(x5.count).toBe(5);
    expect(x5.canAfford).toBe(true);
    expect(x5.totalCost).toBeGreaterThan(x1.totalCost);

    const maxInfo = computeBulkPurchase(cyto, 0, 0, 50, 'MAX', 'atp');
    expect(maxInfo.count).toBeGreaterThanOrEqual(2);
    expect(maxInfo.totalCost).toBeLessThanOrEqual(50);
    expect(maxInfo.canAfford).toBe(true);

    const maxed = computeBulkPurchase(STAT_MAP.orbitingTCells, 3, 3, 99999, 5, 'atp');
    expect(maxed.isMaxed).toBe(true);
    expect(maxed.canAfford).toBe(false);

    expect(evaluateStatValue(cyto, 5)).toBeGreaterThan(evaluateStatValue(cyto, 0));
  });

  it('enforces early-game balance locks (0/s base regen and 1 ATP Wave 1 kill reward)', () => {
    expect(STAT_MAP.cellularRegen.baseValue).toBe(0);
    expect(evaluateStatValue(STAT_MAP.cellularRegen, 0)).toBe(0);
    expect(evaluateStatValue(STAT_MAP.cellularRegen, 1)).toBeGreaterThan(0);
    expect(getWaveBaseAtpPerKill(1, STRAINS[0])).toBe(1);
    expect(getWaveBaseAtpPerKill(2, STRAINS[0])).toBeGreaterThan(1);
  });

  it('starts a fresh Lv-0 run with 0 regen and grants exactly 1 ATP for a Wave 1 Bacillus kill', () => {
    vi.spyOn(Math, 'random').mockImplementation(createSeededRng(1001));

    const checkSim = new Simulation();
    checkSim.startRun({ strainId: 1, genomeLevels: {}, unlockedTraits: {} });
    expect(checkSim.stats.cellularRegen).toBe(0);

    checkSim.pathogens.clear();
    checkSim.atp = 0;
    checkSim.wave = 1;
    checkSim.waveElapsed = 0;

    getSimHooks(checkSim).spawnPathogen('bacillus');
    const spawned = checkSim.pathogens.active[0];
    expect(spawned).toBeDefined();
    expect(spawned.atpReward).toBe(1);

    checkSim.damagePathogen(0, 999999, false, spawned.x, spawned.y, '#fff');
    expect(checkSim.atp).toBe(1);
  });

  it('keeps 5x fresh Lv-0 Run 1 trials within the Wave 2-6 survival envelope', () => {
    const seeds = [101, 202, 303, 404, 505];
    const rngSpy = vi.spyOn(Math, 'random');
    const results: Array<{ wave: number; kills: number; dna: number; atp: number; dur: number }> = [];

    for (const seed of seeds) {
      rngSpy.mockImplementation(createSeededRng(seed));

      let summaryWave = 1;
      let summaryKills = 0;
      let summaryDna = 0;
      let summaryDur = 0;
      const freshSim = new Simulation({
        onRunEnd: (s) => {
          summaryWave = s.waveReached;
          summaryKills = s.kills;
          summaryDna = s.totalDnaEarned;
          summaryDur = s.duration;
        },
      });
      freshSim.startRun({
        strainId: 1,
        genomeLevels: {},
        unlockedTraits: {},
      });

      for (let i = 0; i < 300 * 60; i++) {
        freshSim.step(1 / 60);
        if (freshSim.ended) break;
      }

      expect(freshSim.ended).toBe(true);
      results.push({
        wave: summaryWave,
        kills: summaryKills,
        dna: Math.round(summaryDna * 10) / 10,
        atp: Math.round(freshSim.atp),
        dur: Math.round(summaryDur),
      });
    }

    for (const r of results) {
      expect(r.wave).toBeGreaterThanOrEqual(2);
      expect(r.wave).toBeLessThanOrEqual(6);
      expect(r.kills).toBeGreaterThan(0);
      expect(r.dna).toBeGreaterThan(0);
      expect(r.dur).toBeGreaterThan(0);
      expect(Number.isFinite(r.atp)).toBe(true);
    }

    const avgWave = results.reduce((sum, r) => sum + r.wave, 0) / results.length;
    const avgDna = results.reduce((sum, r) => sum + r.dna, 0) / results.length;
    expect(avgWave).toBeGreaterThanOrEqual(2);
    expect(avgWave).toBeLessThanOrEqual(6);
    expect(avgDna).toBeGreaterThan(0);
  });

  it('runs a 300s mid-game simulation across Waves 1-12+ with Boss, Amoeba, T-Cells, all 3 Responses, and zero NaN', () => {
    vi.spyOn(Math, 'random').mockImplementation(createSeededRng(20260101));

    let bossSpawned = false;
    let tCellSlices = 0;
    const responsesTriggered = new Set<string>();
    let wavesCompleted = 0;
    let sawAmoeba = false;
    let maxWave = 1;

    const sim = new Simulation({
      onBossSpawn: (w) => {
        if (w % 10 === 0) bossSpawned = true;
      },
      onTCellSlice: () => {
        tCellSlices++;
      },
      onResponseTrigger: (id) => {
        responsesTriggered.add(id);
      },
      onWaveComplete: (w) => {
        wavesCompleted = Math.max(wavesCompleted, w);
      },
    });

    sim.startRun({
      strainId: 1,
      genomeLevels: {
        cytotoxicity: 18,
        secretionRate: 10,
        maxIntegrity: 22,
        cellularRegen: 15,
        lipidBarrier: 12,
        thickenedWall: 10,
        detectionRange: 14,
        orbitingTCells: 1,
      },
      unlockedTraits: {
        orbitingTCells: true,
        multishot: true,
        bounce: true,
        knockback: true,
        antigenSpikes: true,
        phagocytosis: true,
        spontaneous: true,
      },
      researchLevels: {
        acceleratedCulture: 2,
        primedCytoplasm: 3,
        cytoskeletalFlux: 2,
        helixAmplification: 1,
        adaptiveTargeting: 1,
        membraneReinforcement: 2,
      },
      responseLevels: {
        feverPulse: 2,
        cytokineStorm: 2,
        adrenalineSurge: 2,
      },
    });

    let nonFiniteIssue: string | null = null;
    for (let i = 0; i < 300 * 60; i++) {
      sim.step(1 / 60);
      if (sim.wave > maxWave) maxWave = sim.wave;

      for (const p of sim.pathogens.active) {
        if (p.type === 'amoeba') sawAmoeba = true;
        if (!Number.isFinite(p.hp) || !Number.isFinite(p.x) || !Number.isFinite(p.y)) {
          nonFiniteIssue = `frame ${i}: pathogen ${p.id} non-finite (hp=${p.hp}, x=${p.x}, y=${p.y})`;
          break;
        }
      }
      if (nonFiniteIssue) break;

      for (const pr of sim.projectiles.active) {
        if (!Number.isFinite(pr.x) || !Number.isFinite(pr.y)) {
          nonFiniteIssue = `frame ${i}: projectile non-finite (x=${pr.x}, y=${pr.y})`;
          break;
        }
      }
      if (nonFiniteIssue) break;

      if (
        !Number.isFinite(sim.atp) ||
        !Number.isFinite(sim.dnaEarned) ||
        !Number.isFinite(sim.integrity)
      ) {
        nonFiniteIssue = `frame ${i}: sim state non-finite (atp=${sim.atp}, dna=${sim.dnaEarned}, integrity=${sim.integrity})`;
        break;
      }

      if (sim.ended) break;
    }

    expect(nonFiniteIssue).toBeNull();
    expect(maxWave).toBeGreaterThanOrEqual(12);
    expect(wavesCompleted).toBeGreaterThanOrEqual(11);
    expect(bossSpawned).toBe(true);
    expect(sawAmoeba).toBe(true);
    expect(tCellSlices).toBeGreaterThan(0);
    expect(responsesTriggered).toEqual(new Set(['feverPulse', 'cytokineStorm', 'adrenalineSurge']));
  });
});
