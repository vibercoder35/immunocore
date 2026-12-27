// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { registerSW } from 'virtual:pwa-register';
import { MUTAGEN_MAX_COPIES, MUTAGEN_MAX_SLOTS } from '../../src/data/mutagens';
import { STAT_MAP } from '../../src/data/upgrades';
import {
  createDefaultSave,
  exportSaveString,
  importSaveString,
  loadSave,
  persistSave,
  resetSave,
  SAVE_SCHEMA_VERSION,
  STORAGE_KEY,
  validateAndMigrateSave,
} from '../../src/storage/save';
import {
  getPwaRegisterMockState,
  resetPwaRegisterMock,
  setUpdateServiceWorkerImplementation,
  triggerNeedRefresh,
  triggerNeedReload,
  triggerOfflineReady,
  triggerRegisteredSW,
  triggerRegisterError,
} from '../mocks/pwaRegister';

function makeEarlyV1Fixture() {
  return {
    schemaVersion: 1,
    updatedAt: '2026-01-01T00:00:00.000Z',
    dna: 42,
    selectedStrain: 1,
    unlockedStrains: 1,
    highestWaveByStrain: { '1': 14, '2': 0, '3': 0, '4': 0, '5': 0 },
    genomeLevels: { cytotoxicity: 4, maxIntegrity: 3 },
    unlockedTraits: { knockback: true },
    researchLevels: { primedCytoplasm: 2 },
    responseLevels: { feverPulse: 1 },
    settings: {
      showFloatingNumbers: false,
      reducedParticles: true,
      muted: true,
      volume: 0.25,
      targetingPriority: 'highestHp',
    },
    lifetimeStats: {
      runsCompleted: 3,
      totalKills: 120,
      totalBossKills: 1,
      totalDnaEarned: 99,
    },
    activeRun: {
      strainId: 1,
      wave: 5,
      waveElapsed: 4.5,
      atp: 60,
      dnaEarned: 12,
      dnaKills: 8,
      dnaWaves: 4,
      dnaBosses: 0,
      runLevels: { cytotoxicity: 2 },
      integrity: 85,
      duration: 100,
      kills: 50,
      bossKills: 0,
      atpSpent: 40,
      peakDps: 25,
      gameSpeed: 2,
      responseCooldowns: { feverPulse: 5, cytokineStorm: 12, adrenalineSurge: 15 },
    },
  };
}

describe('save schema constants and createDefaultSave()', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    window.localStorage.clear();
  });

  it('exposes locked STORAGE_KEY and valid SAVE_SCHEMA_VERSION >= 2', () => {
    expect(STORAGE_KEY).toBe('immunocore_save_v1');
    expect(Number.isInteger(SAVE_SCHEMA_VERSION)).toBe(true);
    expect(SAVE_SCHEMA_VERSION).toBeGreaterThanOrEqual(2);
  });

  it('creates a clean default save matching baseline invariants', () => {
    const def = createDefaultSave();
    expect(def.schemaVersion).toBe(SAVE_SCHEMA_VERSION);
    expect(Number.isNaN(Date.parse(def.updatedAt))).toBe(false);
    expect(def).toMatchObject({
      schemaVersion: SAVE_SCHEMA_VERSION,
      dna: 0,
      plasmids: 0,
      mutagenBayUnlocked: false,
      mutagenSlotsUnlocked: 1,
      mutagenCopies: {},
      equippedMutagens: [],
      claimedMilestones: [],
      selectedStrain: 1,
      unlockedStrains: 1,
      highestWaveByStrain: { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0 },
      genomeLevels: {},
      unlockedTraits: {},
      researchLevels: {},
      responseLevels: {},
      settings: {
        showFloatingNumbers: true,
        reducedParticles: false,
        muted: false,
        volume: 0.5,
        targetingPriority: 'closest',
      },
      lifetimeStats: {
        runsCompleted: 0,
        totalKills: 0,
        totalBossKills: 0,
        totalDnaEarned: 0,
        totalPlasmidsEarned: 0,
      },
      activeRun: null,
    });
  });
});

