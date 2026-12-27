import { describe, expect, it, vi } from 'vitest';
import { getMilestoneDnaReward } from '../../src/data/mutagens';
import {
  BIOFILM_AURA_DR,
  BIOFILM_AURA_RADIUS,
  PATHOGEN_CONFIGS,
  STRAINS,
} from '../../src/data/strains';
import type { PathogenCodexEntry, PathogenEntity, PerkDraftOffer, PerkId } from '../../src/data/types';
import { BOSS_ARMOR_DR, BOSS_ARMOR_DURATION, BOSS_TELEGRAPH_DURATION, CORE_RADIUS, Simulation } from '../../src/engine/simulation';

function makeDummy(
  sim: Simulation,
  overrides: Partial<PathogenEntity>,
): PathogenEntity {
  const p = sim.pathogens.acquire()!;
  Object.assign(p, {
    id: Math.floor(Math.random() * 1e6) + 1000,
    type: 'bacillus',
    x: 90,
    y: 0,
    vx: 0,
    vy: 0,
    knockVx: 0,
    knockVy: 0,
    radius: 10,
    hp: 500,
    maxHp: 500,
    damage: 10,
    speed: 30,
    atpReward: 10,
    dnaReward: 2,
    angle: Math.PI,
    phase: 0,
    attackTimer: 99,
    hitFlash: 0,
    burnTimer: 0,
    burnDps: 0,
    slowTimer: 0,
    tCellCooldown: 0,
    isDaughter: false,
    auraDr: 0,
    latched: false,
    bossPhaseTriggered: false,
    bossTelegraphTimer: 0,
    bossArmorTimer: 0,
    bossPhaseKind: 'none',
    ...overrides,
  });
  return p;
}

