import {
  createDefaultMutagenPresets,
  MUTAGEN_MAX_COPIES,
  MUTAGEN_MAX_SLOTS,
  MUTAGEN_PRESET_COUNT,
  MUTAGEN_PRESET_NAMES,
  sanitizePresetMutagens,
  VALID_MUTAGEN_IDS,
} from '../data/mutagens';
import {
  MAX_PENDING_DRAFTS,
  PERK_DRAFT_CHOICE_COUNT,
  PERK_MAP,
  VALID_PERK_IDS,
} from '../data/perks';
import { RESEARCH_MAP, RESPONSE_MAP } from '../data/research';
import { createEmptyTelemetrySnapshot, DAMAGE_SOURCES, PATHOGEN_TYPES } from '../data/strains';
import type {
  AutonomicConfig,
  CombatTelemetrySnapshot,
  EquippedMutagenState,
  GameSettings,
  MutagenId,
  MutagenPreset,
  PathogenCodexEntry,
  PathogenType,
  PerkDraftOffer,
  PerkId,
  ResearchId,
  ResponseId,
  ResponseTriggerMode,
  RunSnapshot,
  SaveData,
  StatId,
  TargetingPriority,
  TraitId,
} from '../data/types';
import { STAT_MAP, TRAIT_MAP } from '../data/upgrades';

export const SAVE_SCHEMA_VERSION = 3;
export const STORAGE_KEY = 'immunocore_save_v1';

const VALID_PRIORITIES: readonly TargetingPriority[] = [
  'closest',
  'highestHp',
  'fastest',
  'bossFirst',
];

const VALID_RESPONSE_MODES: readonly ResponseTriggerMode[] = ['auto', 'bossSync'];

const VALID_AUTONOMIC_MODES: readonly AutonomicConfig['mode'][] = [
  'pinned',
  'antibodies',
  'membrane',
  'metabolism',
];

const RESPONSE_IDS: readonly ResponseId[] = ['feverPulse', 'cytokineStorm', 'adrenalineSurge'];

const STAT_KEYS: ReadonlySet<string> = new Set(Object.keys(STAT_MAP));
const TRAIT_KEYS: ReadonlySet<string> = new Set(Object.keys(TRAIT_MAP));
const RESEARCH_KEYS: ReadonlySet<string> = new Set(Object.keys(RESEARCH_MAP));
const RESPONSE_KEYS: ReadonlySet<string> = new Set(Object.keys(RESPONSE_MAP));
const PERK_KEYS: readonly PerkId[] = Object.keys(PERK_MAP) as PerkId[];

const MILESTONE_KEY_RE = /^[1-5]:(25|50|100|150)$/;