describe('validateAndMigrateSave() — round-trip, migration, and rejection', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    window.localStorage.clear();
  });

  it('round-trips a valid mutated save through JSON without data loss', () => {
    const def = createDefaultSave();
    def.dna = 250;
    def.unlockedStrains = 2;
    def.selectedStrain = 2;
    def.highestWaveByStrain['1'] = 104;
    def.genomeLevels.cytotoxicity = 5;
    def.unlockedTraits.orbitingTCells = true;
    def.unlockedTraits.multishot = true;
    def.unlockedTraits.bounce = true;
    def.responseLevels.feverPulse = 2;
    def.responseLevels.cytokineStorm = 1;
    def.responseLevels.adrenalineSurge = 1;

    const roundTrip = validateAndMigrateSave(JSON.parse(JSON.stringify(def)));
    expect(roundTrip.ok).toBe(true);
    expect(roundTrip.data).toBeDefined();
    expect(roundTrip.data!.schemaVersion).toBe(SAVE_SCHEMA_VERSION);
    expect(roundTrip.data!.dna).toBe(250);
    expect(roundTrip.data!.unlockedStrains).toBe(2);
    expect(roundTrip.data!.selectedStrain).toBe(2);
    expect(roundTrip.data!.genomeLevels.cytotoxicity).toBe(5);
    expect(roundTrip.data!.highestWaveByStrain['1']).toBe(104);
    expect(roundTrip.data!.unlockedTraits).toMatchObject({
      orbitingTCells: true,
      multishot: true,
      bounce: true,
    });
    expect(roundTrip.data!.responseLevels).toMatchObject({
      feverPulse: 2,
      cytokineStorm: 1,
      adrenalineSurge: 1,
    });
    expect(roundTrip.data!.mutagenBayUnlocked).toBe(true);
  });

  it('migrates early v1 save to current schema preserving every field without data loss', () => {
    const migEarly = validateAndMigrateSave(makeEarlyV1Fixture());
    expect(migEarly.ok).toBe(true);
    expect(migEarly.data).toBeDefined();
    const data = migEarly.data!;

    expect(data.schemaVersion).toBe(SAVE_SCHEMA_VERSION);
    expect(data.updatedAt).toBe('2026-01-01T00:00:00.000Z');
    expect(data.dna).toBe(42);
    expect(data.plasmids).toBe(0);
    expect(data.mutagenBayUnlocked).toBe(false);
    expect(data.mutagenSlotsUnlocked).toBe(1);
    expect(data.mutagenCopies).toEqual({});
    expect(data.equippedMutagens).toEqual([]);
    expect(data.claimedMilestones).toEqual([]);
    expect(data.genomeLevels.cytotoxicity).toBe(4);
    expect(data.genomeLevels.maxIntegrity).toBe(3);
    expect(data.unlockedTraits.knockback).toBe(true);
    expect(data.researchLevels.primedCytoplasm).toBe(2);
    expect(data.responseLevels.feverPulse).toBe(1);
    expect(data.settings).toMatchObject({
      showFloatingNumbers: false,
      reducedParticles: true,
      muted: true,
      volume: 0.25,
      targetingPriority: 'highestHp',
    });
    expect(data.lifetimeStats).toMatchObject({
      runsCompleted: 3,
      totalKills: 120,
      totalBossKills: 1,
      totalDnaEarned: 99,
      totalPlasmidsEarned: 0,
    });
    expect(data.activeRun).not.toBeNull();
    expect(data.activeRun!.shield).toBe(0);
    expect(data.activeRun!.mitosisUsed).toBe(false);
    expect(data.activeRun!.equippedMutagens).toEqual([]);
    expect(data.activeRun!.plasmidsBosses).toBe(0);
    expect(data.activeRun!.plasmidsMilestones).toBe(0);
  });

  it('auto-unlocks Mutagen Bay across all four unlock gates on migration', () => {
    const earlyV1 = makeEarlyV1Fixture();

    const lateV1 = {
      ...earlyV1,
      unlockedStrains: 2,
      highestWaveByStrain: { '1': 102, '2': 0, '3': 0, '4': 0, '5': 0 },
    };
    const migLate = validateAndMigrateSave(lateV1);
    expect(migLate.ok).toBe(true);
    expect(migLate.data!.mutagenBayUnlocked).toBe(true);

    // Gate 1: explicit mutagenBayUnlocked flag
    const gateFlag = validateAndMigrateSave({
      ...earlyV1,
      mutagenBayUnlocked: true,
      unlockedStrains: 1,
      highestWaveByStrain: { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0 },
    });
    expect(gateFlag.ok).toBe(true);
    expect(gateFlag.data!.mutagenBayUnlocked).toBe(true);

    // Gate 2: unlockedStrains >= 2
    const gateStrain = validateAndMigrateSave({
      ...earlyV1,
      unlockedStrains: 2,
      highestWaveByStrain: { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0 },
    });
    expect(gateStrain.ok).toBe(true);
    expect(gateStrain.data!.mutagenBayUnlocked).toBe(true);

    // Gate 3: Strain 1 highest wave >= 100
    const gateS1W100 = validateAndMigrateSave({
      ...earlyV1,
      unlockedStrains: 1,
      highestWaveByStrain: { '1': 100, '2': 0, '3': 0, '4': 0, '5': 0 },
    });
    expect(gateS1W100.ok).toBe(true);
    expect(gateS1W100.data!.mutagenBayUnlocked).toBe(true);

    // Gate 4: Strain 2 highest wave >= 50
    const gateS2W50 = validateAndMigrateSave({
      ...earlyV1,
      unlockedStrains: 1,
      highestWaveByStrain: { '1': 0, '2': 50, '3': 0, '4': 0, '5': 0 },
    });
    expect(gateS2W50.ok).toBe(true);
    expect(gateS2W50.data!.mutagenBayUnlocked).toBe(true);

    // Strictly below all four gates stays locked
    const belowAll = validateAndMigrateSave({
      ...earlyV1,
      mutagenBayUnlocked: false,
      unlockedStrains: 1,
      highestWaveByStrain: { '1': 99, '2': 49, '3': 0, '4': 0, '5': 0 },
    });
    expect(belowAll.ok).toBe(true);
    expect(belowAll.data!.mutagenBayUnlocked).toBe(false);
  });

  it('passes through a valid v2 save and migrates omitted schemaVersion cleanly', () => {
    const v2Payload = {
      schemaVersion: 2,
      updatedAt: '2026-02-01T12:00:00.000Z',
      dna: 320,
      plasmids: 120,
      mutagenBayUnlocked: true,
      mutagenSlotsUnlocked: 3,
      mutagenCopies: { cytotoxicSurge: 4, cellularMitosis: 1 },
      equippedMutagens: ['cytotoxicSurge', 'cellularMitosis'],
      claimedMilestones: ['1:50', '2:100'],
      selectedStrain: 2,
      unlockedStrains: 2,
      highestWaveByStrain: { '1': 110, '2': 55, '3': 0, '4': 0, '5': 0 },
      genomeLevels: { cytotoxicity: 8 },
      unlockedTraits: { bounce: true },
      researchLevels: { acceleratedCulture: 2 },
      responseLevels: { cytokineStorm: 1 },
    };

    const migV2 = validateAndMigrateSave(v2Payload);
    expect(migV2.ok).toBe(true);
    expect(migV2.data!.schemaVersion).toBe(SAVE_SCHEMA_VERSION);
    expect(migV2.data!.plasmids).toBe(120);
    expect(migV2.data!.mutagenSlotsUnlocked).toBe(3);
    expect(migV2.data!.mutagenCopies).toEqual({ cytotoxicSurge: 4, cellularMitosis: 1 });
    expect(migV2.data!.equippedMutagens).toEqual(['cytotoxicSurge', 'cellularMitosis']);
    expect(migV2.data!.claimedMilestones).toEqual(['1:50', '2:100']);

    const { schemaVersion: _omitted, ...withoutSchema } = makeEarlyV1Fixture();
    void _omitted;
    const migUndefined = validateAndMigrateSave(withoutSchema);
    expect(migUndefined.ok).toBe(true);
    expect(migUndefined.data!.schemaVersion).toBe(SAVE_SCHEMA_VERSION);
    expect(migUndefined.data!.dna).toBe(42);
  });

  it('rejects future schema versions, non-numeric schemaVersion, and non-object payloads', () => {
    const nextSchema = validateAndMigrateSave({ schemaVersion: SAVE_SCHEMA_VERSION + 1, dna: 10 });
    expect(nextSchema.ok).toBe(false);
    expect(nextSchema.error).toContain('newer than supported');

    const farFuture = validateAndMigrateSave({ schemaVersion: 99, dna: 10 });
    expect(farFuture.ok).toBe(false);
    expect(farFuture.error).toBeDefined();

    const nonNumericSchema = validateAndMigrateSave({ schemaVersion: '2', dna: 10 });
    expect(nonNumericSchema.ok).toBe(false);
    expect(nonNumericSchema.error).toBeDefined();

    expect(validateAndMigrateSave(['not', 'an', 'object']).ok).toBe(false);
    expect(validateAndMigrateSave(null).ok).toBe(false);
    expect(validateAndMigrateSave('string-payload').ok).toBe(false);
    expect(validateAndMigrateSave(123).ok).toBe(false);
  });
});