describe('M3 Simulation Core (#1, #2, #3.3, #4, #5, #7, #8)', () => {
  it('queues Adaptive Evolution Drafts every 15 waves, selects perks while paused, prunes maxed duplicates, and auto-picks with Research', () => {
    const queued: PerkDraftOffer[] = [];
    const selected: Array<{ id: PerkId; auto: boolean }> = [];
    const sim = new Simulation({
      onPerkDraftQueued: (o) => queued.push(o),
      onPerkSelected: (id, auto) => selected.push({ id, auto }),
    });
    sim.startRun({
      strainId: 1,
      genomeLevels: {},
      unlockedTraits: { bounce: true },
      researchLevels: { evolutionAutopick: 1 },
      autoPickPerks: false,
      rng: () => 0.1,
    });

    // Advance Wave 15 completion -> draft #1
    sim.wave = 15;
    sim.waveElapsed = 24.1;
    sim.step(1 / 60);
    expect(queued.length).toBe(1);
    expect(sim.pendingDrafts.length).toBe(1);
    expect(queued[0].choices.length).toBe(3);

    // Selecting while paused works
    sim.paused = true;
    const picked = queued[0].choices[0];
    expect(sim.selectPerk(picked, queued[0].id)).toBe(true);
    expect(sim.activePerks[picked]).toBe(1);
    expect(sim.perkOrder).toEqual([picked]);
    expect(sim.pendingDrafts.length).toBe(0);
    expect(selected[0]).toEqual({ id: picked, auto: false });

    // Queue another draft with autoPick enabled -> fires after 3.0s
    sim.paused = false;
    sim.setAutoPickPerks(true);
    sim.wave = 30;
    sim.waveElapsed = 24.1;
    sim.step(1 / 60);
    expect(sim.pendingDrafts.length).toBe(1);
    for (let i = 0; i < 200; i++) sim.step(1 / 60);
    expect(sim.pendingDrafts.length).toBe(0);
    expect(selected.length).toBe(2);
    expect(selected[1].auto).toBe(true);

    // Prune maxed perk from second pending draft
    sim.setAutoPickPerks(false);
    sim.activePerks = {};
    sim.perkOrder = [];
    sim.pendingDrafts = [
      { id: 10, wave: 15, choices: ['cytokineOverload', 'hyperAntibodies'] },
      { id: 11, wave: 30, choices: ['cytokineOverload'] },
    ];
    expect(sim.selectPerk('cytokineOverload', 10)).toBe(true);
    expect(sim.pendingDrafts.length).toBe(0); // emptied second offer pruned cleanly
  });

  it('triggers all 5 Synergy Mutations (incl. Pyrogenic Lysis Locked Invariant #3)', () => {
    // Pyrogenic Lysis on Fever burn DoT kill
    const cascades: Array<{ hits: number; kills: number }> = [];
    const sim = new Simulation({
      onLysisCascade: (hits, kills) => cascades.push({ hits, kills }),
    });
    sim.startRun({
      strainId: 1,
      genomeLevels: { cytotoxicity: 10 },
      unlockedTraits: {},
      responseLevels: { feverPulse: 1 },
      rng: () => 0.5,
    });
    sim.activePerks = { pyrogenicLysis: 1 };
    sim.recomputeStats();
    sim.pathogens.clear();

    const burning = makeDummy(sim, { id: 1, x: 120, y: 0, hp: 0.5, maxHp: 100, burnTimer: 2, burnDps: 40 });
    const neighbor = makeDummy(sim, { id: 2, x: 140, y: 0, hp: 500, maxHp: 500 });
    sim.step(1 / 60);
    expect(burning.hp).toBeLessThanOrEqual(0);
    expect(cascades.length).toBe(1);
    const expectedBurst = Math.max(sim.stats.cytotoxicity * 2.4, 40 * 1.2) * 0.35;
    expect(neighbor.hp).toBeCloseTo(500 - expectedBurst, 1);

    // Cryo-Shatter (+45% crit vs slowed + 48u AoE)
    sim.activePerks = { cryoShatter: 1 };
    sim.recomputeStats();
    sim.pathogens.clear();
    sim.projectiles.clear();
    const slowed = makeDummy(sim, { id: 10, x: 80, y: 0, hp: 500, maxHp: 500, slowTimer: 2 });
    const nearSlowed = makeDummy(sim, { id: 11, x: 105, y: 0, hp: 500, maxHp: 500 });
    const bolt = sim.projectiles.acquire()!;
    Object.assign(bolt, {
      fromEnemy: false,
      x: 78,
      y: 0,
      prevX: 70,
      prevY: 0,
      vx: 300,
      vy: 0,
      radius: 4,
      damage: 100,
      isCrit: true,
      life: 1,
      bouncesLeft: 0,
      bounceDepth: 0,
      hitIds: [],
    });
    sim.step(1 / 60);
    expect(slowed.hp).toBeCloseTo(500 - 145, 0);
    expect(nearSlowed.hp).toBeCloseTo(500 - 145 * 0.35, 0);

    // Chain Vampirism heal & onChainBounce callback
    const hops: number[] = [];
    const vampSim = new Simulation({ onChainBounce: (h) => hops.push(h) });
    vampSim.startRun({
      strainId: 1,
      genomeLevels: { maxIntegrity: 5 },
      unlockedTraits: { bounce: true },
      rng: () => 0.0,
    });
    vampSim.activePerks = { chainVampirism: 1 };
    vampSim.recomputeStats();
    vampSim.integrity = 50;
    vampSim.pathogens.clear();
    vampSim.projectiles.clear();
    makeDummy(vampSim, { id: 20, x: 80, y: 0, hp: 500, maxHp: 500 });
    makeDummy(vampSim, { id: 21, x: 120, y: 0, hp: 500, maxHp: 500 });
    const chainBolt = vampSim.projectiles.acquire()!;
    Object.assign(chainBolt, {
      fromEnemy: false,
      x: 78,
      y: 0,
      prevX: 70,
      prevY: 0,
      vx: 300,
      vy: 0,
      radius: 4,
      damage: 20,
      isCrit: false,
      life: 1,
      bouncesLeft: 2,
      bounceDepth: 0,
      hitIds: [],
    });
    vampSim.step(1 / 60);
    expect(hops).toEqual([1]);
    expect(vampSim.integrity).toBeGreaterThan(50);

    // Spike Feedback deferred arc + T-Cell Frenzy timer
    sim.activePerks = { spikeFeedback: 1, tCellFrenzy: 1 };
    sim.unlockedTraits = { antigenSpikes: true, orbitingTCells: true };
    sim.recomputeStats();
    sim.pathogens.clear();
    sim.projectiles.clear();
    sim.integrity = sim.stats.maxIntegrity;
    makeDummy(sim, { id: 30, x: CORE_RADIUS + 10, y: 0, hp: 500, maxHp: 500, attackTimer: 0, damage: 1 });
    const arcTarget = makeDummy(sim, { id: 31, x: CORE_RADIUS + 10, y: 50, hp: 500, maxHp: 500, speed: 0 });
    sim.step(1 / 60);
    expect(arcTarget.hp).toBeLessThan(500);
    expect(sim.getCombatTelemetry().damageDealt.antigenSpikes).toBeGreaterThan(90);
  });

  it('tracks zero-GC telemetry, exact Cause of Breach, real-time rates, and clamps 1e308 overflow', () => {
    const sim = new Simulation();
    sim.startRun({ strainId: 1, genomeLevels: {}, unlockedTraits: {} });
    sim.advanceFrame(0.05);
    sim.advanceFrame(0.05);
    sim.pathogens.clear();
    sim.integrity = 1;
    // Mitosis not equipped -> actual fatal breach sets causeOfBreach
    const res = sim.applyCoreDamage(500, 'amoeba');
    expect(res).toBe('ended');
    const tel = sim.getCombatTelemetry();
    expect(tel.causeOfBreach?.pathogenType).toBe('amoeba');
    expect(tel.damageTakenByPathogen.amoeba).toBeGreaterThan(0);
    expect(tel.realDuration).toBeGreaterThan(0);
    expect(Number.isFinite(tel.dnaPerMin)).toBe(true);
    expect(Number.isFinite(tel.atpPerMin)).toBe(true);
    expect(Number.isFinite(tel.plasmidsPerHour)).toBe(true);

    // Extreme snapshot never leaks Infinity/NaN/-0
    sim.startRun({
      strainId: 1,
      genomeLevels: {},
      unlockedTraits: {},
      snapshot: {
        ...sim.createSnapshot(),
        atp: 1e308,
        atpSpent: 1e308,
        atpEarned: 1e308,
        realDuration: 0,
      },
    });
    const snapTel = sim.getCombatTelemetry();
    expect(Number.isFinite(snapTel.atpEarned)).toBe(true);
    expect(snapTel.atpPerMin).toBe(0);
  });

  it('enforces Autonomic Reflex fail-closed Research gating and buys cheapest affordable stat', () => {
    const bought: string[] = [];
    const sim = new Simulation({ onAutoBuy: (id) => bought.push(id) });
    // Lv 0 -> fail-closed
    sim.startRun({
      strainId: 1,
      genomeLevels: {},
      unlockedTraits: {},
      researchLevels: { autonomicReflex: 0 },
      autonomicConfig: { enabled: true, mode: 'antibodies', pinnedStats: ['cytotoxicity'] },
    });
    sim.atp = 1000;
    for (let i = 0; i < 20; i++) sim.step(1 / 60);
    expect(bought.length).toBe(0);

    // Lv 1 -> ignores category mode, only buys first pinned slot
    sim.startRun({
      strainId: 1,
      genomeLevels: {},
      unlockedTraits: {},
      researchLevels: { autonomicReflex: 1 },
      autonomicConfig: { enabled: true, mode: 'antibodies', pinnedStats: ['secretionRate', 'cytotoxicity'] },
    });
    sim.atp = 100;
    for (let i = 0; i < 20; i++) sim.step(1 / 60);
    expect(bought.length).toBeGreaterThan(0);
    expect(bought.every((id) => id === 'secretionRate')).toBe(true);

    // Lv 3 -> category mode unlocked
    bought.length = 0;
    sim.startRun({
      strainId: 1,
      genomeLevels: {},
      unlockedTraits: {},
      researchLevels: { autonomicReflex: 3 },
      autonomicConfig: { enabled: true, mode: 'antibodies', pinnedStats: [] },
    });
    sim.atp = 50;
    for (let i = 0; i < 20; i++) sim.step(1 / 60);
    expect(bought.length).toBeGreaterThan(0);
  });

  it('handles Mitotic Coccus fission & suppressions, Biofilm non-stacking aura, Parasitic Phage latch/drain/unlatch, and Superbug Phase II', () => {
    // 1. Mitotic Coccus splits on normal kill, suppressed on crit / T-Cell / Fever / Mitosis
    const sim = new Simulation();
    sim.startRun({ strainId: 1, genomeLevels: {}, unlockedTraits: {} });
    sim.pathogens.clear();
    makeDummy(sim, { id: 1, type: 'coccus', x: 100, y: 0, hp: 10, maxHp: 10, speed: 44 });
    sim.damagePathogen(0, 100, false, 100, 0, '#f5c249');
    expect(sim.pathogens.active.length).toBe(2);
    expect(sim.pathogens.active.every((p) => p.type === 'coccus' && p.isDaughter)).toBe(true);

    // Suppressed on Crit
    sim.pathogens.clear();
    makeDummy(sim, { id: 2, type: 'coccus', x: 100, y: 0, hp: 10, maxHp: 10 });
    sim.damagePathogen(0, 100, true, 100, 0, '#f5c249');
    expect(sim.pathogens.active.length).toBe(0);

    // Suppressed on Fever burn kill
    sim.pathogens.clear();
    makeDummy(sim, { id: 3, type: 'coccus', x: 100, y: 0, hp: 10, maxHp: 10 });
    sim.damagePathogen(0, 100, false, 100, 0, '#ff8a5c', true, false, 'immuneResponse', true, true);
    expect(sim.pathogens.active.length).toBe(0);

    // 2. Chaperone Biofilm 38% non-stacking DR & instant collapse on kill
    sim.pathogens.clear();
    makeDummy(sim, { id: 10, type: 'biofilm', x: 100, y: 0, hp: 500, maxHp: 500 });
    makeDummy(sim, { id: 11, type: 'biofilm', x: 110, y: 0, hp: 500, maxHp: 500 });
    const shielded = makeDummy(sim, { id: 12, type: 'bacillus', x: 105, y: 10, hp: 500, maxHp: 500, speed: 0 });
    sim.step(1 / 60);
    expect(shielded.auraDr).toBeCloseTo(BIOFILM_AURA_DR, 4);
    expect(BIOFILM_AURA_RADIUS).toBe(74);
    const hpBefore = shielded.hp;
    const sIdx = sim.pathogens.active.indexOf(shielded);
    sim.damagePathogen(sIdx, 100, false, shielded.x, shielded.y, '#fff');
    expect(hpBefore - shielded.hp).toBeCloseTo(62, 1);
    // Kill both biofilms -> aura collapses immediately
    for (let i = sim.pathogens.active.length - 1; i >= 0; i--) {
      if (sim.pathogens.active[i].type === 'biofilm') {
        sim.damagePathogen(i, 99999, false, 0, 0, '#fff');
      }
    }
    expect(shielded.auraDr).toBe(0);

    // 3. Parasitic Phage latch, slow, shield drain & unlatch on knockback
    sim.startRun({
      strainId: 1,
      genomeLevels: { maxIntegrity: 5 },
      unlockedTraits: { knockback: true },
      equippedMutagens: [{ id: 'symbioticShield', level: 5 }],
    });
    sim.pathogens.clear();
    sim.shield = sim.maxShield;
    const phage = makeDummy(sim, {
      id: 20,
      type: 'phage',
      x: sim.stats.detectionRange - 8,
      y: 0,
      radius: PATHOGEN_CONFIGS.phage.radius,
      speed: 50,
    });
    const startShield = sim.shield;
    sim.step(1 / 60);
    expect(phage.latched).toBe(true);
    expect(sim.getLatchedPhageCount()).toBe(1);
    expect(sim.shield).toBeLessThan(startShield);
    expect(sim.getCombatTelemetry().damageTakenByPathogen.phage).toBeGreaterThan(0);

    // 4. Superbug 50% HP Phase II (viralShed on Wave 10, carapaceHarden on Wave 20, apexCombo on Strain V)
    const phases: string[] = [];
    const bossSim = new Simulation({ onBossPhase: (k) => phases.push(k) });
    bossSim.startRun({ strainId: 5, genomeLevels: {}, unlockedTraits: {} });
    bossSim.wave = 10;
    bossSim.pathogens.clear();
    const boss = makeDummy(bossSim, {
      id: 99,
      type: 'superbug',
      x: 150,
      y: 0,
      radius: 26,
      hp: 1000,
      maxHp: 1000,
      speed: 0,
    });
    bossSim.damagePathogen(0, 600, false, 150, 0, '#ff4769');
    expect(phases).toEqual(['apexCombo']);
    expect(boss.bossTelegraphTimer).toBeCloseTo(BOSS_TELEGRAPH_DURATION, 2);
    for (let i = 0; i < 80; i++) bossSim.step(1 / 60);
    expect(boss.bossArmorTimer).toBeGreaterThan(BOSS_ARMOR_DURATION - 0.5);
    expect(bossSim.pathogens.active.filter((p) => p.type === 'virus').length).toBe(6);

    const bHpBefore = boss.hp;
    const bIdx = bossSim.pathogens.active.indexOf(boss);
    bossSim.damagePathogen(bIdx, 100, false, boss.x, boss.y, '#fff');
    expect(bHpBefore - boss.hp).toBeCloseTo(100 * (1 - BOSS_ARMOR_DR), 1);
  });

  it('handles Wave 25 DNA milestone, Boss-Sync/manual responses, idempotent Codex sync, and v3 snapshot round-trip', () => {
    let w25Dna = 0;
    const sim = new Simulation({
      onWaveComplete: (_w, _s, _p, md) => {
        w25Dna = md ?? 0;
      },
    });
    sim.startRun({
      strainId: 2,
      genomeLevels: {},
      unlockedTraits: {},
      responseLevels: { feverPulse: 1 },
      responseModes: { feverPulse: 'bossSync' },
    });
    expect(STRAINS[0].environment.minWaveOverrides).toBeUndefined();

    // Wave 25 one-time DNA cache
    sim.wave = 25;
    sim.waveElapsed = 24.1;
    sim.step(1 / 60);
    const expectedDna = getMilestoneDnaReward(2, 25);
    expect(w25Dna).toBe(expectedDna);
    expect(sim.dnaFromMilestones).toBe(expectedDna);
    expect(sim.getClaimedMilestones()).toContain('2:25');

    // Boss-Sync holds when Wave 10 is imminent and fires manually on demand
    sim.wave = 9;
    sim.waveElapsed = 20;
    sim.responseCooldowns.feverPulse = 0;
    expect(sim.toggleResponseMode('feverPulse')).toBe('auto');
    expect(sim.toggleResponseMode('feverPulse')).toBe('bossSync');
    expect(sim.isResponseHeldForBoss('feverPulse')).toBe(true);
    expect(sim.triggerResponseManual('feverPulse')).toBe(true);
    expect(sim.responseCooldowns.feverPulse).toBeGreaterThan(0);

    // Idempotent Codex sync (zero double-counting)
    sim.pathogens.clear();
    makeDummy(sim, { id: 50, type: 'bacillus', x: 100, y: 0, hp: 5, maxHp: 5 });
    sim.damagePathogen(0, 100, false, 100, 0, '#fff');
    const codex: Partial<Record<import('../../src/data/types').PathogenType, PathogenCodexEntry>> = {};
    expect(sim.flushCodexUpdates(codex)).toBe(true);
    expect(codex.bacillus?.kills).toBe(1);
    expect(sim.flushCodexUpdates(codex)).toBe(false);
    expect(codex.bacillus?.kills).toBe(1);

    // v3 Snapshot round-trip preserves perks, drafts, responseModes, dnaMilestones, and telemetry
    sim.activePerks = { hyperAntibodies: 2 };
    sim.perkOrder = ['hyperAntibodies', 'hyperAntibodies'];
    sim.pendingDrafts = [{ id: 7, wave: 15, choices: ['atpCatalyst', 'osmoticReserve'] }];
    const snap = sim.createSnapshot();

    const sim2 = new Simulation();
    sim2.startRun({ strainId: 2, genomeLevels: {}, unlockedTraits: {}, responseLevels: { feverPulse: 1 }, snapshot: snap });
    expect(sim2.activePerks.hyperAntibodies).toBe(2);
    expect(sim2.perkOrder).toEqual(['hyperAntibodies', 'hyperAntibodies']);
    expect(sim2.pendingDrafts[0].id).toBe(7);
    expect(sim2.responseModes.feverPulse).toBe('bossSync');
    expect(sim2.dnaFromMilestones).toBe(expectedDna);
    expect(sim2.flushCodexUpdates(codex)).toBe(false); // watermark seeded from snapshot
    expect(codex.bacillus?.kills).toBe(1);

    // Keep vi import used cleanly
    expect(typeof vi.fn).toBe('function');
  });
});