function isRecord(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function ownProp(obj: Record<string, unknown>, key: string): unknown {
  return Object.prototype.hasOwnProperty.call(obj, key) ? obj[key] : undefined;
}

function createDefaultResponseModes(): Record<ResponseId, ResponseTriggerMode> {
  return {
    feverPulse: 'auto',
    cytokineStorm: 'auto',
    adrenalineSurge: 'auto',
  };
}

function createDefaultSettings(): GameSettings {
  return {
    showFloatingNumbers: true,
    reducedParticles: false,
    muted: false,
    volume: 0.5,
    targetingPriority: 'closest',
    wakeLockEnabled: false,
    oledDimmerEnabled: false,
    hapticsEnabled: true,
    autoPickPerks: false,
    responseModes: createDefaultResponseModes(),
  };
}

function createDefaultAutonomicConfig(): AutonomicConfig {
  return {
    enabled: false,
    mode: 'pinned',
    pinnedStats: [],
  };
}

export function createDefaultSave(): SaveData {
  return {
    schemaVersion: SAVE_SCHEMA_VERSION,
    updatedAt: new Date().toISOString(),
    dna: 0,
    plasmids: 0,
    mutagenBayUnlocked: false,
    mutagenSlotsUnlocked: 1,
    mutagenCopies: {},
    equippedMutagens: [],
    mutagenPresets: createDefaultMutagenPresets(),
    claimedMilestones: [],
    selectedStrain: 1,
    unlockedStrains: 1,
    highestWaveByStrain: { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0 },
    genomeLevels: {},
    unlockedTraits: {},
    researchLevels: {},
    responseLevels: {},
    autonomicConfig: createDefaultAutonomicConfig(),
    codex: {},
    settings: createDefaultSettings(),
    lifetimeStats: {
      runsCompleted: 0,
      totalKills: 0,
      totalBossKills: 0,
      totalDnaEarned: 0,
      totalPlasmidsEarned: 0,
    },
    activeRun: null,
  };
}

function asNonNegFinite(v: unknown, fallback = 0): number {
  const safeFb =
    typeof fallback === 'number' && Number.isFinite(fallback) && fallback >= 0
      ? fallback === 0
        ? 0
        : fallback
      : 0;
  if (typeof v === 'number') {
    return Number.isFinite(v) && v >= 0 ? (v === 0 ? 0 : v) : safeFb;
  }
  if (typeof v === 'string') {
    const trimmed = v.trim();
    if (trimmed.length === 0) return safeFb;
    const n = Number(trimmed);
    return Number.isFinite(n) && n >= 0 ? (n === 0 ? 0 : n) : safeFb;
  }
  return safeFb;
}

function asNonNegInt(v: unknown, fallback = 0, max = 1000000): number {
  const n = Math.floor(asNonNegFinite(v, fallback));
  const out = Math.min(max, n);
  return out === 0 ? 0 : out;
}

function sanitizeLevelMap<K extends string>(
  raw: unknown,
  allowedKeys: ReadonlySet<string>,
  maxByKey?: (k: K) => number,
): Partial<Record<K, number>> {
  const out: Partial<Record<K, number>> = {};
  if (!isRecord(raw)) return out;
  for (const k of Object.keys(raw)) {
    if (!allowedKeys.has(k)) continue;
    const cap = maxByKey ? maxByKey(k as K) : 999;
    const n = asNonNegInt(ownProp(raw, k), 0, cap);
    if (n > 0) {
      out[k as K] = n;
    }
  }
  return out;
}

function sanitizeEquippedStates(raw: unknown): EquippedMutagenState[] {
  if (!Array.isArray(raw)) return [];
  const out: EquippedMutagenState[] = [];
  for (const item of raw) {
    if (!isRecord(item)) continue;
    const rawId = ownProp(item, 'id');
    if (typeof rawId !== 'string' || !VALID_MUTAGEN_IDS.has(rawId)) continue;
    const id = rawId as MutagenId;
    if (out.some((e) => e.id === id)) continue;
    const level = Math.max(1, Math.min(5, asNonNegInt(ownProp(item, 'level'), 1, 5)));
    out.push({ id, level });
    if (out.length >= MUTAGEN_MAX_SLOTS) break;
  }
  return out;
}

function sanitizeResponseModes(
  raw: unknown,
  fallbackModes: Record<ResponseId, ResponseTriggerMode>,
): Record<ResponseId, ResponseTriggerMode> {
  const out: Record<ResponseId, ResponseTriggerMode> = {
    feverPulse: fallbackModes.feverPulse,
    cytokineStorm: fallbackModes.cytokineStorm,
    adrenalineSurge: fallbackModes.adrenalineSurge,
  };
  if (!isRecord(raw)) return out;
  for (const id of RESPONSE_IDS) {
    const val = ownProp(raw, id);
    if (typeof val === 'string' && VALID_RESPONSE_MODES.includes(val as ResponseTriggerMode)) {
      out[id] = val as ResponseTriggerMode;
    }
  }
  return out;
}

function sanitizeSettings(raw: unknown): GameSettings {
  const d = createDefaultSettings();
  if (!isRecord(raw)) return d;

  const rawPriority = ownProp(raw, 'targetingPriority');
  const priority =
    typeof rawPriority === 'string' && VALID_PRIORITIES.includes(rawPriority as TargetingPriority)
      ? (rawPriority as TargetingPriority)
      : d.targetingPriority;
  const rawVol = ownProp(raw, 'volume');
  const vol = typeof rawVol === 'number' && Number.isFinite(rawVol) ? rawVol : d.volume;

  const rawFloat = ownProp(raw, 'showFloatingNumbers');
  const rawReduced = ownProp(raw, 'reducedParticles');
  const rawMuted = ownProp(raw, 'muted');
  const rawWake = ownProp(raw, 'wakeLockEnabled');
  const rawDimmer = ownProp(raw, 'oledDimmerEnabled');
  const rawHaptics = ownProp(raw, 'hapticsEnabled');
  const rawAutoPick = ownProp(raw, 'autoPickPerks');

  return {
    showFloatingNumbers: typeof rawFloat === 'boolean' ? rawFloat : d.showFloatingNumbers,
    reducedParticles: typeof rawReduced === 'boolean' ? rawReduced : d.reducedParticles,
    muted: typeof rawMuted === 'boolean' ? rawMuted : d.muted,
    volume: Math.max(0, Math.min(1, vol)),
    targetingPriority: priority,
    wakeLockEnabled: typeof rawWake === 'boolean' ? rawWake : d.wakeLockEnabled,
    oledDimmerEnabled: typeof rawDimmer === 'boolean' ? rawDimmer : d.oledDimmerEnabled,
    hapticsEnabled: typeof rawHaptics === 'boolean' ? rawHaptics : d.hapticsEnabled,
    autoPickPerks: typeof rawAutoPick === 'boolean' ? rawAutoPick : d.autoPickPerks,
    responseModes: sanitizeResponseModes(ownProp(raw, 'responseModes'), d.responseModes),
  };
}

function sanitizeMutagenPresets(
  raw: unknown,
  mutagenCopies: Partial<Record<MutagenId, number>>,
  mutagenSlotsUnlocked: number,
): MutagenPreset[] {
  const out: MutagenPreset[] = [];
  for (let i = 0; i < MUTAGEN_PRESET_COUNT; i++) {
    const defaultName = MUTAGEN_PRESET_NAMES[i];
    const entry = Array.isArray(raw) && isRecord(raw[i]) ? raw[i] : null;
    const rawName = entry ? ownProp(entry, 'name') : undefined;
    const trimmed = typeof rawName === 'string' ? rawName.trim().slice(0, 16).trim() : '';
    const name = trimmed.length > 0 ? trimmed : defaultName;
    const mutagens = entry
      ? sanitizePresetMutagens(ownProp(entry, 'mutagens'), mutagenCopies, mutagenSlotsUnlocked)
      : [];
    out.push({ name, mutagens });
  }
  return out;
}

function sanitizeAutonomicConfig(raw: unknown): AutonomicConfig {
  const d = createDefaultAutonomicConfig();
  if (!isRecord(raw)) return d;

  const rawEnabled = ownProp(raw, 'enabled');
  const rawMode = ownProp(raw, 'mode');
  const rawPinned = ownProp(raw, 'pinnedStats');

  const mode =
    typeof rawMode === 'string' && VALID_AUTONOMIC_MODES.includes(rawMode as AutonomicConfig['mode'])
      ? (rawMode as AutonomicConfig['mode'])
      : d.mode;

  const pinnedStats: StatId[] = [];
  if (Array.isArray(rawPinned)) {
    for (const item of rawPinned) {
      if (typeof item !== 'string' || !STAT_KEYS.has(item)) continue;
      const statId = item as StatId;
      if (pinnedStats.includes(statId)) continue;
      pinnedStats.push(statId);
      if (pinnedStats.length >= 3) break;
    }
  }

  return {
    enabled: typeof rawEnabled === 'boolean' ? rawEnabled : d.enabled,
    mode,
    pinnedStats,
  };
}

function sanitizeCodex(
  rawCodex: unknown,
  hasCodexProp: boolean,
  sourceVersion: number,
  totalKills: number,
  totalBossKills: number,
): Partial<Record<PathogenType, PathogenCodexEntry>> {
  const out: Partial<Record<PathogenType, PathogenCodexEntry>> = {};

  if (hasCodexProp) {
    if (!isRecord(rawCodex)) return out;
    for (const type of PATHOGEN_TYPES) {
      const entry = ownProp(rawCodex, type);
      if (!isRecord(entry)) continue;
      const kills = asNonNegInt(ownProp(entry, 'kills'), 0, 1e12);
      const firstSeenWave = asNonNegInt(ownProp(entry, 'firstSeenWave'), 0, 100000);
      const rawDiscovered = ownProp(entry, 'discovered');
      const discovered = (typeof rawDiscovered === 'boolean' ? rawDiscovered : false) || kills > 0;
      out[type] = { discovered, kills, firstSeenWave };
    }
    return out;
  }

  if (sourceVersion < 3) {
    if (totalKills > 0) {
      out.bacillus = { discovered: true, kills: 0, firstSeenWave: 1 };
    }
    if (totalBossKills > 0) {
      out.superbug = { discovered: true, kills: 0, firstSeenWave: 10 };
    }
  }

  return out;
}

function reconcilePerkOrder(
  rawOrder: unknown,
  activePerks: Partial<Record<PerkId, number>>,
): PerkId[] {
  const remaining: Partial<Record<PerkId, number>> = {};
  for (const id of PERK_KEYS) {
    const count = activePerks[id] ?? 0;
    if (count > 0) {
      remaining[id] = count;
    }
  }

  const out: PerkId[] = [];
  if (Array.isArray(rawOrder)) {
    for (const item of rawOrder) {
      if (typeof item !== 'string' || !VALID_PERK_IDS.has(item)) continue;
      const id = item as PerkId;
      const rem = remaining[id] ?? 0;
      if (rem > 0) {
        out.push(id);
        remaining[id] = rem - 1;
      }
    }
  }

  for (const id of PERK_KEYS) {
    let rem = remaining[id] ?? 0;
    while (rem > 0) {
      out.push(id);
      rem--;
    }
  }

  return out;
}

function sanitizePendingDrafts(raw: unknown): PerkDraftOffer[] {
  if (!Array.isArray(raw)) return [];
  const out: PerkDraftOffer[] = [];
  const seenIds = new Set<number>();

  for (const item of raw) {
    if (out.length >= MAX_PENDING_DRAFTS) break;
    if (!isRecord(item)) continue;

    const rawId = ownProp(item, 'id');
    if (
      typeof rawId !== 'number' ||
      !Number.isFinite(rawId) ||
      !Number.isInteger(rawId) ||
      rawId < 1 ||
      rawId > 1e9
    ) {
      continue;
    }
    if (seenIds.has(rawId)) continue;

    const rawWave = ownProp(item, 'wave');
    if (
      typeof rawWave !== 'number' ||
      !Number.isFinite(rawWave) ||
      !Number.isInteger(rawWave) ||
      rawWave < 1 ||
      rawWave > 100000
    ) {
      continue;
    }

    const rawChoices = ownProp(item, 'choices');
    if (!Array.isArray(rawChoices)) continue;
    const choices: PerkId[] = [];
    for (const c of rawChoices) {
      if (typeof c !== 'string' || !VALID_PERK_IDS.has(c)) continue;
      const perkId = c as PerkId;
      if (choices.includes(perkId)) continue;
      choices.push(perkId);
      if (choices.length >= PERK_DRAFT_CHOICE_COUNT) break;
    }
    if (choices.length === 0) continue;

    seenIds.add(rawId);
    out.push({ id: rawId, wave: rawWave, choices });
  }

  return out;
}

function sanitizeTelemetrySnapshot(raw: unknown): CombatTelemetrySnapshot {
  const out = createEmptyTelemetrySnapshot();
  if (!isRecord(raw)) return out;

  const rawDealt = ownProp(raw, 'damageDealt');
  if (isRecord(rawDealt)) {
    for (const src of DAMAGE_SOURCES) {
      out.damageDealt[src] = asNonNegFinite(ownProp(rawDealt, src), 0);
    }
  }

  const rawTaken = ownProp(raw, 'damageTakenByPathogen');
  if (isRecord(rawTaken)) {
    for (const pt of PATHOGEN_TYPES) {
      out.damageTakenByPathogen[pt] = asNonNegFinite(ownProp(rawTaken, pt), 0);
    }
  }

  const rawKills = ownProp(raw, 'killsByPathogen');
  if (isRecord(rawKills)) {
    for (const pt of PATHOGEN_TYPES) {
      out.killsByPathogen[pt] = asNonNegInt(ownProp(rawKills, pt), 0, 1e9);
    }
  }

  return out;
}

function sanitizeSnapshot(
  raw: unknown,
  fallbackResponseModes: Record<ResponseId, ResponseTriggerMode>,
): RunSnapshot | null {
  if (!isRecord(raw)) return null;

  const strainId = Math.max(1, Math.min(5, asNonNegInt(ownProp(raw, 'strainId'), 1, 5)));
  const wave = Math.max(1, asNonNegInt(ownProp(raw, 'wave'), 1, 100000));
  const integrity = asNonNegFinite(ownProp(raw, 'integrity'), 0);
  if (integrity <= 0) return null;

  const rawCds = ownProp(raw, 'responseCooldowns');
  const cds = isRecord(rawCds) ? rawCds : null;

  const atp = asNonNegFinite(ownProp(raw, 'atp'), 0);
  const atpSpent = asNonNegFinite(ownProp(raw, 'atpSpent'), 0);
  const duration = asNonNegFinite(ownProp(raw, 'duration'), 0);
  const realDuration = asNonNegFinite(ownProp(raw, 'realDuration'), duration);
  const rawAtpSum = atp + atpSpent;
  const defaultAtpEarned = Number.isFinite(rawAtpSum) ? rawAtpSum : Number.MAX_VALUE;
  const atpEarned = asNonNegFinite(ownProp(raw, 'atpEarned'), defaultAtpEarned);
  const dnaMilestones = asNonNegFinite(ownProp(raw, 'dnaMilestones'), 0);

  const activePerks = sanitizeLevelMap<PerkId>(
    ownProp(raw, 'activePerks'),
    VALID_PERK_IDS,
    (k) => PERK_MAP[k].maxStacks,
  );
  const perkOrder = reconcilePerkOrder(ownProp(raw, 'perkOrder'), activePerks);
  const pendingDrafts = sanitizePendingDrafts(ownProp(raw, 'pendingDrafts'));
  const responseModes = sanitizeResponseModes(
    ownProp(raw, 'responseModes'),
    fallbackResponseModes,
  );
  const telemetry = sanitizeTelemetrySnapshot(ownProp(raw, 'telemetry'));

  return {
    strainId,
    wave,
    waveElapsed: Math.max(0, Math.min(23.9, asNonNegFinite(ownProp(raw, 'waveElapsed'), 0))),
    atp,
    dnaEarned: asNonNegFinite(ownProp(raw, 'dnaEarned'), 0),
    dnaKills: asNonNegFinite(ownProp(raw, 'dnaKills'), 0),
    dnaWaves: asNonNegFinite(ownProp(raw, 'dnaWaves'), 0),
    dnaBosses: asNonNegFinite(ownProp(raw, 'dnaBosses'), 0),
    runLevels: sanitizeLevelMap<StatId>(
      ownProp(raw, 'runLevels'),
      STAT_KEYS,
      (k) => STAT_MAP[k].maxLevel,
    ),
    integrity,
    duration,
    kills: asNonNegInt(ownProp(raw, 'kills'), 0, 1e9),
    bossKills: asNonNegInt(ownProp(raw, 'bossKills'), 0, 1e7),
    atpSpent,
    peakDps: asNonNegFinite(ownProp(raw, 'peakDps'), 0),
    gameSpeed: Math.max(1, Math.min(6, asNonNegInt(ownProp(raw, 'gameSpeed'), 1, 6))),
    responseCooldowns: {
      feverPulse: asNonNegFinite(cds ? ownProp(cds, 'feverPulse') : undefined, 8),
      cytokineStorm: asNonNegFinite(cds ? ownProp(cds, 'cytokineStorm') : undefined, 12),
      adrenalineSurge: asNonNegFinite(cds ? ownProp(cds, 'adrenalineSurge') : undefined, 15),
    },
    equippedMutagens: sanitizeEquippedStates(ownProp(raw, 'equippedMutagens')),
    shield: asNonNegFinite(ownProp(raw, 'shield'), 0),
    mitosisUsed: ownProp(raw, 'mitosisUsed') === true,
    plasmidsBosses: asNonNegInt(ownProp(raw, 'plasmidsBosses'), 0, 1e9),
    plasmidsMilestones: asNonNegInt(ownProp(raw, 'plasmidsMilestones'), 0, 1e9),
    realDuration,
    atpEarned,
    dnaMilestones,
    activePerks,
    perkOrder,
    pendingDrafts,
    responseModes,
    telemetry,
  };
}

export function validateAndMigrateSave(raw: unknown): {
  ok: boolean;
  data?: SaveData;
  error?: string;
} {
  if (!isRecord(raw)) {
    return { ok: false, error: 'Save payload must be a JSON object.' };
  }

  const rawVersion = ownProp(raw, 'schemaVersion');
  let sourceVersion = 1;
  if (rawVersion !== undefined) {
    if (
      typeof rawVersion !== 'number' ||
      !Number.isFinite(rawVersion) ||
      !Number.isInteger(rawVersion) ||
      rawVersion < 1
    ) {
      return { ok: false, error: 'Invalid schemaVersion field.' };
    }
    if (rawVersion > SAVE_SCHEMA_VERSION) {
      return {
        ok: false,
        error: `Save schema v${rawVersion} is newer than supported v${SAVE_SCHEMA_VERSION}.`,
      };
    }
    sourceVersion = rawVersion;
  }

  const unlockedStrains = Math.max(
    1,
    Math.min(5, asNonNegInt(ownProp(raw, 'unlockedStrains'), 1, 5)),
  );
  const selectedStrain = Math.max(
    1,
    Math.min(unlockedStrains, asNonNegInt(ownProp(raw, 'selectedStrain'), 1, 5)),
  );

  const rawHw = ownProp(raw, 'highestWaveByStrain');
  const hwRec = isRecord(rawHw) ? rawHw : null;
  const highestWaveByStrain: Record<string, number> = {};
  for (let i = 1; i <= 5; i++) {
    highestWaveByStrain[String(i)] = asNonNegInt(
      hwRec ? ownProp(hwRec, String(i)) : undefined,
      0,
      100000,
    );
  }

  const unlockedTraits: Partial<Record<TraitId, boolean>> = {};
  const rawTraits = ownProp(raw, 'unlockedTraits');
  if (isRecord(rawTraits)) {
    for (const k of Object.keys(rawTraits)) {
      if (TRAIT_KEYS.has(k) && ownProp(rawTraits, k) === true) {
        unlockedTraits[k as TraitId] = true;
      }
    }
  }

  // Mutagen Bay v2/v3 fields (migrated cleanly with defaults when upgrading from v1)
  const mutagenSlotsUnlocked = Math.max(
    1,
    Math.min(
      MUTAGEN_MAX_SLOTS,
      asNonNegInt(ownProp(raw, 'mutagenSlotsUnlocked'), 1, MUTAGEN_MAX_SLOTS),
    ),
  );
  const mutagenCopies = sanitizeLevelMap<MutagenId>(
    ownProp(raw, 'mutagenCopies'),
    VALID_MUTAGEN_IDS,
    () => MUTAGEN_MAX_COPIES,
  );
  const equippedMutagens = sanitizePresetMutagens(
    ownProp(raw, 'equippedMutagens'),
    mutagenCopies,
    mutagenSlotsUnlocked,
  );
  const mutagenPresets = sanitizeMutagenPresets(
    ownProp(raw, 'mutagenPresets'),
    mutagenCopies,
    mutagenSlotsUnlocked,
  );

  const claimedMilestones: string[] = [];
  const rawMilestones = ownProp(raw, 'claimedMilestones');
  if (Array.isArray(rawMilestones)) {
    for (const key of rawMilestones) {
      if (
        typeof key === 'string' &&
        MILESTONE_KEY_RE.test(key) &&
        !claimedMilestones.includes(key)
      ) {
        claimedMilestones.push(key);
      }
    }
  }

  const mutagenBayUnlocked =
    ownProp(raw, 'mutagenBayUnlocked') === true ||
    unlockedStrains >= 2 ||
    (highestWaveByStrain['1'] ?? 0) >= 100 ||
    (highestWaveByStrain['2'] ?? 0) >= 50;

  const rawLife = ownProp(raw, 'lifetimeStats');
  const lifeRec = isRecord(rawLife) ? rawLife : null;
  const lifetimeStats = {
    runsCompleted: asNonNegInt(lifeRec ? ownProp(lifeRec, 'runsCompleted') : undefined, 0, 1e9),
    totalKills: asNonNegInt(lifeRec ? ownProp(lifeRec, 'totalKills') : undefined, 0, 1e12),
    totalBossKills: asNonNegInt(lifeRec ? ownProp(lifeRec, 'totalBossKills') : undefined, 0, 1e9),
    totalDnaEarned: asNonNegFinite(lifeRec ? ownProp(lifeRec, 'totalDnaEarned') : undefined, 0),
    totalPlasmidsEarned: asNonNegInt(
      lifeRec ? ownProp(lifeRec, 'totalPlasmidsEarned') : undefined,
      0,
      1e9,
    ),
  };

  const settings = sanitizeSettings(ownProp(raw, 'settings'));
  const rawUpdatedAt = ownProp(raw, 'updatedAt');
  const rawCodex = ownProp(raw, 'codex');
  const hasCodexProp = rawCodex !== undefined;

  const data: SaveData = {
    schemaVersion: SAVE_SCHEMA_VERSION,
    updatedAt: typeof rawUpdatedAt === 'string' ? rawUpdatedAt : new Date().toISOString(),
    dna: asNonNegFinite(ownProp(raw, 'dna'), 0),
    plasmids: asNonNegInt(ownProp(raw, 'plasmids'), 0, 1e9),
    mutagenBayUnlocked,
    mutagenSlotsUnlocked,
    mutagenCopies,
    equippedMutagens,
    mutagenPresets,
    claimedMilestones,
    selectedStrain,
    unlockedStrains,
    highestWaveByStrain,
    genomeLevels: sanitizeLevelMap<StatId>(
      ownProp(raw, 'genomeLevels'),
      STAT_KEYS,
      (k) => STAT_MAP[k].maxLevel,
    ),
    unlockedTraits,
    researchLevels: sanitizeLevelMap<ResearchId>(
      ownProp(raw, 'researchLevels'),
      RESEARCH_KEYS,
      (k) => RESEARCH_MAP[k].maxLevel,
    ),
    responseLevels: sanitizeLevelMap<ResponseId>(
      ownProp(raw, 'responseLevels'),
      RESPONSE_KEYS,
      (k) => RESPONSE_MAP[k].maxLevel,
    ),
    autonomicConfig: sanitizeAutonomicConfig(ownProp(raw, 'autonomicConfig')),
    codex: sanitizeCodex(
      rawCodex,
      hasCodexProp,
      sourceVersion,
      lifetimeStats.totalKills,
      lifetimeStats.totalBossKills,
    ),
    settings,
    lifetimeStats,
    activeRun: sanitizeSnapshot(ownProp(raw, 'activeRun'), settings.responseModes),
  };

  return { ok: true, data };
}

export function loadSave(): SaveData {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultSave();
    const parsed: unknown = JSON.parse(raw);
    const res = validateAndMigrateSave(parsed);
    if (res.ok && res.data) {
      return res.data;
    }
  } catch {
    // Fallback cleanly if storage is corrupt or blocked
  }
  return createDefaultSave();
}

