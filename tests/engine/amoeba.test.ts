import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PathogenType } from '../../src/data/types';
import { CORE_RADIUS, Simulation, type ProjectileEntity } from '../../src/engine/simulation';

const AMOEBA_HALT_DIST = 106;
const ACID_SPEED = 95;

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

describe('Toxin Amoeba ranged combat & halting behavior', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('spawns Amoebas on Wave 8 and fires inward enemy acid vesicle projectiles under low player DPS', () => {
    vi.spyOn(Math, 'random').mockImplementation(createSeededRng(8008));

    const sim = new Simulation();
    sim.startRun({
      strainId: 1,
      genomeLevels: { maxIntegrity: 50, cellularRegen: 20, detectionRange: 0 },
      unlockedTraits: {
        antigenSpikes: true,
        phagocytosis: true,
        knockback: true,
        bounce: true,
        multishot: true,
        spontaneous: true,
      },
    });

    // Jump directly to Wave 8 with low attack so Amoebas live long enough to halt at 106u and shoot
    sim.wave = 8;
    sim.stats.cytotoxicity = 0.01;
    sim.stats.secretionRate = 0.2;
    sim.stats.antigenSpikes = 20;

    let enemyProj: ProjectileEntity | null = null;
    for (let i = 0; i < 60 * 60; i++) {
      sim.step(1 / 60);
      const found = sim.projectiles.active.find((pr) => pr.fromEnemy);
      if (found) {
        enemyProj = found;
        break;
      }
    }

    expect(enemyProj).not.toBeNull();
    expect(sim.pathogens.active.some((p) => p.type === 'amoeba')).toBe(true);
    expect(enemyProj!.fromEnemy).toBe(true);
    expect(enemyProj!.isCrit).toBe(false);
    expect(enemyProj!.bouncesLeft).toBe(0);
    expect(enemyProj!.damage).toBeGreaterThan(0);
    expect(Number.isFinite(enemyProj!.x)).toBe(true);
    expect(Number.isFinite(enemyProj!.y)).toBe(true);
    // Inward radial velocity check (dot product with position vector must be negative)
    expect(enemyProj!.x * enemyProj!.vx + enemyProj!.y * enemyProj!.vy).toBeLessThan(0);
  });

  it('halts at AMOEBA_HALT_DIST (106u), fires acid vesicle at ACID_SPEED (95 u/s), and impacts the core', () => {
    vi.spyOn(Math, 'random').mockImplementation(createSeededRng(8009));

    let coreHits = 0;
    const sim = new Simulation({
      onCoreHit: () => {
        coreHits++;
      },
    });
    sim.startRun({
      strainId: 1,
      genomeLevels: { maxIntegrity: 50, cellularRegen: 0, detectionRange: 0 },
      unlockedTraits: {},
    });

    sim.wave = 8;
    sim.waveElapsed = 20.5;
    sim.pathogens.clear();
    sim.projectiles.clear();
    sim.stats.cytotoxicity = 0.001;
    sim.stats.secretionRate = 0.01;
    sim.stats.detectionRange = 0;
    const initialIntegrity = sim.integrity;

    getSimHooks(sim).spawnPathogen('amoeba');
    const amoeba = sim.pathogens.active[0];
    expect(amoeba).toBeDefined();
    expect(amoeba.type).toBe('amoeba');
    const amoebaId = amoeba.id;
    expect(Math.hypot(amoeba.x, amoeba.y)).toBeGreaterThan(AMOEBA_HALT_DIST);

    let haltedDist: number | null = null;
    let firedRadius: number | null = null;
    let firedSpeed: number | null = null;

    for (let tick = 0; tick < 20 * 60; tick++) {
      // Hold waveElapsed in the post-spawn lull (20..24s) to isolate this single Amoeba
      sim.waveElapsed = 20.5;
      sim.step(1 / 60);

      const current = sim.pathogens.active.find((p) => p.id === amoebaId);
      expect(current).toBeDefined();
      const dist = Math.hypot(current!.x, current!.y);

      if (haltedDist === null && dist <= AMOEBA_HALT_DIST && current!.vx === 0 && current!.vy === 0) {
        haltedDist = dist;
      }

      if (firedSpeed === null) {
        const acid = sim.projectiles.active.find((pr) => pr.fromEnemy);
        if (acid) {
          firedRadius = acid.radius;
          firedSpeed = Math.hypot(acid.vx, acid.vy);
        }
      }

      if (haltedDist !== null && firedSpeed !== null && coreHits > 0) {
        break;
      }
    }

    expect(haltedDist).not.toBeNull();
    expect(haltedDist!).toBeLessThanOrEqual(AMOEBA_HALT_DIST);
    expect(haltedDist!).toBeGreaterThanOrEqual(AMOEBA_HALT_DIST - 2);
    expect(haltedDist!).toBeGreaterThan(CORE_RADIUS + amoeba.radius);
    expect(firedRadius).toBeCloseTo(4.6, 5);
    expect(firedSpeed).not.toBeNull();
    expect(firedSpeed!).toBeCloseTo(ACID_SPEED, 2);
    expect(coreHits).toBeGreaterThan(0);
    expect(sim.integrity).toBeLessThan(initialIntegrity);
  });
});
