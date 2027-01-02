import { describe, expect, it } from 'vitest';
import { BIOFILM_AURA_RADIUS } from '../../src/data/strains';
import { BOSS_ARMOR_DR, CORE_RADIUS, Simulation } from '../../src/engine/simulation';
import { getSingleCost, STAT_MAP } from '../../src/data/upgrades';

function spawnTestEnemy(
  sim: Simulation,
  type: 'bacillus' | 'virus' | 'spore' | 'amoeba' | 'coccus' | 'biofilm' | 'phage' | 'superbug',
  x: number,
  y: number,
  hp = 1000,
) {
  const p = sim.pathogens.acquire()!;
  p.id = Math.floor(Math.random() * 1e6) + 100;
  p.type = type;
  p.x = x;
  p.y = y;
  p.vx = 0;
  p.vy = 0;
  p.knockVx = 0;
  p.knockVy = 0;
  p.radius = type === 'superbug' ? 24 : 10;
  p.maxHp = hp;
  p.hp = hp;
  p.damage = 10;
  p.speed = type === 'virus' ? 65 : 30;
  p.atpReward = 2;
  p.dnaReward = 5;
  p.angle = 0;
  p.phase = 0;
  p.attackTimer = 1;
  p.hitFlash = 0;
  p.burnTimer = 0;
  p.burnDps = 0;
  p.slowTimer = 0;
  p.tCellCooldown = 0;
  p.isDaughter = false;
  p.auraDr = 0;
  p.latched = false;
  p.bossPhaseTriggered = false;
  p.bossTelegraphTimer = 0;
  p.bossArmorTimer = 0;
  p.bossPhaseKind = 'none';
  return p;
}