describe('validateAndMigrateSave() — full sanitization', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    window.localStorage.clear();
  });

  it('sanitizes negative, over-cap, NaN, Infinity, and unknown core fields', () => {
    const dirty = validateAndMigrateSave({
      schemaVersion: 1,
      dna: -50,
      plasmids: Number.POSITIVE_INFINITY,
      unlockedStrains: 99,
      selectedStrain: 99,
      genomeLevels: { cytotoxicity: -2, orbitingTCells: 999, fakeStat: 10 },
    });

    expect(dirty.ok).toBe(true);
    const data = dirty.data!;
    expect(data.schemaVersion).toBe(SAVE_SCHEMA_VERSION);
    expect(data.dna).toBe(0);
    expect(data.plasmids).toBe(0);
    expect(data.unlockedStrains).toBe(5);
    expect(data.selectedStrain).toBe(5);
    expect(data.genomeLevels.cytotoxicity).toBeUndefined();
    expect(data.genomeLevels.orbitingTCells).toBe(STAT_MAP.orbitingTCells.maxLevel);
    expect((data.genomeLevels as Record<string, unknown>).fakeStat).toBeUndefined();

    const clampedStrain = validateAndMigrateSave({
      schemaVersion: SAVE_SCHEMA_VERSION,
      dna: Number.NaN,
      unlockedStrains: 1,
      selectedStrain: 4,
    });
    expect(clampedStrain.ok).toBe(true);
    expect(clampedStrain.data!.dna).toBe(0);
    expect(clampedStrain.data!.selectedStrain).toBe(1);
  });

  it('sanitizes mutagen slots, copies, equipped list, milestones, research, and responses', () => {
    const res = validateAndMigrateSave({
      schemaVersion: SAVE_SCHEMA_VERSION,
      mutagenSlotsUnlocked: 99,
      mutagenCopies: {
        cytotoxicSurge: 999,
        cryoViscosity: 2,
        cellularMitosis: 0,
        lysisCascade: -4,
        metabolicOverclock: Number.NaN,
        fakeMutagen: 10,
      },
      equippedMutagens: [
        'cytotoxicSurge',
        'cytotoxicSurge',
        'fakeMutagen',
        'cellularMitosis',
        'cryoViscosity',
      ],
      claimedMilestones: ['1:50', '1:50', '2:100', '5:150', '0:50', '6:50', '1:75', '1:200', 'invalid', 123],
      researchLevels: { primedCytoplasm: 2, fakeResearch: 5 },
      responseLevels: { feverPulse: 1, fakeResponse: 5 },
    });

    expect(res.ok).toBe(true);
    const data = res.data!;
    expect(data.mutagenSlotsUnlocked).toBe(MUTAGEN_MAX_SLOTS);
    expect(data.mutagenCopies).toEqual({
      cytotoxicSurge: MUTAGEN_MAX_COPIES,
      cryoViscosity: 2,
    });
    expect(data.equippedMutagens).toEqual(['cytotoxicSurge', 'cryoViscosity']);
    expect(data.claimedMilestones).toEqual(['1:50', '2:100', '5:150']);
    expect(data.researchLevels.primedCytoplasm).toBe(2);
    expect((data.researchLevels as Record<string, unknown>).fakeResearch).toBeUndefined();
    expect(data.responseLevels.feverPulse).toBe(1);
    expect((data.responseLevels as Record<string, unknown>).fakeResponse).toBeUndefined();

    // Slots lower bound + truncation of equippedMutagens to mutagenSlotsUnlocked
    const lowSlot = validateAndMigrateSave({
      schemaVersion: SAVE_SCHEMA_VERSION,
      mutagenSlotsUnlocked: 0,
      mutagenCopies: { cytotoxicSurge: 1, cryoViscosity: 1 },
      equippedMutagens: ['cytotoxicSurge', 'cryoViscosity'],
    });
    expect(lowSlot.ok).toBe(true);
    expect(lowSlot.data!.mutagenSlotsUnlocked).toBe(1);
    expect(lowSlot.data!.equippedMutagens).toEqual(['cytotoxicSurge']);
  });

  it('sanitizes activeRun snapshots and settings fields', () => {
    const deadRun = validateAndMigrateSave({
      schemaVersion: SAVE_SCHEMA_VERSION,
      activeRun: { strainId: 1, wave: 3, integrity: 0 },
    });
    expect(deadRun.ok).toBe(true);
    expect(deadRun.data!.activeRun).toBeNull();

    const negIntegrityRun = validateAndMigrateSave({
      schemaVersion: SAVE_SCHEMA_VERSION,
      activeRun: { strainId: 1, wave: 3, integrity: -5 },
    });
    expect(negIntegrityRun.ok).toBe(true);
    expect(negIntegrityRun.data!.activeRun).toBeNull();

    const validRun = validateAndMigrateSave({
      schemaVersion: SAVE_SCHEMA_VERSION,
      settings: {
        volume: 2.5,
        targetingPriority: 'bogus',
      },
      activeRun: {
        strainId: 2,
        wave: 12,
        waveElapsed: 99,
        integrity: 50,
        gameSpeed: 99,
        equippedMutagens: [
          { id: 'cytotoxicSurge', level: 99 },
          { id: 'cytotoxicSurge', level: 2 },
          { id: 'fakeMutagen', level: 3 },
          { id: 'cryoViscosity', level: 0 },
          { id: 'lysisCascade', level: 2 },
          { id: 'symbioticShield', level: 3 },
          { id: 'cellularMitosis', level: 4 },
          { id: 'tCellOverdrive', level: 5 },
        ],
      },
    });
    expect(validRun.ok).toBe(true);
    expect(validRun.data!.settings.volume).toBe(1);
    expect(validRun.data!.settings.targetingPriority).toBe('closest');
    expect(validRun.data!.activeRun).not.toBeNull();
    expect(validRun.data!.activeRun!.waveElapsed).toBe(23.9);
    expect(validRun.data!.activeRun!.gameSpeed).toBe(6);
    expect(validRun.data!.activeRun!.equippedMutagens).toEqual([
      { id: 'cytotoxicSurge', level: 5 },
      { id: 'cryoViscosity', level: 1 },
      { id: 'lysisCascade', level: 2 },
      { id: 'symbioticShield', level: 3 },
      { id: 'cellularMitosis', level: 4 },
    ]);

    const lowVol = validateAndMigrateSave({
      schemaVersion: SAVE_SCHEMA_VERSION,
      settings: { volume: -1 },
    });
    expect(lowVol.ok).toBe(true);
    expect(lowVol.data!.settings.volume).toBe(0);

    const nanVol = validateAndMigrateSave({
      schemaVersion: SAVE_SCHEMA_VERSION,
      settings: { volume: Number.NaN },
    });
    expect(nanVol.ok).toBe(true);
    expect(nanVol.data!.settings.volume).toBe(0.5);
  });
});

