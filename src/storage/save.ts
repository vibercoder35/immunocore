import {
  createDefaultMutagenPresets,
  MUTAGEN_MAX_COPIES,
  MUTAGEN_MAX_OVERCLOCK,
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
import { VALID_PHENOTYPE_IDS } from '../data/phenotypes';
import { RESEARCH_MAP, RESPONSE_MAP } from '../data/research';
import {
  createEmptyTelemetrySnapshot,
  DAMAGE_SOURCES,
  PATHOGEN_TYPES,
  VALID_PRESSURE_IDS,
} from '../data/strains';
import type {
  AutonomicBuyAmount,
  AutonomicConfig,
  AutonomicStrategy,
  BiohazardPressureId,
  CauseOfBreach,
  CombatTelemetrySnapshot,
  CorePhenotypeId,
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
  RunHistoryEntry,
  RunSnapshot,
  SaveData,
  StatId,
  TargetingPriority,
  TargetPriorityRule,
  TraitId,
} from '../data/types';
import { STAT_MAP, TRAIT_MAP } from '../data/upgrades';

export const SAVE_SCHEMA_VERSION = 4;
export const STORAGE_KEY = 'immunocore_save_v1';
export const MAX_RUN_HISTORY = 25;

export const VALID_TARGET_RULES: readonly TargetPriorityRule[] = [
  'phage',
  'biofilm',
  'amoeba',
  'boss',
  'fastest',
  'highestHp',
  'closest',
];

const DEFAULT_TARGET_QUEUE: readonly TargetPriorityRule[] = ['phage', 'biofilm', 'closest'];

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

const VALID_AUTONOMIC_STRATEGIES: readonly AutonomicStrategy[] = [
  'cheapest',
  'roundRobin',
  'priority',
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
    autoReInoculate: false,
    gameSpeed: 1,
    targetPriorityQueue: [...DEFAULT_TARGET_QUEUE],
    showDpsRatio: true,
    colorblindMode: false,
    ambientEnabled: false,
    ambientVolume: 0.25,
    responseModes: createDefaultResponseModes(),
  };
}

function createDefaultAutonomicConfig(): AutonomicConfig {
  return {
    enabled: false,
    mode: 'pinned',
    pinnedStats: [],
    strategy: 'cheapest',
    atpReserve: 0,
    buyAmount: 1,
  };
}

export function createDefaultSave(): SaveData {
  return {
    schemaVersion: SAVE_SCHEMA_VERSION,
    updatedAt: new Date().toISOString(),
    lastActiveAt: Date.now(),
    dna: 0,
    plasmids: 0,
    mutagenBayUnlocked: false,
    mutagenSlotsUnlocked: 1,
    mutagenCopies: {},
    equippedMutagens: [],
    mutagenPresets: createDefaultMutagenPresets(),
    mutagenOverclock: {},
    claimedMilestones: [],
    selectedStrain: 1,
    unlockedStrains: 1,
    highestWaveByStrain: { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0 },
    bestDnaPerMinByStrain: {},
    runHistory: [],
    selectedPhenotype: 'macrophage',
    unlockedPhenotypes: { macrophage: true },
    pressureModifiers: [],
    onboardingStep: 0,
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
    const oc =
      level >= 5 ? asNonNegInt(ownProp(item, 'overclock'), 0, MUTAGEN_MAX_OVERCLOCK) : 0;
    out.push(oc > 0 ? { id, level, overclock: oc } : { id, level });
    if (out.length >= MUTAGEN_MAX_SLOTS) break;
  }
  return out;
}

function sanitizeTargetQueue(raw: unknown): TargetPriorityRule[] {
  if (!Array.isArray(raw)) return [...DEFAULT_TARGET_QUEUE];
  const out: TargetPriorityRule[] = [];
  for (const item of raw) {
    if (
      typeof item === 'string' &&
      VALID_TARGET_RULES.includes(item as TargetPriorityRule) &&
      !out.includes(item as TargetPriorityRule)
    ) {
      out.push(item as TargetPriorityRule);
      if (out.length >= 3) break;
    }
  }
  return out.length > 0 ? out : [...DEFAULT_TARGET_QUEUE];
}