describe('v4 Simulation Systems', () => {
  it('applies Immune Memory combat bonuses (damage, biofilm pen, amoeba DR, bacillus DNA, coccus suppress, bonus plasmid)', () => {
    const sim = new Simulation();
    const codex = {
      virus: { discovered: true, kills: 1000, firstSeenWave: 1 }, // Rank 2 -> +12% DMG
      spore: { discovered: true, kills: 100, firstSeenWave: 1 }, // Rank 1 -> +6% DMG
      biofilm: { discovered: true, kills: 250000, firstSeenWave: 1 }, // Rank 5 -> +40% DR pen
      amoeba: { discovered: true, kills: 250000, firstSeenWave: 1 }, // Rank 5 -> -25% DMG taken
      bacillus: { discovered: true, kills: 10000, firstSeenWave: 1 }, // Rank 3 -> +12% DNA
      coccus: { discovered: true, kills: 250000, firstSeenWave: 1 }, // Rank 5 -> 25% suppress
      superbug: { discovered: true, kills: 250000, firstSeenWave: 1 }, // Rank 5 -> +25% DMG, +20% bonus plasmid
      phage: { discovered: true, kills: 250000, firstSeenWave: 1 }, // Rank 5 -> 50% resist
    };
    sim.startRun({
      strainId: 1,
      genomeLevels: {},
      unlockedTraits: {},
      codex,
      rng: () => 0.01,
    });

    // Virus DMG mult = 1.12
    const virus = spawnTestEnemy(sim, 'virus', 60, 0, 1000);
    sim.damagePathogen(sim.pathogens.active.indexOf(virus), 100, false, 60, 0, '#fff', true);
    expect(virus.hp).toBeCloseTo(1000 - 112, 3);

    // Biofilm penetration: 40% auraDr * (1 - 0.40) = 24% effective DR
    virus.auraDr = 0.4;
    const prevHp = virus.hp;
    sim.damagePathogen(sim.pathogens.active.indexOf(virus), 100, false, 60, 0, '#fff', true);
    expect(prevHp - virus.hp).toBeCloseTo(112 * (1 - 0.4 * 0.6), 3);

    // Amoeba damage reduction (-25% raw damage)
    const startInt = sim.integrity;
    sim.applyCoreDamage(20, 'amoeba');
    expect(startInt - sim.integrity).toBeCloseTo(15, 2);

    // Bacillus DNA mult (+12%)
    const bac = spawnTestEnemy(sim, 'bacillus', 50, 0, 10);
    const dnaBefore = sim.dnaEarned;
    sim.damagePathogen(sim.pathogens.active.indexOf(bac), 50, false, 50, 0, '#fff', true);
    expect(sim.dnaEarned - dnaBefore).toBeCloseTo(5 * 1.12, 3);

    // Coccus fission suppressed by memory roll (rng = 0.01 < 0.25)
    const coc = spawnTestEnemy(sim, 'coccus', 50, 0, 10);
    sim.damagePathogen(sim.pathogens.active.indexOf(coc), 50, false, 50, 0, '#fff', true, false, 'antibody', false);
    expect(sim.pathogens.active.filter((p) => p.type === 'coccus').length).toBe(0);

    // Superbug bonus plasmid roll (rng = 0.01 < 0.20)
    const boss = spawnTestEnemy(sim, 'superbug', 90, 0, 10);
    const plBefore = sim.plasmidsFromBosses;
    sim.damagePathogen(sim.pathogens.active.indexOf(boss), 50, false, 90, 0, '#fff', true);
    expect(sim.plasmidsFromBosses).toBeGreaterThan(plBefore);
  });

  it('spawns Nutrient Blooms, collects via tap & T-Cell slice, grants Overcharge +30% DMG, and triggers Breach Corridors', () => {
    let collectedCount = 0;
    let breachWave = 0;
    const sim = new Simulation({
      onBloomCollected: () => {
        collectedCount++;
      },
      onBreachCorridor: (w) => {
        breachWave = w;
      },
    });
    sim.startRun({
      strainId: 1,
      genomeLevels: { orbitingTCells: 1 },
      unlockedTraits: { orbitingTCells: true },
    });

    // Tap collection -> overcharge
    const b1 = sim.spawnNutrientBloom('overcharge', 60, 0)!;
    expect(b1).toBeTruthy();
    expect(sim.tryCollectBloomAt(68, 4)).toBe(true);
    expect(sim.bloomOverchargeTimer).toBeGreaterThan(5);
    expect(collectedCount).toBe(1);

    // T-Cell slice collection
    const orbitR = sim.getTCellOrbitRadius();
    sim.spawnNutrientBloom('atp', orbitR, 0);
    const atpBefore = sim.atp;
    sim.step(0.016);
    expect(sim.atp).toBeGreaterThan(atpBefore);
    expect(collectedCount).toBe(2);

    // Breach Corridor triggers on Wave 4
    sim.wave = 4;
    sim.waveElapsed = 1.49;
    sim.step(0.05);
    expect(sim.breachCorridor.active).toBe(true);
    expect(breachWave).toBe(4);
  });

  it('supports all 4 new Mutagens (Hijack, Overfill, Catalytic Pulse, Osmotic Adrenaline)', () => {
    const sim = new Simulation();
    sim.startRun({
      strainId: 1,
      genomeLevels: { cellularRegen: 20 },
      unlockedTraits: {},
      responseLevels: { feverPulse: 1 },
      equippedMutagens: [
        { id: 'phageHijack', level: 5 },
        { id: 'phagocyticOverfill', level: 5 },
        { id: 'catalyticPulse', level: 5 },
        { id: 'osmoticAdrenaline', level: 5 },
      ],
      rng: () => 0.01,
    });

    // Fresh run with only phagocyticOverfill starts shield at 0
    expect(sim.shield).toBe(0);
    // Regen overheal charges shield
    sim.step(0.05);
    sim.step(0.05);
    expect(sim.shield).toBeGreaterThan(0);

    // Osmotic Adrenaline boosts fire rate at low HP
    const fullRate = sim.getOsmoticFireRateMult();
    sim.integrity = sim.stats.maxIntegrity * 0.25;
    const lowRate = sim.getOsmoticFireRateMult();
    expect(fullRate).toBeCloseTo(1, 3);
    expect(lowRate).toBeGreaterThan(1.4);

    // Catalytic Pulse shaves response CD on crit kill & Phage Hijack spawns drone
    sim.responseCooldowns.feverPulse = 10;
    const e1 = spawnTestEnemy(sim, 'bacillus', 70, 0, 5);
    sim.damagePathogen(sim.pathogens.active.indexOf(e1), 50, true, 70, 0, '#fff', true);
    expect(sim.responseCooldowns.feverPulse).toBeLessThan(10);
    expect(sim.hijackedDrones.length).toBe(1);
  });

  it('applies Strain 5 Biohazard Pressure modifiers including 3-way Coccus split and larger Biofilm radius', () => {
    const sim = new Simulation();
    sim.startRun({
      strainId: 5,
      genomeLevels: {},
      unlockedTraits: {},
      pressureModifiers: ['hypoxicMedium', 'hyperMitosis', 'denseBiofilm', 'acceleratedSurge'],
    });

    expect(sim.getBiofilmAuraRadius()).toBeGreaterThan(BIOFILM_AURA_RADIUS);
    expect(sim.stats.pressure.dnaMult).toBeGreaterThan(1.5);
    expect(sim.stats.pressure.plasmidMult).toBeGreaterThan(1.2);

    // 3-way Coccus split
    const coc = spawnTestEnemy(sim, 'coccus', 90, 0, 10);
    sim.damagePathogen(sim.pathogens.active.indexOf(coc), 50, false, 90, 0, '#fff', true, false, 'antibody', false);
    sim.step(0.016);
    expect(sim.pathogens.active.filter((p) => p.type === 'coccus' && p.isDaughter).length).toBe(3);
  });

  it('honors Target Priority Matrix, Autonomic roundRobin + flat ATP reserve, and Neutrophil/NK Phenotypes', () => {
    // 1. Target Priority Matrix
    const sim = new Simulation();
    sim.startRun({
      strainId: 1,
      genomeLevels: {},
      unlockedTraits: {},
      researchLevels: { adaptiveTargeting: 2, autonomicReflex: 3 },
      targetPriorityQueue: ['phage', 'boss', 'closest'],
      autonomicConfig: {
        enabled: true,
        mode: 'antibodies',
        pinnedStats: [],
        strategy: 'roundRobin',
        atpReserve: 100,
      },
    });
    expect(sim.stats.targetMatrixUnlocked).toBe(true);
    spawnTestEnemy(sim, 'bacillus', 35, 0, 500);
    const phage = spawnTestEnemy(sim, 'phage', 85, 0, 500);
    const targets = (sim as unknown as { findTargetsInRange: (r: number) => typeof sim.pathogens.active }).findTargetsInRange(sim.stats.detectionRange);
    expect(targets[0].id).toBe(phage.id);

    // Flat ATP reserve prevents dropping below 100 ATP
    const cost1 = getSingleCost(STAT_MAP.cytotoxicity, 0, 'atp');
    sim.atp = 100 + cost1 - 1;
    sim.step(0.05);
    sim.step(0.05);
    sim.step(0.05);
    sim.step(0.05);
    sim.step(0.05);
    sim.step(0.05);
    expect(sim.atp).toBe(100 + cost1 - 1);

    // With enough ATP, buys once and stops before crossing below 100
    sim.atp = 100 + cost1 + 5;
    sim.step(0.05);
    sim.step(0.05);
    sim.step(0.05);
    sim.step(0.05);
    sim.step(0.05);
    sim.step(0.05);
    expect(sim.atp).toBeGreaterThanOrEqual(100);
    expect(sim.runLevels.cytotoxicity).toBe(1);

    // 2. Neutrophil casts NET snare zones
    const netSim = new Simulation();
    netSim.startRun({
      strainId: 1,
      genomeLevels: {},
      unlockedTraits: {},
      phenotype: 'neutrophil',
    });
    spawnTestEnemy(netSim, 'bacillus', 70, 0, 500);
    for (let i = 0; i < 45; i++) netSim.step(0.05);
    expect(netSim.netZones.length).toBeGreaterThan(0);

    // 3. NK Cell pierces and bypasses 50% of Biofilm DR & Superbug Carapace armor
    const nkSim = new Simulation();
    nkSim.startRun({
      strainId: 1,
      genomeLevels: { cytotoxicity: 5 },
      unlockedTraits: {},
      phenotype: 'nkCell',
    });
    const boss = spawnTestEnemy(nkSim, 'superbug', 90, 0, 1000);
    boss.bossArmorTimer = 4;
    nkSim.damagePathogen(nkSim.pathogens.active.indexOf(boss), 100, false, 90, 0, '#fff', true);
    expect(1000 - boss.hp).toBeCloseTo(100 * (1 - BOSS_ARMOR_DR * 0.5), 2);

    // Pierce test: aligned pair of enemies along +X
    nkSim.pathogens.clear();
    const eA = spawnTestEnemy(nkSim, 'bacillus', CORE_RADIUS + 20, 0, 500);
    const eB = spawnTestEnemy(nkSim, 'bacillus', CORE_RADIUS + 46, 0, 500);
    for (let i = 0; i < 30; i++) nkSim.step(0.02);
    expect(eA.hp).toBeLessThan(500);
    expect(eB.hp).toBeLessThan(500);

    // Readability helpers
    nkSim.wave = 9;
    nkSim.waveElapsed = 22.5;
    expect(nkSim.getBossIncomingCountdown()).toBeGreaterThan(0);
    expect(nkSim.getDpsToWaveHpRatio()).toBeGreaterThan(0);
  });

  it('supports Priority auto-buy order, x10/MAX bulk buys respecting atpReserve, and build-aware Auto-Pick reasons', () => {
    // 1. Priority strategy buys #1 even when #2 is cheaper
    const prioSim = new Simulation();
    prioSim.startRun({
      strainId: 1,
      genomeLevels: {},
      unlockedTraits: {},
      researchLevels: { autonomicReflex: 2 },
      autonomicConfig: {
        enabled: true,
        mode: 'pinned',
        pinnedStats: ['critChance', 'cytotoxicity'],
        strategy: 'priority',
        atpReserve: 0,
        buyAmount: 1,
      },
    });
    const critCost = getSingleCost(STAT_MAP.critChance, 0, 'atp');
    const dmgCost = getSingleCost(STAT_MAP.cytotoxicity, 0, 'atp');
    expect(critCost).toBeGreaterThan(dmgCost);
    prioSim.atp = critCost; // Exact cost for #1; Cheapest would buy #2 first
    for (let i = 0; i < 15; i++) prioSim.step(0.05);
    expect(prioSim.runLevels.critChance).toBe(1);
    expect(prioSim.runLevels.cytotoxicity ?? 0).toBe(0);

    // 2. Bulk buyAmount = 10 & MAX strictly respect atpReserve
    const bulkSim = new Simulation();
    bulkSim.startRun({
      strainId: 1,
      genomeLevels: {},
      unlockedTraits: {},
      researchLevels: { autonomicReflex: 2 },
      autonomicConfig: {
        enabled: true,
        mode: 'pinned',
        pinnedStats: ['cytotoxicity'],
        strategy: 'priority',
        atpReserve: 500,
        buyAmount: 10,
      },
    });
    bulkSim.atp = 50000;
    for (let i = 0; i < 13; i++) bulkSim.step(0.05); // 0.65s -> 1 autonomic tick (up to 4 attempts of x10)
    expect(bulkSim.runLevels.cytotoxicity).toBeGreaterThanOrEqual(10);
    expect(bulkSim.atp).toBeGreaterThanOrEqual(500);

    const maxSim = new Simulation();
    maxSim.startRun({
      strainId: 1,
      genomeLevels: {},
      unlockedTraits: {},
      researchLevels: { autonomicReflex: 2 },
      autonomicConfig: {
        enabled: true,
        mode: 'pinned',
        pinnedStats: ['cytotoxicity'],
        strategy: 'priority',
        atpReserve: 1000,
        buyAmount: 'MAX',
      },
    });
    maxSim.atp = 5000;
    for (let i = 0; i < 13; i++) maxSim.step(0.05);
    expect(maxSim.runLevels.cytotoxicity).toBeGreaterThan(5);
    expect(maxSim.atp).toBeGreaterThanOrEqual(1000);

    // 3. Build-aware Auto-Pick chooses synergy perk matching build and emits a short reason
    const picked: Array<{ perkId: string; auto: boolean; reason?: string }> = [];
    const pickSim = new Simulation({
      onPerkSelected: (perkId, auto, reason) => picked.push({ perkId, auto, reason }),
    });
    pickSim.startRun({
      strainId: 1,
      genomeLevels: {},
      unlockedTraits: {},
      researchLevels: { evolutionAutopick: 1 },
      autoPickPerks: true,
      phenotype: 'nkCell',
      equippedMutagens: [{ id: 'lysisCascade', level: 2 }],
    });
    pickSim.pendingDrafts.push({
      id: 1,
      wave: 15,
      choices: ['atpCatalyst', 'criticalResonance', 'osmoticReserve'],
    });
    for (let i = 0; i < 130; i++) pickSim.step(0.05); // >= 6s auto-pick delay
    expect(picked).toHaveLength(1);
    expect(picked[0].perkId).toBe('criticalResonance');
    expect(picked[0].auto).toBe(true);
    expect(picked[0].reason).toBeTruthy();
  });
});