export function persistSave(save: SaveData): boolean {
  try {
    save.schemaVersion = SAVE_SCHEMA_VERSION;
    save.updatedAt = new Date().toISOString();
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
    return true;
  } catch {
    return false;
  }
}

export function resetSave(): SaveData {
  const fresh = createDefaultSave();
  persistSave(fresh);
  return fresh;
}

export function exportSaveString(save: SaveData): string {
  save.schemaVersion = SAVE_SCHEMA_VERSION;
  save.updatedAt = new Date().toISOString();
  return JSON.stringify(save, null, 2);
}

export function importSaveString(raw: string): {
  ok: boolean;
  data?: SaveData;
  message: string;
} {
  if (!raw || !raw.trim()) {
    return { ok: false, message: 'Paste a valid ImmunoCore JSON save string first.' };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, message: 'Invalid JSON syntax. Check copied text.' };
  }
  const result = validateAndMigrateSave(parsed);
  if (!result.ok || !result.data) {
    return { ok: false, message: result.error ?? 'Save failed schema validation.' };
  }
  persistSave(result.data);
  return {
    ok: true,
    data: result.data,
    message: `Save v${result.data.schemaVersion} imported (${Math.floor(result.data.dna)} DNA).`,
  };
}

export function downloadSaveFile(save: SaveData): void {
  const json = exportSaveString(save);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const stamp = new Date().toISOString().slice(0, 10);
  const link = document.createElement('a');
  link.href = url;
  link.download = `immunocore-save-${stamp}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function readSaveFile(file: File): Promise<{
  ok: boolean;
  data?: SaveData;
  message: string;
}> {
  try {
    const text = await file.text();
    return importSaveString(text);
  } catch {
    return { ok: false, message: 'Could not read selected file.' };
  }
}
