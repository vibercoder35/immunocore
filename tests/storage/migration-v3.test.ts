// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RESEARCH_MAP, RESPONSE_MAP } from '../../src/data/research';
import { DAMAGE_SOURCES, PATHOGEN_TYPES } from '../../src/data/strains';
import type { ResearchId, ResponseId } from '../../src/data/types';
import {
  createDefaultSave,
  exportSaveString,
  importSaveString,
  loadSave,
  persistSave,
  SAVE_SCHEMA_VERSION,
  STORAGE_KEY,
  validateAndMigrateSave,
} from '../../src/storage/save';

describe('Schema v3 migration, strict validation, sanitization & security hardening', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    window.localStorage.clear();
  });

  // Group 1: Schema version strictness
  it('1. validates schemaVersion strictly (accepts undefined/1/2/3/4 -> 4; rejects invalid/non-int/<1/>4)', () => {
    expect(SAVE_SCHEMA_VERSION).toBe(4);
    expect(STORAGE_KEY).toBe('immunocore_save_v1');

    for (const validVer of [undefined, 1, 2, 3, 4]) {
      const payload = validVer === undefined ? { dna: 10 } : { schemaVersion: validVer, dna: 10 };
      const res = validateAndMigrateSave(payload);
      expect(res.ok).toBe(true);
      expect(res.data!.schemaVersion).toBe(4);
    }

    for (const badVer of [
      0,
      -1,
      1.5,
      2.9,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
      '3',
      null,
      true,
      {},
      [],
    ]) {
      const res = validateAndMigrateSave({ schemaVersion: badVer, dna: 10 });
      expect(res.ok).toBe(false);
      expect(res.error).toBe('Invalid schemaVersion field.');
    }

    for (const futureVer of [5, 6, 99]) {
      const res = validateAndMigrateSave({ schemaVersion: futureVer, dna: 10 });
      expect(res.ok).toBe(false);
      expect(res.error).toBe(`Save schema v${futureVer} is newer than supported v4.`);
    }
  });

  // Group 2: Lossless v1/v2 -> v3 migration + Codex seeding + no v3 re-seed + storage/export/import round-trip
  it('2. migrates v1/v2 saves losslessly, seeds Codex only from v1/v2 without kill inflation, and round-trips v3', () => {
    const v2Save = {
      schemaVersion: 2,
      updatedAt: '2026-06-15T10:00:00.000Z',
      dna: 512,
      plasmids: 85,
      mutagenBayUnlocked: true,
      mutagenSlotsUnlocked: 3,
      mutagenCopies: { cytotoxicSurge: 4, cryoViscosity: 2 },
      equippedMutagens: ['cytotoxicSurge', 'cryoViscosity'],
      claimedMilestones: ['1:50', '1:100'],
      selectedStrain: 2,
      unlockedStrains: 2,
      highestWaveByStrain: { '1': 112, '2': 38, '3': 0, '4': 0, '5': 0 },
      genomeLevels: { cytotoxicity: 9, maxIntegrity: 7 },
      unlockedTraits: { bounce: true, orbitingTCells: true },
      researchLevels: { helixAmplification: 3, adaptiveTargeting: 1 },
      responseLevels: { feverPulse: 2, cytokineStorm: 1 },
      settings: {
        showFloatingNumbers: false,
        reducedParticles: true,
        muted: false,
        volume: 0.7,
        targetingPriority: 'bossFirst',
      },
      lifetimeStats: {
        runsCompleted: 14,
        totalKills: 4200,
        totalBossKills: 18,
        totalDnaEarned: 1950,
        totalPlasmidsEarned: 110,
      },
      activeRun: {
        strainId: 2,
        wave: 21,
        waveElapsed: 11.2,
        atp: 120,
        atpSpent: 380,
        dnaEarned: 95,
        dnaKills: 60,
        dnaWaves: 25,
        dnaBosses: 10,
        runLevels: { cytotoxicity: 4 },
        integrity: 180,
        duration: 420,
        kills: 310,
        bossKills: 2,
        peakDps: 88,
        gameSpeed: 3,
        responseCooldowns: { feverPulse: 4, cytokineStorm: 9, adrenalineSurge: 15 },
        equippedMutagens: [{ id: 'cytotoxicSurge', level: 3 }],
        shield: 40,
        mitosisUsed: false,
        plasmidsBosses: 14,
        plasmidsMilestones: 0,
      },
    };

    const migrated = validateAndMigrateSave(v2Save);
    expect(migrated.ok).toBe(true);
    const data = migrated.data!;
    expect(data.schemaVersion).toBe(4);
    expect(data.dna).toBe(512);
    expect(data.plasmids).toBe(85);
    expect(data.mutagenPresets.map((p) => p.name)).toEqual(['Farm', 'Push', 'Boss']);
    expect(data.autonomicConfig).toEqual({
      enabled: false,
      mode: 'pinned',
      pinnedStats: [],
      strategy: 'cheapest',
      atpReserve: 0,
      buyAmount: 1,
    });

    // Codex seeded for v2 with 0 kills (no kill inflation)
    expect(data.codex.bacillus).toEqual({ discovered: true, kills: 0, firstSeenWave: 1 });
    expect(data.codex.superbug).toEqual({ discovered: true, kills: 0, firstSeenWave: 10 });

    // Active run fallbacks computed accurately from v2 fields
    expect(data.activeRun!.realDuration).toBe(420);
    expect(data.activeRun!.atpEarned).toBe(500); // 120 + 380
    expect(data.activeRun!.dnaMilestones).toBe(0);
    expect(data.activeRun!.activePerks).toEqual({});
    expect(data.activeRun!.perkOrder).toEqual([]);
    expect(data.activeRun!.pendingDrafts).toEqual([]);
    expect(data.activeRun!.responseModes).toEqual({
      feverPulse: 'auto',
      cytokineStorm: 'auto',
      adrenalineSurge: 'auto',
    });

    // Explicit v3 codex: {} must NOT re-seed even when lifetimeStats has kills
    const v3EmptyCodex = validateAndMigrateSave({
      schemaVersion: 3,
      codex: {},
      lifetimeStats: { totalKills: 999, totalBossKills: 12 },
    });
    expect(v3EmptyCodex.ok).toBe(true);
    expect(v3EmptyCodex.data!.codex).toEqual({});

    // v1/v2 with 0 kills must NOT seed codex
    const v1Fresh = validateAndMigrateSave({
      schemaVersion: 1,
      lifetimeStats: { totalKills: 0, totalBossKills: 0 },
    });
    expect(v1Fresh.ok).toBe(true);
    expect(v1Fresh.data!.codex).toEqual({});

    // localStorage + JSON export/import round-trip preserves all v3 fields
    data.settings.wakeLockEnabled = true;
    data.settings.oledDimmerEnabled = true;
    data.settings.hapticsEnabled = false;
    data.settings.autoPickPerks = true;
    data.settings.responseModes.feverPulse = 'bossSync';
    data.autonomicConfig = {
      enabled: true,
      mode: 'antibodies',
      strategy: 'cheapest',
      atpReserve: 0,
      buyAmount: 1,
      pinnedStats: ['cytotoxicity', 'secretionRate'],
    };
    data.mutagenPresets[0] = { name: 'DNA Farm', mutagens: ['cytotoxicSurge', 'cryoViscosity'] };
    data.codex.coccus = { discovered: true, kills: 42, firstSeenWave: 15 };
    data.activeRun!.activePerks = { hyperAntibodies: 2, cytokineOverload: 1 };
    data.activeRun!.perkOrder = ['hyperAntibodies', 'cytokineOverload', 'hyperAntibodies'];
    data.activeRun!.pendingDrafts = [
      { id: 1, wave: 15, choices: ['rapidSecretion', 'atpCatalyst', 'biofilmHarvest'] },
    ];
    data.activeRun!.telemetry.damageDealt.crit = 12345;
    data.activeRun!.telemetry.killsByPathogen.coccus = 19;

    expect(persistSave(data)).toBe(true);
    const reloaded = loadSave();
    expect(reloaded).toEqual(data);

    const exported = exportSaveString(data);
    window.localStorage.clear();
    const imported = importSaveString(exported);
    expect(imported.ok).toBe(true);
    expect(Number.isNaN(Date.parse(imported.data!.updatedAt))).toBe(false);
    expect({ ...imported.data!, updatedAt: data.updatedAt }).toEqual(data);
  });

  // Group 3: Per-definition research & response maxLevel caps
  it('3. caps every research and response level dynamically by its definition maxLevel', () => {
    const overCappedResearch: Record<string, number> = { fakeResearch: 5 };
    for (const id of Object.keys(RESEARCH_MAP) as ResearchId[]) {
      overCappedResearch[id] = 999;
    }

    const overCappedResponses: Record<string, number> = { fakeResponse: 5 };
    for (const id of Object.keys(RESPONSE_MAP) as ResponseId[]) {
      overCappedResponses[id] = 999;
    }

    const res = validateAndMigrateSave({
      schemaVersion: 3,
      researchLevels: overCappedResearch,
      responseLevels: overCappedResponses,
    });

    expect(res.ok).toBe(true);
    const data = res.data!;
    for (const id of Object.keys(RESEARCH_MAP) as ResearchId[]) {
      expect(data.researchLevels[id]).toBe(RESEARCH_MAP[id].maxLevel);
    }
    expect((data.researchLevels as Record<string, unknown>).fakeResearch).toBeUndefined();

    for (const id of Object.keys(RESPONSE_MAP) as ResponseId[]) {
      expect(data.responseLevels[id]).toBe(RESPONSE_MAP[id].maxLevel);
    }
    expect((data.responseLevels as Record<string, unknown>).fakeResponse).toBeUndefined();
  });

  // Group 4: Widened W25 milestones
  it('4. accepts widened Wave 25 milestones (1:25..5:25) alongside 50/100/150 and rejects invalid keys', () => {
    const res = validateAndMigrateSave({
      schemaVersion: 3,
      claimedMilestones: [
        '1:25',
        '1:25', // dup
        '2:25',
        '5:25',
        '1:50',
        '3:100',
        '4:150',
        '0:25',
        '6:25',
        '1:15',
        '1:75',
        '2:250',
        'bad',
        25,
      ],
    });
    expect(res.ok).toBe(true);
    expect(res.data!.claimedMilestones).toEqual(['1:25', '2:25', '5:25', '1:50', '3:100', '4:150']);
  });

  // Group 5: Mutagen presets sanitization
  it('5. sanitizes mutagenPresets to length 3, trims/caps names to 16 chars, and enforces ownership & slot cap', () => {
    const res = validateAndMigrateSave({
      schemaVersion: 3,
      mutagenSlotsUnlocked: 2,
      mutagenCopies: {
        cytotoxicSurge: 1,
        cryoViscosity: 2,
        lysisCascade: 1,
        cellularMitosis: 0,
      },
      mutagenPresets: [
        {
          name: '   Super Long Custom Preset Name Beyond Sixteen   ',
          mutagens: ['cytotoxicSurge', 'cytotoxicSurge', 'cellularMitosis', 'cryoViscosity', 'lysisCascade'],
        },
        {
          name: '   ', // blank -> fallback 'Push'
          mutagens: ['fakeId', 'lysisCascade'],
        },
        // 3rd slot missing -> fallback 'Boss' with []
      ],
    });

    expect(res.ok).toBe(true);
    const presets = res.data!.mutagenPresets;
    expect(presets).toHaveLength(3);
    expect(presets[0]).toEqual({
      name: 'Super Long Custo',
      mutagens: ['cytotoxicSurge', 'cryoViscosity'],
    });
    expect(presets[0].name.length).toBeLessThanOrEqual(16);
    expect(presets[1]).toEqual({
      name: 'Push',
      mutagens: ['lysisCascade'],
    });
    expect(presets[2]).toEqual({
      name: 'Boss',
      mutagens: [],
    });
  });

  // Group 6: Autonomic config sanitization
  it('6. sanitizes autonomicConfig, dedupes pinnedStats BEFORE max-3 cap, and validates mode', () => {
    const res = validateAndMigrateSave({
      schemaVersion: 3,
      autonomicConfig: {
        enabled: true,
        mode: 'membrane',
        pinnedStats: [
          'cytotoxicity',
          'cytotoxicity', // duplicate BEFORE cap must not consume slot
          'fakeStat',
          'secretionRate',
          'maxIntegrity',
          'cellularRegen', // 4th unique -> dropped
        ],
      },
    });
    expect(res.ok).toBe(true);
    expect(res.data!.autonomicConfig).toEqual({
      enabled: true,
      mode: 'membrane',
      pinnedStats: ['cytotoxicity', 'secretionRate', 'maxIntegrity'],
      strategy: 'cheapest',
      atpReserve: 0,
      buyAmount: 1,
    });

    const bad = validateAndMigrateSave({
      schemaVersion: 3,
      autonomicConfig: {
        enabled: 'yes',
        mode: 'invalidCategory',
        pinnedStats: 'not-array',
      },
    });
    expect(bad.ok).toBe(true);
    expect(bad.data!.autonomicConfig).toEqual({
      enabled: false,
      mode: 'pinned',
      pinnedStats: [],
      strategy: 'cheapest',
      atpReserve: 0,
      buyAmount: 1,
    });
  });

  // Group 7: Codex sanitization
  it('7. sanitizes codex entries, forces discovered when kills > 0, and drops invalid pathogen keys', () => {
    const res = validateAndMigrateSave({
      schemaVersion: 3,
      codex: {
        bacillus: { discovered: false, kills: 12.9, firstSeenWave: 1.7 },
        phage: { discovered: true, kills: -5, firstSeenWave: 9999999 },
        virus: { discovered: false, kills: 0, firstSeenWave: 2 },
        fakePathogen: { discovered: true, kills: 50, firstSeenWave: 1 },
        amoeba: 'corrupted',
      },
    });

    expect(res.ok).toBe(true);
    const codex = res.data!.codex;
    expect(codex.bacillus).toEqual({ discovered: true, kills: 12, firstSeenWave: 1 });
    expect(codex.phage).toEqual({ discovered: true, kills: 0, firstSeenWave: 100000 });
    expect(codex.virus).toEqual({ discovered: false, kills: 0, firstSeenWave: 2 });
    expect(codex.amoeba).toBeUndefined();
    expect((codex as Record<string, unknown>).fakePathogen).toBeUndefined();
  });

  // Group 8: New GameSettings & RunSnapshot fields (realDuration/atpEarned fallbacks, perkOrder reconciliation, pendingDrafts, non-aliased responseModes, telemetry)
  it('8. sanitizes new GameSettings & RunSnapshot fields including perkOrder reconciliation, pendingDrafts, non-aliased responseModes, and tightened asNonNegFinite', () => {
    const res = validateAndMigrateSave({
      schemaVersion: 3,
      settings: {
        wakeLockEnabled: true,
        oledDimmerEnabled: 'nope',
        hapticsEnabled: false,
        autoPickPerks: true,
        responseModes: {
          feverPulse: 'bossSync',
          cytokineStorm: 'invalidMode',
          adrenalineSurge: 'bossSync',
        },
      },
      activeRun: {
        strainId: 1,
        wave: 30,
        integrity: 50,
        duration: 180,
        realDuration: null, // tightened asNonNegFinite must NOT treat null as 0 -> falls back to duration (180)
        atp: 45,
        atpSpent: 155,
        atpEarned: '', // tightened asNonNegFinite must NOT treat '' as 0 -> falls back to 45 + 155 = 200
        dnaMilestones: 45,
        activePerks: {
          hyperAntibodies: 99, // capped to maxStacks 3
          cytokineOverload: 5, // capped to maxStacks 1
          rapidSecretion: 2,
          fakePerk: 3,
        },
        perkOrder: [
          'fakePerk',
          'biofilmHarvest', // ghost (not in activePerks)
          'rapidSecretion',
          'hyperAntibodies',
          'cytokineOverload',
          'cytokineOverload', // excess copy trimmed
          'rapidSecretion',
          'rapidSecretion', // excess copy trimmed
        ],
        pendingDrafts: [
          { id: 1, wave: 15, choices: ['atpCatalyst', 'atpCatalyst', 'fakePerk', 'genomicSiphon'] },
          { id: 1, wave: 30, choices: ['osmoticReserve'] }, // duplicate id dropped
          { id: 0, wave: 15, choices: ['osmoticReserve'] }, // invalid id <= 0 dropped
          { id: 2, wave: 0, choices: ['osmoticReserve'] }, // invalid wave <= 0 dropped
          { id: 3, wave: 30, choices: ['fakeOnly'] }, // 0 valid choices dropped
          { id: 4, wave: 30, choices: ['osmoticReserve', 'biofilmHarvest', 'glassLysosome', 'atpCatalyst'] }, // choices capped to 3
          { id: 5, wave: 45, choices: ['atpCatalyst'] },
          { id: 6, wave: 60, choices: ['atpCatalyst'] },
          { id: 7, wave: 75, choices: ['atpCatalyst'] },
          { id: 8, wave: 90, choices: ['atpCatalyst'] }, // 6th valid offer dropped (cap MAX_PENDING_DRAFTS = 5)
        ],
        // Only override cytokineStorm; feverPulse & adrenalineSurge fall back to settings.responseModes
        responseModes: {
          cytokineStorm: 'bossSync',
          feverPulse: 'bogus',
        },
        telemetry: {
          damageDealt: { antibody: 100.5, crit: -20, fakeSource: 999 },
          damageTakenByPathogen: { phage: 14.25, virus: Number.NaN, fakeBug: 99 },
          killsByPathogen: { coccus: 11.9, superbug: 2, fakeBug: 5 },
        },
      },
    });

    expect(res.ok).toBe(true);
    const data = res.data!;
    expect(data.settings.wakeLockEnabled).toBe(true);
    expect(data.settings.oledDimmerEnabled).toBe(false);
    expect(data.settings.hapticsEnabled).toBe(false);
    expect(data.settings.autoPickPerks).toBe(true);
    expect(data.settings.responseModes).toEqual({
      feverPulse: 'bossSync',
      cytokineStorm: 'auto',
      adrenalineSurge: 'bossSync',
    });

    const run = data.activeRun!;
    expect(run.realDuration).toBe(180);
    expect(run.atpEarned).toBe(200);
    expect(run.dnaMilestones).toBe(45);
    expect(run.activePerks).toEqual({
      hyperAntibodies: 3,
      cytokineOverload: 1,
      rapidSecretion: 2,
    });
    // Preserves valid order first, strips ghosts & excess, backfills remaining 2 stacks of hyperAntibodies
    expect(run.perkOrder).toEqual([
      'rapidSecretion',
      'hyperAntibodies',
      'cytokineOverload',
      'rapidSecretion',
      'hyperAntibodies',
      'hyperAntibodies',
    ]);

    expect(run.pendingDrafts).toEqual([
      { id: 1, wave: 15, choices: ['atpCatalyst', 'genomicSiphon'] },
      { id: 4, wave: 30, choices: ['osmoticReserve', 'biofilmHarvest', 'glassLysosome'] },
      { id: 5, wave: 45, choices: ['atpCatalyst'] },
      { id: 6, wave: 60, choices: ['atpCatalyst'] },
      { id: 7, wave: 75, choices: ['atpCatalyst'] },
    ]);

    // Non-aliased responseModes
    expect(run.responseModes).toEqual({
      feverPulse: 'bossSync',
      cytokineStorm: 'bossSync',
      adrenalineSurge: 'bossSync',
    });
    expect(run.responseModes).not.toBe(data.settings.responseModes);
    run.responseModes.feverPulse = 'auto';
    expect(data.settings.responseModes.feverPulse).toBe('bossSync');

    // Telemetry sanitized across all 7 sources and 8 pathogens
    expect(Object.keys(run.telemetry.damageDealt).sort()).toEqual([...DAMAGE_SOURCES].sort());
    expect(Object.keys(run.telemetry.damageTakenByPathogen).sort()).toEqual([...PATHOGEN_TYPES].sort());
    expect(Object.keys(run.telemetry.killsByPathogen).sort()).toEqual([...PATHOGEN_TYPES].sort());
    expect(run.telemetry.damageDealt.antibody).toBe(100.5);
    expect(run.telemetry.damageDealt.crit).toBe(0);
    expect(run.telemetry.damageTakenByPathogen.phage).toBe(14.25);
    expect(run.telemetry.damageTakenByPathogen.virus).toBe(0);
    expect(run.telemetry.killsByPathogen.coccus).toBe(11);
    expect(run.telemetry.killsByPathogen.superbug).toBe(2);
  });

  // Group 9: Prototype pollution & array injection immunity
  it('9. resists prototype pollution JSON payloads, prototype chain inheritance, and array injection', () => {
    const evilJson = JSON.stringify({
      schemaVersion: 3,
      dna: false,
      plasmids: [],
      genomeLevels: JSON.parse('{"__proto__":{"polluted":true},"cytotoxicity":3}'),
      unlockedTraits: ['knockback'], // array injection must be rejected
      researchLevels: ['primedCytoplasm'],
      responseLevels: ['feverPulse'],
      highestWaveByStrain: [999, 999], // array injection must NOT set strain waves
      lifetimeStats: [500, 500],
      settings: ['bad'],
      autonomicConfig: ['bad'],
      codex: JSON.parse('{"__proto__":{"polluted":true},"bacillus":{"discovered":true,"kills":1,"firstSeenWave":1}}'),
      activeRun: ['bad'],
    });

    const parsed: unknown = JSON.parse(evilJson);
    const res = validateAndMigrateSave(parsed);
    expect(res.ok).toBe(true);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();

    const data = res.data!;
    expect(data.dna).toBe(0);
    expect(data.plasmids).toBe(0);
    expect(data.genomeLevels).toEqual({ cytotoxicity: 3 });
    expect(data.unlockedTraits).toEqual({});
    expect(data.researchLevels).toEqual({});
    expect(data.responseLevels).toEqual({});
    expect(data.highestWaveByStrain).toEqual({ '1': 0, '2': 0, '3': 0, '4': 0, '5': 0 });
    expect(data.lifetimeStats.runsCompleted).toBe(0);
    expect(data.activeRun).toBeNull();
    expect(data.settings).toEqual(createDefaultSave().settings);

    // Inherited properties via Object.create must never leak into migrated save
    const protoParent = {
      dna: 999999,
      mutagenBayUnlocked: true,
      genomeLevels: { cytotoxicity: 50 },
      settings: { muted: true },
    };
    const childPayload = Object.create(protoParent) as Record<string, unknown>;
    childPayload.schemaVersion = 3;
    const inheritedRes = validateAndMigrateSave(childPayload);
    expect(inheritedRes.ok).toBe(true);
    expect(inheritedRes.data!.dna).toBe(0);
    expect(inheritedRes.data!.mutagenBayUnlocked).toBe(false);
    expect(inheritedRes.data!.genomeLevels).toEqual({});
    expect(inheritedRes.data!.settings.muted).toBe(false);
  });

  // Group 10: Sanitizer finiteness, preset trim idempotency, and IEEE-754 -0 normalization (C2-1, C2-2, C2-3)
  it('10. clamps overflowing atpEarned fallback, trims preset names idempotently, and normalizes -0 to +0 across round-trips', () => {
    // C2-1: atp + atpSpent overflow (1e308 + 1e308 = Infinity) must clamp to finite Number.MAX_VALUE and never serialize as JSON null
    const overflowRes = validateAndMigrateSave({
      schemaVersion: 3,
      activeRun: {
        strainId: 1,
        wave: 1,
        integrity: 100,
        atp: 1e308,
        atpSpent: 1e308,
      },
    });
    expect(overflowRes.ok).toBe(true);
    const overflowRun = overflowRes.data!.activeRun!;
    expect(Number.isFinite(overflowRun.atpEarned)).toBe(true);
    expect(overflowRun.atpEarned).toBe(Number.MAX_VALUE);

    const overflowExported = exportSaveString(structuredClone(overflowRes.data!));
    const overflowParsed = JSON.parse(overflowExported) as { activeRun: { atpEarned: unknown } };
    expect(overflowParsed.activeRun.atpEarned).toBe(Number.MAX_VALUE);
    const overflowReimported = importSaveString(overflowExported);
    expect(overflowReimported.ok).toBe(true);
    expect(overflowReimported.data!.activeRun!.atpEarned).toBe(Number.MAX_VALUE);

    // C2-2: Preset names with internal spaces straddling index 16 must trim trailing spaces on Pass 1 (idempotent Pass 1 === Pass 2)
    const presetPass1 = validateAndMigrateSave({
      schemaVersion: 3,
      mutagenPresets: [
        { name: 'Farm            Extra', mutagens: [] },
        { name: 'A               B', mutagens: [] },
        { name: 'Boss  Build   XY', mutagens: [] },
      ],
    });
    expect(presetPass1.ok).toBe(true);
    expect(presetPass1.data!.mutagenPresets.map((p) => p.name)).toEqual([
      'Farm',
      'A',
      'Boss  Build   XY',
    ]);
    const presetPass2 = importSaveString(exportSaveString(structuredClone(presetPass1.data!)));
    expect(presetPass2.ok).toBe(true);
    expect(presetPass2.data!.mutagenPresets).toEqual(presetPass1.data!.mutagenPresets);

    // C2-3: JSON -0 and "-0" normalize to canonical +0 so Pass 1 and export->import Pass 2 satisfy strict Object.is & toEqual equality
    const negZeroRaw = JSON.parse(
      '{"schemaVersion":3,"dna":-0,"plasmids":-0,"highestWaveByStrain":{"1":-0},"lifetimeStats":{"totalDnaEarned":"-0"},"activeRun":{"strainId":1,"wave":1,"integrity":50,"duration":-0,"realDuration":"-0","atp":-0,"atpSpent":"-0","atpEarned":-0,"dnaMilestones":-0,"telemetry":{"damageDealt":{"antibody":-0},"killsByPathogen":{"bacillus":"-0"}}}}',
    );
    const negZeroPass1 = validateAndMigrateSave(negZeroRaw);
    expect(negZeroPass1.ok).toBe(true);
    const d1 = negZeroPass1.data!;
    expect(Object.is(d1.dna, 0)).toBe(true);
    expect(Object.is(d1.plasmids, 0)).toBe(true);
    expect(Object.is(d1.highestWaveByStrain['1'], 0)).toBe(true);
    expect(Object.is(d1.lifetimeStats.totalDnaEarned, 0)).toBe(true);
    expect(Object.is(d1.activeRun!.duration, 0)).toBe(true);
    expect(Object.is(d1.activeRun!.realDuration, 0)).toBe(true);
    expect(Object.is(d1.activeRun!.atp, 0)).toBe(true);
    expect(Object.is(d1.activeRun!.atpSpent, 0)).toBe(true);
    expect(Object.is(d1.activeRun!.atpEarned, 0)).toBe(true);
    expect(Object.is(d1.activeRun!.dnaMilestones, 0)).toBe(true);
    expect(Object.is(d1.activeRun!.telemetry.damageDealt.antibody, 0)).toBe(true);
    expect(Object.is(d1.activeRun!.telemetry.killsByPathogen.bacillus, 0)).toBe(true);

    const negZeroPass2 = importSaveString(exportSaveString(structuredClone(d1)));
    expect(negZeroPass2.ok).toBe(true);
    expect({ ...negZeroPass2.data!, updatedAt: d1.updatedAt }).toEqual(d1);
  });
});