describe('localStorage persistence & JSON import/export', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    window.localStorage.clear();
  });

  it('loads default save when storage is empty, corrupt, or holds a future schema', () => {
    const empty = loadSave();
    expect(empty.schemaVersion).toBe(SAVE_SCHEMA_VERSION);
    expect(empty.dna).toBe(0);

    window.localStorage.setItem(STORAGE_KEY, '{broken-json');
    expect(loadSave().dna).toBe(0);

    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ schemaVersion: SAVE_SCHEMA_VERSION + 1, dna: 999 }),
    );
    expect(loadSave().dna).toBe(0);
  });

  it('persists, reloads, and resets saves via window.localStorage', () => {
    const custom = createDefaultSave();
    custom.dna = 500;
    custom.plasmids = 45;
    custom.genomeLevels.cytotoxicity = 7;
    custom.unlockedTraits.multishot = true;
    custom.responseLevels.feverPulse = 2;
    custom.highestWaveByStrain['1'] = 40;
    custom.settings.muted = true;

    const ok = persistSave(custom);
    expect(ok).toBe(true);
    expect(window.localStorage.getItem(STORAGE_KEY)).not.toBeNull();

    const loaded = loadSave();
    expect(loaded.schemaVersion).toBe(SAVE_SCHEMA_VERSION);
    expect(loaded.dna).toBe(500);
    expect(loaded.plasmids).toBe(45);
    expect(loaded.genomeLevels.cytotoxicity).toBe(7);
    expect(loaded.unlockedTraits.multishot).toBe(true);
    expect(loaded.responseLevels.feverPulse).toBe(2);
    expect(loaded.highestWaveByStrain['1']).toBe(40);
    expect(loaded.settings.muted).toBe(true);

    const fresh = resetSave();
    expect(fresh.dna).toBe(0);
    expect(loadSave().dna).toBe(0);
  });

  it('exports and imports save JSON round-trip and rejects invalid inputs without clobbering existing data', () => {
    const custom = createDefaultSave();
    custom.dna = 777;
    custom.genomeLevels.maxIntegrity = 6;
    custom.settings.volume = 0.8;

    const exported = exportSaveString(custom);
    const parsedExport = JSON.parse(exported) as { schemaVersion: number; updatedAt: string };
    expect(parsedExport.schemaVersion).toBe(SAVE_SCHEMA_VERSION);
    expect(Number.isNaN(Date.parse(parsedExport.updatedAt))).toBe(false);

    window.localStorage.clear();
    const imported = importSaveString(exported);
    expect(imported.ok).toBe(true);
    expect(imported.data?.dna).toBe(777);
    expect(imported.data?.genomeLevels.maxIntegrity).toBe(6);
    expect(window.localStorage.getItem(STORAGE_KEY)).not.toBeNull();
    expect(loadSave().dna).toBe(777);

    // Invalid imports must fail and preserve existing localStorage save
    expect(importSaveString('').ok).toBe(false);
    expect(importSaveString('   ').ok).toBe(false);
    expect(importSaveString('{bad').ok).toBe(false);
    expect(
      importSaveString(JSON.stringify({ schemaVersion: SAVE_SCHEMA_VERSION + 1, dna: 1 })).ok,
    ).toBe(false);

    const stillIntact = loadSave();
    expect(stillIntact.dna).toBe(777);
    expect(stillIntact.genomeLevels.maxIntegrity).toBe(6);
  });
});

