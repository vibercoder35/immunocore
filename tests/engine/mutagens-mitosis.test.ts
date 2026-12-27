import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getBossPlasmidReward,
  getEligibleSynthesisPool,
  getMilestonePlasmidReward,
  getMutagenLevel,
  getMutagenProgress,
  MUTAGEN_COPY_THRESHOLDS,
  MUTAGEN_DEFINITIONS,
  MUTAGEN_MAX_COPIES,
  rollSynthesisMutagen,
} from '../../src/data/mutagens';
import type { MutagenId, RunSummary } from '../../src/data/types';
import {
  CORE_RADIUS,
  Simulation,
  type PathogenEntity,
  type ProjectileEntity,
} from '../../src/engine/simulation';

type CoreDamageResult = 'ok' | 'mitosis' | 'ended';

interface SimulationPrivateInternals {
  waveSpawnedCount: number;
  applyCoreDamage(rawDamage: number): CoreDamageResult;
}

function simInternals(sim: Simulation): SimulationPrivateInternals {
  return sim as unknown as SimulationPrivateInternals;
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

function acquirePathogen(
  sim: Simulation,
  overrides: Partial<PathogenEntity> & Pick<PathogenEntity, 'id' | 'type' | 'x' | 'y'>,
): PathogenEntity {
  const e = sim.pathogens.acquire();
  if (!e) {
    throw new Error('Failed to acquire pathogen from pool');
  }
  e.id = overrides.id;
  e.type = overrides.type;
  e.x = overrides.x;
  e.y = overrides.y;
  e.vx = overrides.vx ?? 0;
  e.vy = overrides.vy ?? 0;
  e.knockVx = overrides.knockVx ?? 0;
  e.knockVy = overrides.knockVy ?? 0;
  e.radius = overrides.radius ?? 10;
  e.hp = overrides.hp ?? 100;
  e.maxHp = overrides.maxHp ?? e.hp;
  e.damage = overrides.damage ?? 0;
  e.speed = overrides.speed ?? 0;
  e.atpReward = overrides.atpReward ?? 1;
  e.dnaReward = overrides.dnaReward ?? 1;
  e.angle = overrides.angle ?? 0;
  e.phase = overrides.phase ?? 0;
  e.attackTimer = overrides.attackTimer ?? 99;
  e.hitFlash = overrides.hitFlash ?? 0;
  e.burnTimer = overrides.burnTimer ?? 0;
  e.burnDps = overrides.burnDps ?? 0;
  e.slowTimer = overrides.slowTimer ?? 0;
  e.tCellCooldown = overrides.tCellCooldown ?? 0;
  return e;
}

function acquireProjectile(
  sim: Simulation,
  overrides: Partial<ProjectileEntity> &
    Pick<ProjectileEntity, 'fromEnemy' | 'x' | 'y' | 'vx' | 'vy'>,
): ProjectileEntity {
  const pr = sim.projectiles.acquire();
  if (!pr) {
    throw new Error('Failed to acquire projectile from pool');
  }
  pr.fromEnemy = overrides.fromEnemy;
  pr.x = overrides.x;
  pr.y = overrides.y;
  pr.prevX = overrides.prevX ?? overrides.x;
  pr.prevY = overrides.prevY ?? overrides.y;
  pr.vx = overrides.vx;
  pr.vy = overrides.vy;
  pr.radius = overrides.radius ?? (overrides.fromEnemy ? 4.6 : 4);
  pr.damage = overrides.damage ?? 1;
  pr.isCrit = overrides.isCrit ?? false;
  pr.life = overrides.life ?? 2.0;
  pr.bouncesLeft = overrides.bouncesLeft ?? 0;
  pr.hitIds.length = 0;
  return pr;
}

describe('Mutagen copy thresholds, synthesis pool, and Plasmid scaling', () => {
  it('enforces copy thresholds, level curve, pool exhaustion, and deterministic rarity tiers', () => {
    expect(MUTAGEN_COPY_THRESHOLDS).toEqual([1, 2, 4, 8, 15]);
    expect(MUTAGEN_MAX_COPIES).toBe(15);
    expect(MUTAGEN_DEFINITIONS).toHaveLength(12);

    expect(getMutagenLevel(-1)).toBe(0);
    expect(getMutagenLevel(0)).toBe(0);
    expect(getMutagenLevel(1)).toBe(1);
    expect(getMutagenLevel(2)).toBe(2);
    expect(getMutagenLevel(3)).toBe(2);
    expect(getMutagenLevel(4)).toBe(3);
    expect(getMutagenLevel(7)).toBe(3);
    expect(getMutagenLevel(8)).toBe(4);
    expect(getMutagenLevel(14)).toBe(4);
    expect(getMutagenLevel(15)).toBe(5);
    expect(getMutagenLevel(99)).toBe(5);

    const maxedProgress = getMutagenProgress(15);
    expect(maxedProgress.isMaxed).toBe(true);
    expect(maxedProgress.level).toBe(5);
    expect(maxedProgress.progressRatio).toBe(1);

    const allMax: Partial<Record<MutagenId, number>> = {};
    for (const def of MUTAGEN_DEFINITIONS) {
      allMax[def.id] = MUTAGEN_MAX_COPIES;
    }
    expect(getEligibleSynthesisPool(allMax)).toHaveLength(0);
    expect(rollSynthesisMutagen(allMax, () => 0.5)).toBeNull();

    const onlyOneLeft: Partial<Record<MutagenId, number>> = { ...allMax, cellularMitosis: 14 };
    expect(getEligibleSynthesisPool(onlyOneLeft)).toHaveLength(1);
    expect(rollSynthesisMutagen(onlyOneLeft, () => 0.5)?.id).toBe('cellularMitosis');

    // Deterministic rarity tier rolls (common: 60%, rare: 30%, epic: 10%)
    expect(rollSynthesisMutagen({}, () => 0.0)?.rarity).toBe('common');
    expect(rollSynthesisMutagen({}, () => 0.65)?.rarity).toBe('rare');
    expect(rollSynthesisMutagen({}, () => 0.95)?.rarity).toBe('epic');
  });

  it('scales Boss and Milestone Plasmid rewards monotonically by strain and wave', () => {
    const bS1 = getBossPlasmidReward(10, 1);
    const bS2 = getBossPlasmidReward(10, 2);
    expect(bS1).toBe(3);
    expect(bS2).toBe(7);
    expect(bS2).toBeGreaterThan(bS1);
    expect(getBossPlasmidReward(20, 1)).toBeGreaterThan(getBossPlasmidReward(10, 1));
    expect(getBossPlasmidReward(30, 1)).toBeGreaterThan(getBossPlasmidReward(20, 1));

    const msS1W50 = getMilestonePlasmidReward(1, 50);
    const msS2W50 = getMilestonePlasmidReward(2, 50);
    expect(msS1W50).toBe(15);
    expect(msS2W50).toBe(33);
    expect(msS2W50).toBeGreaterThan(msS1W50);
    expect(getMilestonePlasmidReward(1, 100)).toBeGreaterThan(msS1W50);
    expect(getMilestonePlasmidReward(1, 150)).toBeGreaterThan(getMilestonePlasmidReward(1, 100));
  });
});

describe('All 8 Mutagens in Simulation & Cellular Mitosis pool integrity (Tests A-H)', () => {
  beforeEach(() => {
    vi.spyOn(Math, 'random').mockImplementation(createSeededRng(0x1337c0de));
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('Section 4A: applies Cytotoxic Surge, Metabolic Overclock, Hyper-Proliferation, and T-Cell Overdrive', () => {
    const baseSim = new Simulation();
    baseSim.startRun({ strainId: 1, genomeLevels: {}, unlockedTraits: {} });

    const buffSim = new Simulation();
    buffSim.startRun({
      strainId: 1,
      genomeLevels: {},
      unlockedTraits: {},
      equippedMutagens: [
        { id: 'hyperProliferation', level: 5 },
        { id: 'cytotoxicSurge', level: 5 },
        { id: 'metabolicOverclock', level: 5 },
        { id: 'tCellOverdrive', level: 4 },
        { id: 'cryoViscosity', level: 5 },
      ],
    });

    expect(Math.abs(buffSim.stats.cytotoxicity / baseSim.stats.cytotoxicity - 2.25)).toBeLessThan(0.001);
    expect(Math.abs(buffSim.stats.globalDnaMult / baseSim.stats.globalDnaMult - 1.6)).toBeLessThan(0.001);
    expect(Math.abs(buffSim.stats.mutagens.spawnRateMult - 1.7)).toBeLessThan(0.001);
    expect(Math.abs(buffSim.stats.mutagens.killResourceMult - 1.65)).toBeLessThan(0.001);
    expect(buffSim.stats.orbitingTCells).toBe(2);
    expect(buffSim.stats.tCellOrbitSpeed).toBeGreaterThan(baseSim.stats.tCellOrbitSpeed * 1.41);
  });

  it('Section 4B: slows pathogens inside Detection Perimeter with Cryo-Viscosity Lv5', () => {
    const cryoSim = new Simulation();
    cryoSim.startRun({
      strainId: 1,
      genomeLevels: {},
      unlockedTraits: {},
      equippedMutagens: [{ id: 'cryoViscosity', level: 5 }],
    });
    cryoSim.pathogens.clear();

    const p = acquirePathogen(cryoSim, {
      id: 9001,
      type: 'bacillus',
      x: 60,
      y: 0,
      radius: 10,
      hp: 1000,
      maxHp: 1000,
      damage: 0,
      speed: 40,
      attackTimer: 10,
    });

    cryoSim.stats.cytotoxicity = 0.001;
    cryoSim.stats.orbitingTCells = 0;
    cryoSim.step(1 / 60);

    const expectedVx = -40 * (1 - 0.35);
    expect(Math.abs(p.vx - expectedVx)).toBeLessThan(0.05);
  });

  it('Section 4C: deals Lysis Cascade AoE on crit kill without infinite recursion', () => {
    const cascadeSim = new Simulation();
    cascadeSim.startRun({
      strainId: 1,
      genomeLevels: {},
      unlockedTraits: {},
      equippedMutagens: [{ id: 'lysisCascade', level: 5 }],
    });
    cascadeSim.pathogens.clear();

    acquirePathogen(cascadeSim, { id: 1, type: 'bacillus', x: 50, y: 0, hp: 10 });
    const neighbor = acquirePathogen(cascadeSim, { id: 2, type: 'bacillus', x: 80, y: 0, hp: 100 });

    cascadeSim.damagePathogen(0, 100, true, 50, 0, '#f5c249');
    expect(cascadeSim.kills).toBe(1);
    expect(Math.abs(neighbor.hp - 40)).toBeLessThan(0.01);

    // Non-recursion verification: if cascade kills neighbor, farNeighbor within 54u of neighbor (>64u from primary) takes 0 dmg
    const noRecurseSim = new Simulation();
    noRecurseSim.startRun({
      strainId: 1,
      genomeLevels: {},
      unlockedTraits: {},
      equippedMutagens: [{ id: 'lysisCascade', level: 5 }],
    });
    noRecurseSim.pathogens.clear();

    acquirePathogen(noRecurseSim, { id: 10, type: 'bacillus', x: 50, y: 0, hp: 10 });
    acquirePathogen(noRecurseSim, { id: 11, type: 'bacillus', x: 80, y: 0, hp: 10 });
    const farNeighbor = acquirePathogen(noRecurseSim, {
      id: 12,
      type: 'bacillus',
      x: 120,
      y: 0,
      hp: 100,
    });

    noRecurseSim.damagePathogen(0, 100, true, 50, 0, '#f5c249');
    expect(noRecurseSim.kills).toBe(2);
    expect(farNeighbor.hp).toBe(100);
  });

  it('Section 4D: absorbs core damage with Symbiotic Shield and refills every 3 waves', () => {
    const shSim = new Simulation();
    shSim.startRun({
      strainId: 1,
      genomeLevels: { maxIntegrity: 5 },
      unlockedTraits: {},
      equippedMutagens: [{ id: 'symbioticShield', level: 5 }],
    });

    const maxHp = shSim.stats.maxIntegrity;
    expect(Math.abs(shSim.maxShield - maxHp * 0.45)).toBeLessThan(0.01);
    expect(shSim.shield).toBe(shSim.maxShield);

    const startShield = shSim.shield;
    const hitRes = simInternals(shSim).applyCoreDamage(20);
    expect(hitRes).toBe('ok');
    expect(shSim.shield).toBeLessThan(startShield);
    expect(shSim.integrity).toBe(maxHp);

    shSim.shield = 0;
    shSim.wave = 3;
    shSim.waveElapsed = 24.1;
    shSim.step(1 / 60);
    expect(Math.abs(shSim.shield - shSim.maxShield)).toBeLessThan(0.01);
  });

  it('Section 4E: triggers Cellular Mitosis once per run with 3.5s invuln, non-boss purge, and ends on second lethal hit', () => {
    let mitosisCount = 0;
    const onRunEnd = vi.fn<(summary: RunSummary) => void>();

    const mitSim = new Simulation({
      onMitosisTrigger: () => {
        mitosisCount++;
      },
      onRunEnd,
    });
    mitSim.startRun({
      strainId: 1,
      genomeLevels: { maxIntegrity: 10 },
      unlockedTraits: {},
      equippedMutagens: [{ id: 'cellularMitosis', level: 1 }],
    });
    mitSim.pathogens.clear();

    acquirePathogen(mitSim, { id: 10, type: 'bacillus', x: 120, y: 0, radius: 10, hp: 9999 });
    acquirePathogen(mitSim, { id: 11, type: 'superbug', x: 120, y: 0, radius: 26, hp: 99999 });

    const firstHit = simInternals(mitSim).applyCoreDamage(999999);
    expect(firstHit).toBe('mitosis');
    expect(mitosisCount).toBe(1);
    expect(mitSim.ended).toBe(false);
    expect(mitSim.mitosisUsed).toBe(true);
    expect(Math.abs(mitSim.integrity - mitSim.stats.maxIntegrity * 0.5)).toBeLessThan(0.05);
    expect(mitSim.mitosisInvulnTimer).toBeGreaterThanOrEqual(3.4);
    expect(mitSim.pathogens.active.filter((x) => x.type !== 'superbug')).toHaveLength(0);
    expect(mitSim.pathogens.active.filter((x) => x.type === 'superbug')).toHaveLength(1);

    // Invulnerability window blocks lethal damage
    const invulnHit = simInternals(mitSim).applyCoreDamage(999999);
    expect(invulnHit).toBe('ok');
    expect(mitSim.ended).toBe(false);

    // Second lethal hit after invuln expires ends the run
    mitSim.mitosisInvulnTimer = 0;
    const fatalHit = simInternals(mitSim).applyCoreDamage(999999);
    expect(fatalHit).toBe('ended');
    expect(mitSim.ended).toBe(true);
    expect(onRunEnd).toHaveBeenCalledTimes(1);
    expect(onRunEnd.mock.calls[0][0].strainId).toBe(1);
  });

  it('Section 4F: awards Wave 50 Strain 2 milestone Plasmids once and prevents double-claim', () => {
    let milestoneGained = 0;
    const msSim = new Simulation({
      onWaveComplete: (_w, _s, mp) => {
        milestoneGained = mp;
      },
    });
    msSim.startRun({ strainId: 2, genomeLevels: {}, unlockedTraits: {}, claimedMilestones: [] });

    msSim.wave = 50;
    msSim.waveElapsed = 24.1;
    msSim.step(1 / 60);

    const expectedMs = getMilestonePlasmidReward(2, 50);
    expect(milestoneGained).toBe(expectedMs);
    expect(msSim.getClaimedMilestones()).toContain('2:50');
    expect(msSim.plasmidsFromMilestones).toBe(expectedMs);

    // Repeat Wave 50 completion must not pay out twice
    msSim.wave = 50;
    msSim.waveElapsed = 24.1;
    milestoneGained = 0;
    msSim.step(1 / 60);
    expect(milestoneGained).toBe(0);
    expect(msSim.plasmidsFromMilestones).toBe(expectedMs);
  });

  it('Test G: survives melee Cellular Mitosis inside sim.step() with Antigen Spikes Lv5 without pool corruption', () => {
    let mitosisCountG = 0;
    let shotsG = 0;
    const simG = new Simulation({
      onMitosisTrigger: () => {
        mitosisCountG++;
      },
      onShoot: () => {
        shotsG++;
      },
    });
    simG.startRun({
      strainId: 1,
      genomeLevels: { antigenSpikes: 5 },
      unlockedTraits: { antigenSpikes: true },
      equippedMutagens: [{ id: 'cellularMitosis', level: 1 }],
    });
    simG.setSpawnRadius(170);
    simG.pathogens.clear();
    simG.integrity = 1;

    for (let k = 0; k < 6; k++) {
      const ang = (k / 6) * Math.PI * 2;
      acquirePathogen(simG, {
        id: 100 + k,
        type: 'bacillus',
        radius: 8,
        x: Math.cos(ang) * (CORE_RADIUS + 8),
        y: Math.sin(ang) * (CORE_RADIUS + 8),
        hp: 500,
        maxHp: 500,
        damage: 50,
        speed: 20,
        attackTimer: 0,
      });
    }

    const bossG = acquirePathogen(simG, {
      id: 999,
      type: 'superbug',
      radius: 26,
      x: 130,
      y: 0,
      hp: 99999,
      maxHp: 99999,
      damage: 0,
      speed: 10,
      attackTimer: 99,
    });
    const initialBossX = bossG.x;

    let checkedPurgeG = false;
    for (let tick = 0; tick < 300; tick++) {
      simG.step(1 / 60);
      expect(simG.pathogens.active.some((e) => !e)).toBe(false);
      expect(simG.projectiles.active.some((e) => !e)).toBe(false);

      if (mitosisCountG === 1 && !checkedPurgeG) {
        checkedPurgeG = true;
        const remainingInitial = simG.pathogens.active.filter((e) => e.id >= 100 && e.id < 106);
        expect(remainingInitial).toHaveLength(0);
        expect(simG.pathogens.active.some((e) => e.id === 999)).toBe(true);
        // Antigen Spikes must NOT have reflected damage onto stale index / surviving boss
        expect(bossG.hp).toBe(99999);
        expect(simG.mitosisUsed).toBe(true);
        expect(simG.mitosisInvulnTimer).toBeGreaterThanOrEqual(3.4);
        expect(new Set(simG.pathogens.active).size).toBe(simG.pathogens.active.length);
      }
    }

    expect(checkedPurgeG).toBe(true);
    expect(mitosisCountG).toBe(1);
    expect(simG.ended).toBe(false);
    expect(simInternals(simG).waveSpawnedCount).toBeGreaterThan(0);
    expect(bossG.x).not.toBe(initialBossX);
    expect(shotsG).toBeGreaterThan(0);
  });

  it('Test G (stale-index aliasing): melee Mitosis at index 0 never reflects Antigen Spikes onto swapped-in boss', () => {
    let mitosisCount = 0;
    const sim = new Simulation({
      onMitosisTrigger: () => {
        mitosisCount++;
      },
    });
    sim.startRun({
      strainId: 1,
      genomeLevels: { antigenSpikes: 5 },
      unlockedTraits: { antigenSpikes: true },
      equippedMutagens: [{ id: 'cellularMitosis', level: 1 }],
    });
    sim.setSpawnRadius(170);
    sim.pathogens.clear();
    sim.projectiles.clear();
    sim.integrity = 1;

    // Index 0: melee bacillus triggering Mitosis on tick 0; Index 1: surviving boss swapped into active[0]
    acquirePathogen(sim, {
      id: 100,
      type: 'bacillus',
      radius: 8,
      x: CORE_RADIUS + 8,
      y: 0,
      hp: 500,
      maxHp: 500,
      damage: 50,
      speed: 20,
      attackTimer: 0,
    });
    const boss = acquirePathogen(sim, {
      id: 999,
      type: 'superbug',
      radius: 26,
      x: 130,
      y: 0,
      hp: 99999,
      maxHp: 99999,
      damage: 0,
      speed: 10,
      attackTimer: 99,
    });

    expect(sim.pathogens.active).toHaveLength(2);
    expect(sim.pathogens.active[0].id).toBe(100);
    expect(sim.pathogens.active[1].id).toBe(999);

    sim.step(1 / 60);

    expect(mitosisCount).toBe(1);
    expect(sim.ended).toBe(false);
    expect(sim.mitosisUsed).toBe(true);
    expect(sim.pathogens.active).toHaveLength(1);
    expect(sim.pathogens.active[0]).toBe(boss);
    expect(sim.pathogens.active[0].id).toBe(999);
    // Stale loop index i = 0 MUST NOT reflect Antigen Spikes onto swapped-in boss at active[0]
    expect(boss.hp).toBe(99999);
  });

  it('Test H: survives acid-vesicle projectile Cellular Mitosis inside sim.step() without pool or bolt corruption', () => {
    let mitosisCountH = 0;
    let shotsH = 0;
    const simH = new Simulation({
      onMitosisTrigger: () => {
        mitosisCountH++;
      },
      onShoot: () => {
        shotsH++;
      },
    });
    simH.startRun({
      strainId: 1,
      genomeLevels: {},
      unlockedTraits: {},
      equippedMutagens: [{ id: 'cellularMitosis', level: 1 }],
    });
    simH.setSpawnRadius(170);
    simH.pathogens.clear();
    simH.projectiles.clear();
    simH.integrity = 1;

    const initialPathogenIds: number[] = [];
    for (let k = 0; k < 4; k++) {
      const id = 200 + k;
      initialPathogenIds.push(id);
      acquirePathogen(simH, {
        id,
        type: 'bacillus',
        radius: 8,
        x: 90 + k * 12,
        y: 0,
        hp: 500,
        maxHp: 500,
        damage: 0,
        speed: 18,
        attackTimer: 99,
      });
    }

    // Index 0: core-hitting enemy acid vesicle so Mitosis swaps a surviving friendly bolt into active[0]
    acquireProjectile(simH, {
      fromEnemy: true,
      x: CORE_RADIUS + 2,
      y: 0,
      vx: -100,
      vy: 0,
      radius: 4.6,
      damage: 50,
      life: 3.0,
    });

    // Indices 1..3: 3 friendly antibody bolts
    for (let k = 0; k < 3; k++) {
      acquireProjectile(simH, {
        fromEnemy: false,
        x: 40 + k * 12,
        y: 35,
        vx: 40,
        vy: 0,
        radius: 4,
        damage: 1,
        life: 2.0,
      });
    }

    // Indices 4..7: 4 other enemy acid vesicles
    for (let k = 0; k < 4; k++) {
      acquireProjectile(simH, {
        fromEnemy: true,
        x: 95,
        y: 40 + k * 10,
        vx: -10,
        vy: 0,
        radius: 4.6,
        damage: 50,
        life: 3.0,
      });
    }

    let checkedProjH = false;
    let postMitosisSample: { id: number; x: number; y: number } | null = null;
    let sawPostMitosisMove = false;

    for (let tick = 0; tick < 600; tick++) {
      simH.step(1 / 60);
      expect(simH.pathogens.active.some((e) => !e)).toBe(false);
      expect(simH.projectiles.active.some((e) => !e)).toBe(false);

      if (mitosisCountH === 1 && !checkedProjH) {
        checkedProjH = true;
        const enemyLeft = simH.projectiles.active.filter((pr) => pr.fromEnemy).length;
        const friendlyLeft = simH.projectiles.active.filter((pr) => !pr.fromEnemy).length;
        expect(enemyLeft).toBe(0);
        expect(friendlyLeft).toBe(3);
        expect(
          simH.pathogens.active.filter((e) => initialPathogenIds.includes(e.id)),
        ).toHaveLength(0);
        expect(new Set(simH.projectiles.active).size).toBe(3);
        expect(simH.mitosisInvulnTimer).toBeGreaterThanOrEqual(3.4);
        expect(Math.abs(simH.integrity - simH.stats.maxIntegrity * 0.5)).toBeLessThan(0.05);
      }

      if (checkedProjH && simH.pathogens.active.length > 0) {
        if (!postMitosisSample) {
          const p0 = simH.pathogens.active[0];
          postMitosisSample = { id: p0.id, x: p0.x, y: p0.y };
        } else if (!sawPostMitosisMove) {
          const same = simH.pathogens.active.find((p) => p.id === postMitosisSample!.id);
          if (same && (same.x !== postMitosisSample.x || same.y !== postMitosisSample.y)) {
            sawPostMitosisMove = true;
          }
        }
      }
    }

    expect(checkedProjH).toBe(true);
    expect(mitosisCountH).toBe(1);
    expect(simH.ended).toBe(false);
    expect(simInternals(simH).waveSpawnedCount).toBeGreaterThan(0);
    expect(sawPostMitosisMove).toBe(true);
    expect(shotsH).toBeGreaterThan(0);
  });

  it('Test H (early-return on lethal core hit): updateProjectiles aborts immediately after endRun without processing lower indices', () => {
    const onRunEnd = vi.fn<(summary: RunSummary) => void>();
    const sim = new Simulation({ onRunEnd });
    sim.startRun({
      strainId: 1,
      genomeLevels: {},
      unlockedTraits: {},
      equippedMutagens: [],
    });
    sim.pathogens.clear();
    sim.projectiles.clear();
    sim.integrity = 1;

    // 1-HP Bacillus at (50, 0)
    acquirePathogen(sim, {
      id: 300,
      type: 'bacillus',
      radius: 10,
      x: 50,
      y: 0,
      hp: 1,
      maxHp: 1,
      damage: 0,
      speed: 0,
      attackTimer: 99,
    });

    // Index 0: friendly bolt poised to kill the 1-HP Bacillus on tick 0 if loop does not abort
    acquireProjectile(sim, {
      fromEnemy: false,
      x: 50,
      y: 0,
      vx: 0,
      vy: 0,
      radius: 4,
      damage: 10,
      life: 1.0,
    });

    // Index 1: lethal enemy acid vesicle visited first in reverse loop, ending the run on tick 0
    acquireProjectile(sim, {
      fromEnemy: true,
      x: CORE_RADIUS + 2,
      y: 0,
      vx: -100,
      vy: 0,
      radius: 4.6,
      damage: 50,
      life: 1.0,
    });

    expect(sim.projectiles.active).toHaveLength(2);
    expect(sim.projectiles.active[0].fromEnemy).toBe(false);
    expect(sim.projectiles.active[1].fromEnemy).toBe(true);

    sim.step(1 / 60);

    expect(sim.ended).toBe(true);
    expect(onRunEnd).toHaveBeenCalledTimes(1);
    expect(onRunEnd.mock.calls[0][0].kills).toBe(0);
    // Backwards loop must return immediately on dmgResult === 'ended' before touching index 0
    expect(sim.kills).toBe(0);
  });
});
