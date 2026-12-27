import { describe, expect, it } from 'vitest';
import {
  ALL_MILESTONE_WAVES,
  DNA_MILESTONE_WAVE,
  getMilestoneDnaReward,
  getMilestonePlasmidReward,
  getStrainMilestones,
  MILESTONE_DNA_REWARDS,
  WAVE_MILESTONES,
} from '../../src/data/mutagens';
import {
  BIOFILM_AURA_DR,
  BIOFILM_AURA_RADIUS,
  createEmptyTelemetrySnapshot,
  DAMAGE_SOURCES,
  getWaveBaseAtpPerKill,
  PATHOGEN_CODEX_META,
  PATHOGEN_CONFIGS,
  PATHOGEN_TYPES,
  PHAGE_LATCH_MAX_SLOW,
  PHAGE_LATCH_SLOW_PER_STACK,
  STRAINS,
} from '../../src/data/strains';

function isPurpleHex(hex: string): boolean {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return false;
  const r = parseInt(m[1].slice(0, 2), 16);
  const g = parseInt(m[1].slice(2, 4), 16);
  const b = parseInt(m[1].slice(4, 6), 16);
  return r > 90 && b > 120 && g < Math.min(r, b) * 0.72;
}

describe('Pathogen catalog (8 archetypes), mechanic constants, and Specimen Codex metadata', () => {
  it('defines all 8 pathogen types with locked early wave thresholds and new mid/late archetypes', () => {
    expect(PATHOGEN_TYPES).toEqual([
      'bacillus',
      'virus',
      'spore',
      'amoeba',
      'coccus',
      'biofilm',
      'phage',
      'superbug',
    ]);
    expect(Object.keys(PATHOGEN_CONFIGS)).toHaveLength(8);

    // Existing 5 preserved
    expect(PATHOGEN_CONFIGS.bacillus.minWave).toBe(1);
    expect(PATHOGEN_CONFIGS.virus.minWave).toBe(2);
    expect(PATHOGEN_CONFIGS.spore.minWave).toBe(4);
    expect(PATHOGEN_CONFIGS.amoeba.minWave).toBe(7);
    expect(PATHOGEN_CONFIGS.superbug.minWave).toBe(10);

    // New 3 archetypes
    expect(PATHOGEN_CONFIGS.coccus.minWave).toBe(15);
    expect(PATHOGEN_CONFIGS.biofilm.minWave).toBe(25);
    expect(PATHOGEN_CONFIGS.phage.minWave).toBe(35);

    // Biofilm & Phage tuning constants
    expect(BIOFILM_AURA_RADIUS).toBe(74);
    expect(BIOFILM_AURA_DR).toBeCloseTo(0.38, 10);
    expect(PHAGE_LATCH_SLOW_PER_STACK).toBeCloseTo(0.12, 10);
    expect(PHAGE_LATCH_MAX_SLOW).toBeCloseTo(0.45, 10);

    for (const type of PATHOGEN_TYPES) {
      const cfg = PATHOGEN_CONFIGS[type];
      expect(cfg.type).toBe(type);
      expect(cfg.hpMult).toBeGreaterThan(0);
      expect(cfg.dmgMult).toBeGreaterThan(0);
      expect(cfg.speed).toBeGreaterThan(0);
      expect(cfg.radius).toBeGreaterThan(0);
    }
  });

  it('provides complete dark-field non-purple PATHOGEN_CODEX_META documenting boss immunities', () => {
    expect(Object.keys(PATHOGEN_CODEX_META)).toHaveLength(8);

    for (const type of PATHOGEN_TYPES) {
      const meta = PATHOGEN_CODEX_META[type];
      expect(meta).toBeDefined();
      expect(meta.type).toBe(type);
      expect(meta.minWave).toBe(PATHOGEN_CONFIGS[type].minWave);
      expect(meta.name.length).toBeGreaterThan(0);
      expect(meta.role.length).toBeGreaterThan(0);
      expect(meta.summary.length).toBeGreaterThan(0);
      expect(meta.specialRules.length).toBeGreaterThanOrEqual(1);
      expect(meta.counterplay.length).toBeGreaterThan(0);
      expect(meta.accentHex).toMatch(/^#[0-9a-f]{6}$/i);
      expect(isPurpleHex(meta.accentHex)).toBe(false);
    }

    const bossRules = PATHOGEN_CODEX_META.superbug.specialRules.join(' ').toLowerCase();
    expect(bossRules).toContain('t-cell');
    expect(bossRules).toContain('knockback');
    expect(bossRules).toContain('antigen spikes');
    expect(bossRules).toContain('50%');
  });

  it('creates fresh non-aliased CombatTelemetrySnapshot objects across all 7 sources and 8 pathogens', () => {
    expect(DAMAGE_SOURCES).toHaveLength(7);
    const snapA = createEmptyTelemetrySnapshot();
    const snapB = createEmptyTelemetrySnapshot();

    expect(snapA).not.toBe(snapB);
    expect(snapA.damageDealt).not.toBe(snapB.damageDealt);
    expect(snapA.damageTakenByPathogen).not.toBe(snapB.damageTakenByPathogen);
    expect(snapA.killsByPathogen).not.toBe(snapB.killsByPathogen);

    expect(Object.keys(snapA.damageDealt).sort()).toEqual([...DAMAGE_SOURCES].sort());
    expect(Object.keys(snapA.damageTakenByPathogen).sort()).toEqual([...PATHOGEN_TYPES].sort());
    expect(Object.keys(snapA.killsByPathogen).sort()).toEqual([...PATHOGEN_TYPES].sort());

    snapA.damageDealt.antibody = 500;
    snapA.damageTakenByPathogen.bacillus = 42;
    snapA.killsByPathogen.superbug = 1;
    expect(snapB.damageDealt.antibody).toBe(0);
    expect(snapB.damageTakenByPathogen.bacillus).toBe(0);
    expect(snapB.killsByPathogen.superbug).toBe(0);
  });
});

describe('Strain Culture Conditions & Balance Locks', () => {
  it('keeps Strain 1 strictly neutral and preserves Wave 1 ATP === 1 balance lock', () => {
    const s1 = STRAINS[0];
    expect(s1.id).toBe(1);
    expect(getWaveBaseAtpPerKill(1, s1)).toBe(1);
    expect(s1.hpMult).toBe(1);
    expect(s1.dmgMult).toBe(1);
    expect(s1.dnaMult).toBe(1);
    expect(s1.atpMult).toBe(1);

    const env = s1.environment;
    expect(env.name.length).toBeGreaterThan(0);
    expect(env.description.length).toBeGreaterThan(0);
    expect(env.minWaveOverrides).toBeUndefined();
    expect(env.weightMults).toBeUndefined();
    expect(env.speedMultByType).toBeUndefined();
    expect(env.daughterSpeedMult).toBeUndefined();
    expect(env.viralBurstWaveMin).toBeUndefined();
    expect(env.viralBurstCount).toBeUndefined();
    expect(env.bossApexCombo).toBeUndefined();
  });

  it('gives Strains 2-5 distinct non-neutral Culture Conditions while preserving tintHex', () => {
    expect(STRAINS).toHaveLength(5);
    const names = new Set(STRAINS.map((s) => s.environment.name));
    expect(names.size).toBe(5);

    for (const s of STRAINS) {
      expect(s.tintHex).toMatch(/^#[0-9a-f]{6}$/i);
      expect(isPurpleHex(s.tintHex)).toBe(false);
    }

    // Strain 2: earlier spores
    expect(STRAINS[1].environment.minWaveOverrides?.spore).toBeLessThan(PATHOGEN_CONFIGS.spore.minWave);
    expect(STRAINS[1].environment.weightMults?.spore).toBeGreaterThan(1);

    // Strain 3: faster viruses + viral bursts
    expect(STRAINS[2].environment.speedMultByType?.virus).toBeGreaterThan(1);
    expect(STRAINS[2].environment.viralBurstCount).toBeGreaterThan(0);

    // Strain 4: higher amoeba density & earlier amoeba
    expect(STRAINS[3].environment.weightMults?.amoeba).toBeGreaterThan(1);
    expect(STRAINS[3].environment.minWaveOverrides?.amoeba).toBeLessThan(PATHOGEN_CONFIGS.amoeba.minWave);

    // Strain 5: apex combo boss phase
    expect(STRAINS[4].environment.bossApexCombo).toBe(true);
  });
});

describe('Strain Milestone Track (W25 DNA + W50/100/150 Plasmids)', () => {
  it('keeps WAVE_MILESTONES strictly [50, 100, 150] and hardens getMilestonePlasmidReward against invalid waves', () => {
    expect(WAVE_MILESTONES).toEqual([50, 100, 150]);
    expect(DNA_MILESTONE_WAVE).toBe(25);
    expect(ALL_MILESTONE_WAVES).toEqual([25, 50, 100, 150]);

    // Valid plasmid milestones preserved
    expect(getMilestonePlasmidReward(1, 50)).toBe(15);
    expect(getMilestonePlasmidReward(1, 100)).toBe(35);
    expect(getMilestonePlasmidReward(1, 150)).toBe(65);
    expect(getMilestonePlasmidReward(2, 50)).toBe(33);
    expect(getMilestonePlasmidReward(5, 150)).toBe(780);

    // Non-plasmid milestone waves MUST return 0 (never fallback to 65!)
    expect(getMilestonePlasmidReward(1, 25)).toBe(0);
    expect(getMilestonePlasmidReward(5, 25)).toBe(0);
    expect(getMilestonePlasmidReward(1, 0)).toBe(0);
    expect(getMilestonePlasmidReward(1, 75)).toBe(0);
    expect(getMilestonePlasmidReward(1, Number.NaN)).toBe(0);
  });

  it('computes exact Wave 25 DNA rewards and 4-node getStrainMilestones tracks for Strains 1-5', () => {
    expect(MILESTONE_DNA_REWARDS).toEqual([45, 110, 250, 580, 1400]);

    for (let s = 1; s <= 5; s++) {
      expect(getMilestoneDnaReward(s)).toBe(MILESTONE_DNA_REWARDS[s - 1]);
      expect(getMilestoneDnaReward(s, 25)).toBe(MILESTONE_DNA_REWARDS[s - 1]);
      expect(getMilestoneDnaReward(s, 50)).toBe(0);

      const track = getStrainMilestones(s);
      expect(track).toHaveLength(4);
      expect(track.map((m) => m.wave)).toEqual([25, 50, 100, 150]);

      expect(track[0]).toEqual({
        wave: 25,
        rewardType: 'dna',
        amount: MILESTONE_DNA_REWARDS[s - 1],
      });
      expect(track[1].rewardType).toBe('plasmids');
      expect(track[1].amount).toBe(getMilestonePlasmidReward(s, 50));
      expect(track[1].unlocksMutagenBay).toBe(s === 2 ? true : undefined);

      expect(track[2].rewardType).toBe('plasmids');
      expect(track[2].amount).toBe(getMilestonePlasmidReward(s, 100));
      expect(track[2].unlocksStrain).toBe(s < 5 ? s + 1 : undefined);
      expect(track[2].unlocksMutagenBay).toBe(s === 1 ? true : undefined);

      expect(track[3]).toEqual({
        wave: 150,
        rewardType: 'plasmids',
        amount: getMilestonePlasmidReward(s, 150),
      });
    }
  });
});