function sanitizePressureModifiers(raw: unknown): BiohazardPressureId[] {
  if (!Array.isArray(raw)) return [];
  const out: BiohazardPressureId[] = [];
  for (const item of raw) {
    if (
      typeof item === 'string' &&
      VALID_PRESSURE_IDS.has(item) &&
      !out.includes(item as BiohazardPressureId)
    ) {
      out.push(item as BiohazardPressureId);
    }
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
  const rawAmbVol = ownProp(raw, 'ambientVolume');
  const ambVol =
    typeof rawAmbVol === 'number' && Number.isFinite(rawAmbVol) ? rawAmbVol : d.ambientVolume;

  const rawFloat = ownProp(raw, 'showFloatingNumbers');
  const rawReduced = ownProp(raw, 'reducedParticles');
  const rawMuted = ownProp(raw, 'muted');
  const rawWake = ownProp(raw, 'wakeLockEnabled');
  const rawDimmer = ownProp(raw, 'oledDimmerEnabled');
  const rawHaptics = ownProp(raw, 'hapticsEnabled');
  const rawAutoPick = ownProp(raw, 'autoPickPerks');
  const rawAutoReInoc = ownProp(raw, 'autoReInoculate');
  const rawDpsRatio = ownProp(raw, 'showDpsRatio');
  const rawColorblind = ownProp(raw, 'colorblindMode');
  const rawAmbient = ownProp(raw, 'ambientEnabled');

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
    autoReInoculate: typeof rawAutoReInoc === 'boolean' ? rawAutoReInoc : d.autoReInoculate,
    gameSpeed: Math.max(1, Math.min(6, asNonNegInt(ownProp(raw, 'gameSpeed'), 1, 6))),
    targetPriorityQueue: sanitizeTargetQueue(ownProp(raw, 'targetPriorityQueue')),
    showDpsRatio: typeof rawDpsRatio === 'boolean' ? rawDpsRatio : d.showDpsRatio,
    colorblindMode: typeof rawColorblind === 'boolean' ? rawColorblind : d.colorblindMode,
    ambientEnabled: typeof rawAmbient === 'boolean' ? rawAmbient : d.ambientEnabled,
    ambientVolume: Math.max(0, Math.min(1, ambVol)),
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
  const rawStrategy = ownProp(raw, 'strategy');
  const rawReserve = ownProp(raw, 'atpReserve');
  const rawBuyAmount = ownProp(raw, 'buyAmount');

  const mode =
    typeof rawMode === 'string' && VALID_AUTONOMIC_MODES.includes(rawMode as AutonomicConfig['mode'])
      ? (rawMode as AutonomicConfig['mode'])
      : d.mode;
  const strategy: AutonomicStrategy =
    typeof rawStrategy === 'string' &&
    VALID_AUTONOMIC_STRATEGIES.includes(rawStrategy as AutonomicStrategy)
      ? (rawStrategy as AutonomicStrategy)
      : 'cheapest';
  const buyAmount: AutonomicBuyAmount =
    rawBuyAmount === 10 ? 10 : rawBuyAmount === 'MAX' ? 'MAX' : 1;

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
    strategy,
    atpReserve: asNonNegFinite(rawReserve, 0),
    buyAmount,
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

function sanitizeCauseOfBreach(raw: unknown): CauseOfBreach | null {
  if (!isRecord(raw)) return null;
  const rawType = ownProp(raw, 'pathogenType');
  if (typeof rawType !== 'string' || !PATHOGEN_TYPES.includes(rawType as PathogenType)) {
    return null;
  }
  const wave = Math.max(1, asNonNegInt(ownProp(raw, 'wave'), 1, 100000));
  const fatalDamage = asNonNegFinite(ownProp(raw, 'fatalDamage'), 0);
  return { pathogenType: rawType as PathogenType, fatalDamage, wave };
}

function sanitizeRunHistory(raw: unknown): RunHistoryEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: RunHistoryEntry[] = [];
  for (const item of raw) {
    if (out.length >= MAX_RUN_HISTORY) break;
    if (!isRecord(item)) continue;
    const rawPheno = ownProp(item, 'phenotype');
    const phenotype: CorePhenotypeId =
      typeof rawPheno === 'string' && VALID_PHENOTYPE_IDS.has(rawPheno)
        ? (rawPheno as CorePhenotypeId)
        : 'macrophage';
    const rawTs = ownProp(item, 'timestamp');
    out.push({
      id: asNonNegInt(ownProp(item, 'id'), out.length + 1, 1e12),
      timestamp: typeof rawTs === 'string' ? rawTs : new Date(0).toISOString(),
      strainId: Math.max(1, Math.min(5, asNonNegInt(ownProp(item, 'strainId'), 1, 5))),
      phenotype,
      pressureCount: asNonNegInt(ownProp(item, 'pressureCount'), 0, 4),
      waveReached: Math.max(1, asNonNegInt(ownProp(item, 'waveReached'), 1, 100000)),
      duration: asNonNegFinite(ownProp(item, 'duration'), 0),
      realDuration: asNonNegFinite(ownProp(item, 'realDuration'), 0),
      kills: asNonNegInt(ownProp(item, 'kills'), 0, 1e9),
      bossKills: asNonNegInt(ownProp(item, 'bossKills'), 0, 1e7),
      totalDnaEarned: asNonNegFinite(ownProp(item, 'totalDnaEarned'), 0),
      totalPlasmidsEarned: asNonNegInt(ownProp(item, 'totalPlasmidsEarned'), 0, 1e9),
      dnaPerMin: asNonNegFinite(ownProp(item, 'dnaPerMin'), 0),
      atpPerMin: asNonNegFinite(ownProp(item, 'atpPerMin'), 0),
      plasmidsPerHour: asNonNegFinite(ownProp(item, 'plasmidsPerHour'), 0),
      causeOfBreach: sanitizeCauseOfBreach(ownProp(item, 'causeOfBreach')),
      equippedMutagens: sanitizeEquippedStates(ownProp(item, 'equippedMutagens')),
      activePerks: sanitizeLevelMap<PerkId>(
        ownProp(item, 'activePerks'),
        VALID_PERK_IDS,
        (k) => PERK_MAP[k].maxStacks,
      ),
    });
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
  const rawPheno = ownProp(raw, 'phenotype');
  const phenotype: CorePhenotypeId =
    typeof rawPheno === 'string' && VALID_PHENOTYPE_IDS.has(rawPheno)
      ? (rawPheno as CorePhenotypeId)
      : 'macrophage';
  const pressureModifiers =
    strainId === 5 ? sanitizePressureModifiers(ownProp(raw, 'pressureModifiers')) : [];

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
    phenotype,
    pressureModifiers,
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

  const bestDnaPerMinByStrain: Record<string, number> = {};
  const rawBestDpm = ownProp(raw, 'bestDnaPerMinByStrain');
  if (isRecord(rawBestDpm)) {
    for (let i = 1; i <= 5; i++) {
      const val = asNonNegFinite(ownProp(rawBestDpm, String(i)), 0);
      if (val > 0) bestDnaPerMinByStrain[String(i)] = val;
    }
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

  const unlockedPhenotypes: Partial<Record<CorePhenotypeId, boolean>> = { macrophage: true };
  const rawPhenos = ownProp(raw, 'unlockedPhenotypes');
  if (isRecord(rawPhenos)) {
    for (const k of Object.keys(rawPhenos)) {
      if (VALID_PHENOTYPE_IDS.has(k) && ownProp(rawPhenos, k) === true) {
        unlockedPhenotypes[k as CorePhenotypeId] = true;
      }
    }
  }
  const rawSelPheno = ownProp(raw, 'selectedPhenotype');
  const selectedPhenotype: CorePhenotypeId =
    typeof rawSelPheno === 'string' &&
    VALID_PHENOTYPE_IDS.has(rawSelPheno) &&
    unlockedPhenotypes[rawSelPheno as CorePhenotypeId]
      ? (rawSelPheno as CorePhenotypeId)
      : 'macrophage';

  // Mutagen Bay v2/v3/v4 fields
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
  const mutagenOverclock: Partial<Record<MutagenId, number>> = {};
  const rawOc = ownProp(raw, 'mutagenOverclock');
  if (isRecord(rawOc)) {
    for (const k of Object.keys(rawOc)) {
      if (!VALID_MUTAGEN_IDS.has(k)) continue;
      const id = k as MutagenId;
      // Only maxed Lv. 5 mutagens may retain Overclock tiers
      if ((mutagenCopies[id] ?? 0) < MUTAGEN_MAX_COPIES) continue;
      const oc = asNonNegInt(ownProp(rawOc, id), 0, MUTAGEN_MAX_OVERCLOCK);
      if (oc > 0) mutagenOverclock[id] = oc;
    }
  }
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
  const rawLastActive = ownProp(raw, 'lastActiveAt');
  const parsedUpdatedMs =
    typeof rawUpdatedAt === 'string' ? Date.parse(rawUpdatedAt) : Number.NaN;
  const fallbackLastActive =
    Number.isFinite(parsedUpdatedMs) && parsedUpdatedMs > 0 ? parsedUpdatedMs : 0;
  const lastActiveAt = asNonNegInt(rawLastActive, fallbackLastActive, 1e15);
  const rawCodex = ownProp(raw, 'codex');
  const hasCodexProp = rawCodex !== undefined;
  const defaultOnboarding = lifetimeStats.runsCompleted >= 1 ? 3 : 0;
  const onboardingStep = asNonNegInt(ownProp(raw, 'onboardingStep'), defaultOnboarding, 3);

  const data: SaveData = {
    schemaVersion: SAVE_SCHEMA_VERSION,
    updatedAt: typeof rawUpdatedAt === 'string' ? rawUpdatedAt : new Date().toISOString(),
    lastActiveAt,
    dna: asNonNegFinite(ownProp(raw, 'dna'), 0),
    plasmids: asNonNegInt(ownProp(raw, 'plasmids'), 0, 1e9),
    mutagenBayUnlocked,
    mutagenSlotsUnlocked,
    mutagenCopies,
    equippedMutagens,
    mutagenPresets,
    mutagenOverclock,
    claimedMilestones,
    selectedStrain,
    unlockedStrains,
    highestWaveByStrain,
    bestDnaPerMinByStrain,
    runHistory: sanitizeRunHistory(ownProp(raw, 'runHistory')),
    selectedPhenotype,
    unlockedPhenotypes,
    pressureModifiers: sanitizePressureModifiers(ownProp(raw, 'pressureModifiers')),
    onboardingStep,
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