describe('virtual:pwa-register Vitest alias & mock', () => {
  afterEach(() => {
    resetPwaRegisterMock();
  });

  it('resolves virtual:pwa-register to the shared mock singleton and fires all callbacks', async () => {
    const onNeedRefresh = vi.fn();
    const onOfflineReady = vi.fn();
    const onNeedReload = vi.fn();
    const onRegisteredSW = vi.fn();
    const onRegisterError = vi.fn();

    const updateSW = registerSW({
      immediate: false,
      onNeedRefresh,
      onOfflineReady,
      onNeedReload,
      onRegisteredSW,
      onRegisterError,
    });

    const state = getPwaRegisterMockState();
    expect(state.registerCalls).toHaveLength(1);
    expect(state.lastOptions?.immediate).toBe(false);

    triggerNeedRefresh();
    triggerOfflineReady();
    triggerNeedReload();
    triggerRegisteredSW('/sw.js', undefined);
    const regErr = new Error('sw failed');
    triggerRegisterError(regErr);

    expect(onNeedRefresh).toHaveBeenCalledTimes(1);
    expect(onOfflineReady).toHaveBeenCalledTimes(1);
    expect(onNeedReload).toHaveBeenCalledTimes(1);
    expect(onRegisteredSW).toHaveBeenCalledWith('/sw.js', undefined);
    expect(onRegisterError).toHaveBeenCalledWith(regErr);

    const customUpdate = vi.fn();
    setUpdateServiceWorkerImplementation(customUpdate);
    await updateSW(true);
    await updateSW(false);

    expect(state.updateCalls).toEqual([{ reloadPage: true }, { reloadPage: false }]);
    expect(customUpdate).toHaveBeenNthCalledWith(1, true);
    expect(customUpdate).toHaveBeenNthCalledWith(2, false);

    // Also verify fallback to onRegistered when onRegisteredSW is omitted
    const onRegistered = vi.fn();
    registerSW({ onRegistered });
    triggerRegisteredSW('/sw.js', undefined);
    expect(onRegistered).toHaveBeenCalledWith(undefined);

    resetPwaRegisterMock();
    expect(state.registerCalls).toHaveLength(0);
    expect(state.lastOptions).toBeNull();
    expect(state.updateCalls).toHaveLength(0);
  });
});
