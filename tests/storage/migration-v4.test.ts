import { describe, expect, it } from 'vitest';
import { MUTAGEN_MAX_COPIES, MUTAGEN_MAX_OVERCLOCK } from '../../src/data/mutagens';
import {
  createDefaultSave,
  MAX_RUN_HISTORY,
  SAVE_SCHEMA_VERSION,
  validateAndMigrateSave,
} from '../../src/storage/save';

describe('Save Schema v4 migration & validation', () => {
  it('migrates v3 saves cleanly to v4 with defaults and no data loss', () => {
    const v3 = {
      schemaVersion: 3,
      updatedAt: '2026-12-20T12:00:00.000Z',
      dna: 320,
      plasmids: 45,
      mutagenBayUnlocked: true,
      mutagenSlotsUnlocked: 2,
      mutagenCopies: { cytotoxicSurge: 15, cryoViscosity: 4 },
      equippedMutagens: ['cytotoxicSurge', 'cryoViscosity'],
      mutagenPresets: [
        { name: 'Farm', mutagens: ['cytotoxicSurge'] },
        { name: 'Push', mutagens: [] },
        { name: 'Boss', mutagens: [] },
      ],
      selectedStrain: 2,
      unlockedStrains: 2,
      highestWaveByStrain: { '1': 102, '2': 44, '3': 0, '4': 0, '5': 0 },
      lifetimeStats: {
        runsCompleted: 5,
        totalKills: 900,
        totalBossKills: 6,
        totalDnaEarned: 1200,
        totalPlasmidsEarned: 45,
      },
    };
    const res = validateAndMigrateSave(v3);
    expect(res.ok).toBe(true);
    const d = res.data!;
    expect(d.schemaVersion).toBe(SAVE_SCHEMA_VERSION);
    expect(d.dna).toBe(320);
    expect(d.lastActiveAt).toBe(Date.parse('2026-12-20T12:00:00.000Z'));
    expect(d.selectedPhenotype).toBe('macrophage');
    expect(d.unlockedPhenotypes).toEqual({ macrophage: true });
    expect(d.pressureModifiers).toEqual([]);
    expect(d.runHistory).toEqual([]);
    expect(d.onboardingStep).toBe(3); // skipped for returning players
    expect(d.settings.targetPriorityQueue).toEqual(['phage', 'biofilm', 'closest']);
    expect(d.settings.showDpsRatio).toBe(true);
    expect(d.autonomicConfig.strategy).toBe('cheapest');
    expect(d.autonomicConfig.atpReserve).toBe(0);
    expect(d.autonomicConfig.buyAmount).toBe(1);
  });

  it('caps runHistory to MAX_RUN_HISTORY, gates overclock to Lv5 maxed mutagens, and enforces phenotype unlocks', () => {
    const history = Array.from({ length: 40 }, (_, i) => ({
      id: i + 1,
      strainId: 1,
      waveReached: 10 + i,
      dnaPerMin: i + 1,
      phenotype: 'nkCell',
      equippedMutagens: [{ id: 'cytotoxicSurge', level: 5, overclock: 99 }],
    }));

    const res = validateAndMigrateSave({
      schemaVersion: 4,
      mutagenCopies: {
        cytotoxicSurge: MUTAGEN_MAX_COPIES,
        cryoViscosity: 2, // NOT maxed
      },
      mutagenOverclock: {
        cytotoxicSurge: 99,
        cryoViscosity: 5, // must be stripped!
      },
      unlockedPhenotypes: { neutrophil: true },
      selectedPhenotype: 'nkCell', // NOT unlocked -> fallback to macrophage
      pressureModifiers: ['hypoxicMedium', 'fakePressure', 'hypoxicMedium'],
      runHistory: history,
      autonomicConfig: {
        enabled: true,
        mode: 'pinned',
        pinnedStats: ['cytotoxicity'],
        strategy: 'priority',
        atpReserve: 500,
        buyAmount: 'MAX',
      },
      settings: {
        targetPriorityQueue: ['boss', 'invalid', 'phage', 'boss', 'amoeba', 'closest'],
        ambientEnabled: true,
        ambientVolume: 1.5,
        colorblindMode: true,
        showDpsRatio: false,
        autoReInoculate: true,
      },
    });
    expect(res.ok).toBe(true);
    const d = res.data!;
    expect(d.mutagenOverclock).toEqual({ cytotoxicSurge: MUTAGEN_MAX_OVERCLOCK });
    expect(d.unlockedPhenotypes).toEqual({ macrophage: true, neutrophil: true });
    expect(d.selectedPhenotype).toBe('macrophage');
    expect(d.pressureModifiers).toEqual(['hypoxicMedium']);
    expect(d.runHistory).toHaveLength(MAX_RUN_HISTORY);
    expect(d.runHistory[0].equippedMutagens[0].overclock).toBe(MUTAGEN_MAX_OVERCLOCK);
    expect(d.autonomicConfig.strategy).toBe('priority');
    expect(d.autonomicConfig.atpReserve).toBe(500);
    expect(d.autonomicConfig.buyAmount).toBe('MAX');
    expect(d.settings.targetPriorityQueue).toEqual(['boss', 'phage', 'amoeba']);
    expect(d.settings.ambientVolume).toBe(1);
    expect(d.settings.colorblindMode).toBe(true);
    expect(d.settings.showDpsRatio).toBe(false);
    expect(d.settings.autoReInoculate).toBe(true);

    const fresh = createDefaultSave();
    expect(fresh.onboardingStep).toBe(0);
    expect(fresh.schemaVersion).toBe(4);
    expect(fresh.autonomicConfig.buyAmount).toBe(1);
  });
});
