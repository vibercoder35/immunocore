import {
  DNA_MILESTONE_WAVE,
  getBossPlasmidReward,
  getMilestoneDnaReward,
  getMilestonePlasmidReward,
  LYSIS_CASCADE_RADIUS,
  MITOSIS_INVULN_DURATION,
  WAVE_MILESTONES,
} from '../data/mutagens';
import {
  chooseSmartAutoPickPerk,
  MAX_PENDING_DRAFTS,
  PERK_DRAFT_CHOICE_COUNT,
  PERK_MAP,
  PERK_WAVE_INTERVAL,
  rollPerkDraftChoices,
  VALID_PERK_IDS,
} from '../data/perks';
import { CORE_PHENOTYPE_MAP, VALID_PHENOTYPE_IDS } from '../data/phenotypes';
import { getResponseCooldown, RESPONSE_MAP } from '../data/research';
import {
  BIOFILM_AURA_DR,
  BIOFILM_AURA_RADIUS,
  createEmptyTelemetrySnapshot,
  DAMAGE_SOURCES,
  getStrain,
  getWaveBaseAtpPerKill,
  getWaveBaseAtpReward,
  getWaveBaseDmg,
  getWaveBaseDnaPerKill,
  getWaveBaseDnaReward,
  getWaveBaseHp,
  getWaveSpawnCount,
  PATHOGEN_CONFIGS,
  PATHOGEN_TYPES,
  STRAIN_UNLOCK_WAVE,
  VALID_PRESSURE_IDS,
  WAVE_SPAWN_DURATION,
  WAVE_TOTAL_DURATION,
} from '../data/strains';
import type {
  AutonomicBuyAmount,
  AutonomicConfig,
  AutonomicStrategy,
  BiohazardPressureId,
  BossPhaseKind,
  BreachCorridorState,
  BuyMultiplier,
  CauseOfBreach,
  CombatTelemetry,
  CombatTelemetrySnapshot,
  ComputedStats,
  CorePhenotypeId,
  DamageSource,
  EquippedMutagenState,
  HijackedDroneEntity,
  NetZoneEntity,
  NutrientBloomEntity,
  PathogenCodexEntry,
  PathogenEntity,
  PathogenType,
  PerkDraftOffer,
  PerkId,
  ProjectileEntity,
  ResearchId,
  ResponseId,
  ResponseTriggerMode,
  RunSnapshot,
  RunSummary,
  SimEventCallbacks,
  StatCategory,
  StatId,
  StrainConfig,
  TargetingPriority,
  TargetPriorityRule,
  TraitId,
} from '../data/types';
import {
  computeBulkPurchase,
  getSingleCost,
  isStatUnlocked,
  STAT_MAP,
  STATS_BY_CATEGORY,
} from '../data/upgrades';
import { ObjectPool } from './pool';
import { computeEffectiveStats, getPhageSecretionMult, getTotalLevel } from './stats';

export type { PathogenEntity, ProjectileEntity } from '../data/types';

export const CORE_RADIUS = 22;
export const WORLD_RADIUS = 240;
export const FIXED_DT = 1 / 60;
export const BOSS_PHASE_HP_RATIO = 0.5;
export const BOSS_TELEGRAPH_DURATION = 1.2;
export const BOSS_ARMOR_DURATION = 4.0;
export const BOSS_ARMOR_DR = 0.5;

const MAX_SUBSTEPS = 16;
const BOLT_SPEED = 320;
const ACID_SPEED = 95;
const AMOEBA_HALT_DIST = 106;
const PERK_AUTOPICK_DELAY = 3.0;
const CRYO_SHATTER_RADIUS = 48;
const SPIKE_FEEDBACK_RANGE = 96;
const TCELL_FRENZY_DURATION = 3.5;
const TCELL_FRENZY_SPEED_MULT = 1.65;
const AUTONOMIC_INTERVAL = 0.25;
const MAX_AUTOBUYS_PER_TICK = 4;
const VIRAL_BURST_ELAPSED = 6.5;
const PHAGE_UNLATCH_KNOCK_SPEED_SQ = 25 * 25;
const CODEX_MAX_KILLS = 1e12;
const BLOOM_OVERCHARGE_DURATION = 6.0;
const BLOOM_OVERCHARGE_DMG_MULT = 1.3;
const BLOOM_RADIUS = 13;
const BLOOM_MAX_LIFE = 18;
const BLOOM_MAX_ACTIVE = 2;
const BREACH_TELEGRAPH_DURATION = 2.5;
const BREACH_ACTIVE_DURATION = 9.0;
const BREACH_ARC_WIDTH = Math.PI / 3;
const NET_ZONE_RADIUS = 46;
const NET_ZONE_DURATION = 3.5;
const NET_ZONE_SLOW = 0.45;
const HIJACKED_DRONE_MAX = 4;
const HIJACKED_DRONE_LIFE = 6.5;
const HIJACKED_DRONE_SPEED = 148;
const CATALYTIC_SHAVE_CAP_PER_SEC = 2.5;
const VALID_TARGET_RULES: ReadonlySet<string> = new Set<TargetPriorityRule>([
  'boss',
  'phage',
  'amoeba',
  'biofilm',
  'highestHp',
  'fastest',
  'closest',
]);
const VALID_CATEGORIES: ReadonlySet<string> = new Set<StatCategory>([
  'antibodies',
  'membrane',
  'metabolism',
]);
const SPAWNABLE_PATHOGENS: readonly PathogenType[] = [
  'bacillus',
  'virus',
  'spore',
  'amoeba',
  'coccus',
  'biofilm',
  'phage',
] as const;

export interface ParticleEntity {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  life: number;
  maxLife: number;
  color: string;
  alpha: number;
  kind: 'lysis' | 'heal' | 'spark' | 'ember' | 'ring';
}

export interface FloatingTextEntity {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  isCrit: boolean;
  scale: number;
}

export interface BeamEffect {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  life: number;
  maxLife: number;
  color: string;
  width: number;
}

export interface PulseRingEffect {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: string;
  lineWidth: number;
}

interface PendingCoccusSplit {
  x: number;
  y: number;
  parentRadius: number;
  parentMaxHp: number;
  parentDamage: number;
  parentSpeed: number;
  parentAtpReward: number;
  parentDnaReward: number;
}

interface PendingBossShed {
  x: number;
  y: number;
  bossRadius: number;
  count: number;
}

interface PendingCascade {
  x: number;
  y: number;
  damage: number;
  ringColor: string;
  sparkColor: string;
}

interface PendingSpikeArc {
  x: number;
  y: number;
  excludeId: number;
  damage: number;
}

export interface SimStartOptions {
  strainId: number;
  genomeLevels: Partial<Record<StatId, number>>;
  unlockedTraits: Partial<Record<TraitId, boolean>>;
  researchLevels?: Partial<Record<ResearchId, number>>;
  responseLevels?: Partial<Record<ResponseId, number>>;
  equippedMutagens?: EquippedMutagenState[];
  claimedMilestones?: string[];
  mutagenBayAlreadyUnlocked?: boolean;
  targetingPriority?: TargetingPriority;
  targetPriorityQueue?: TargetPriorityRule[];
  codex?: Partial<Record<PathogenType, PathogenCodexEntry>>;
  phenotype?: CorePhenotypeId;
  pressureModifiers?: BiohazardPressureId[];
  previousHighestWave?: number;
  unlockedStrainsCount?: number;
  autoPickPerks?: boolean;
  /** Initial game speed for a fresh run (resumed runs keep the snapshot speed). */
  gameSpeed?: number;
  autonomicConfig?: AutonomicConfig;
  responseModes?: Partial<Record<ResponseId, ResponseTriggerMode>>;
  rng?: () => number;
  snapshot?: RunSnapshot | null;
}

function toNonNegFinite(v: number): number {
  if (typeof v !== 'number' || Number.isNaN(v) || v <= 0) return 0;
  return Number.isFinite(v) ? v : Number.MAX_VALUE;
}

function addFiniteClamped(current: number, delta: number): number {
  const a = toNonNegFinite(current);
  const b = toNonNegFinite(delta);
  const sum = a + b;
  return Number.isFinite(sum) ? (sum === 0 ? 0 : sum) : Number.MAX_VALUE;
}

function safeRatePerInterval(amount: number, seconds: number, intervalSec: number): number {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds <= 0) return 0;
  const safeAmt = toNonNegFinite(amount);
  if (safeAmt <= 0) return 0;
  const raw = (safeAmt / seconds) * intervalSec;
  if (Number.isNaN(raw) || raw <= 0) return 0;
  return Number.isFinite(raw) ? raw : Number.MAX_VALUE;
}

function sanitizeTargetQueue(raw?: TargetPriorityRule[] | null): TargetPriorityRule[] {
  const out: TargetPriorityRule[] = [];
  if (Array.isArray(raw)) {
    for (const r of raw) {
      if (typeof r === 'string' && VALID_TARGET_RULES.has(r) && !out.includes(r as TargetPriorityRule)) {
        out.push(r as TargetPriorityRule);
        if (out.length >= 3) break;
      }
    }
  }
  return out.length > 0 ? out : ['phage', 'biofilm', 'closest'];
}

function sanitizeAutonomicConfig(raw?: AutonomicConfig | null): AutonomicConfig {
  if (!raw || typeof raw !== 'object') {
    return {
      enabled: false,
      mode: 'pinned',
      pinnedStats: [],
      strategy: 'cheapest',
      atpReserve: 0,
      buyAmount: 1,
    };
  }
  const mode: AutonomicConfig['mode'] =
    raw.mode === 'pinned' || VALID_CATEGORIES.has(raw.mode) ? raw.mode : 'pinned';
  const pinnedStats: StatId[] = [];
  if (Array.isArray(raw.pinnedStats)) {
    for (const id of raw.pinnedStats) {
      if (
        typeof id === 'string' &&
        Object.prototype.hasOwnProperty.call(STAT_MAP, id) &&
        !pinnedStats.includes(id as StatId)
      ) {
        pinnedStats.push(id as StatId);
        if (pinnedStats.length >= 3) break;
      }
    }
  }
  const strategy: AutonomicStrategy =
    raw.strategy === 'roundRobin'
      ? 'roundRobin'
      : raw.strategy === 'priority'
        ? 'priority'
        : 'cheapest';
  const rawReserve = Number(raw.atpReserve ?? 0);
  const atpReserve = Number.isFinite(rawReserve)
    ? Math.max(0, Math.min(1e9, Math.floor(rawReserve)))
    : 0;
  const buyAmount: AutonomicBuyAmount =
    raw.buyAmount === 10 ? 10 : raw.buyAmount === 'MAX' ? 'MAX' : 1;
  return {
    enabled: Boolean(raw.enabled),
    mode,
    pinnedStats,
    strategy,
    atpReserve,
    buyAmount,
  };
}

function createZeroPathogenRecord(): Record<PathogenType, number> {
  return {
    bacillus: 0,
    virus: 0,
    spore: 0,
    amoeba: 0,
    coccus: 0,
    biofilm: 0,
    phage: 0,
    superbug: 0,
  };
}

export class Simulation {
  public readonly pathogens = new ObjectPool<PathogenEntity>(
    () => ({
      id: 0,
      type: 'bacillus',
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      knockVx: 0,
      knockVy: 0,
      radius: 10,
      hp: 1,
      maxHp: 1,
      damage: 1,
      speed: 30,
      atpReward: 1,
      dnaReward: 0,
      angle: 0,
      phase: 0,
      attackTimer: 0,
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
    }),
    (p) => {
      p.vx = 0;
      p.vy = 0;
      p.hitFlash = 0;
      p.burnTimer = 0;
      p.burnDps = 0;
      p.slowTimer = 0;
      p.knockVx = 0;
      p.knockVy = 0;
      p.tCellCooldown = 0;
      p.isDaughter = false;
      p.auraDr = 0;
      p.latched = false;
      p.bossPhaseTriggered = false;
      p.bossTelegraphTimer = 0;
      p.bossArmorTimer = 0;
      p.bossPhaseKind = 'none';
    },
    32,
    400,
  );

  public readonly projectiles = new ObjectPool<ProjectileEntity>(
    () => ({
      fromEnemy: false,
      x: 0,
      y: 0,
      prevX: 0,
      prevY: 0,
      vx: 0,
      vy: 0,
      radius: 4,
      damage: 1,
      isCrit: false,
      life: 0,
      bouncesLeft: 0,
      hitIds: [],
      bounceDepth: 0,
      sourceType: undefined,
      pierceLeft: 0,
    }),
    (pr) => {
      pr.hitIds.length = 0;
      pr.bounceDepth = 0;
      pr.sourceType = undefined;
      pr.pierceLeft = 0;
    },
    48,
    450,
  );

  public readonly particles = new ObjectPool<ParticleEntity>(
    () => ({
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      radius: 2,
      life: 0,
      maxLife: 1,
      color: '#38e8d6',
      alpha: 1,
      kind: 'lysis',
    }),
    () => {},
    96,
    600,
  );

  public readonly floatingTexts = new ObjectPool<FloatingTextEntity>(
    () => ({
      x: 0,
      y: 0,
      vy: 0,
      text: '',
      color: '#e6f4f7',
      life: 0,
      maxLife: 1,
      isCrit: false,
      scale: 1,
    }),
    () => {},
    40,
    180,
  );

  public readonly beams: BeamEffect[] = [];
  public readonly pulseRings: PulseRingEffect[] = [];
  public readonly blooms: NutrientBloomEntity[] = [];
  public readonly hijackedDrones: HijackedDroneEntity[] = [];
  public readonly netZones: NetZoneEntity[] = [];
  public breachCorridor: BreachCorridorState = {
    active: false,
    angle: 0,
    arcWidth: BREACH_ARC_WIDTH,
    telegraphTimer: 0,
    activeTimer: 0,
    wave: 0,
  };

  // Configuration / meta inputs
  public strain: StrainConfig = getStrain(1);
  public genomeLevels: Partial<Record<StatId, number>> = {};
  public runLevels: Partial<Record<StatId, number>> = {};
  public unlockedTraits: Partial<Record<TraitId, boolean>> = {};
  public researchLevels: Partial<Record<ResearchId, number>> = {};
  public responseLevels: Partial<Record<ResponseId, number>> = {};
  public equippedMutagens: EquippedMutagenState[] = [];
  public codexSnapshot: Partial<Record<PathogenType, PathogenCodexEntry>> = {};
  public phenotype: CorePhenotypeId = 'macrophage';
  public pressureIds: BiohazardPressureId[] = [];
  public activePerks: Partial<Record<PerkId, number>> = {};
  public perkOrder: PerkId[] = [];
  public pendingDrafts: PerkDraftOffer[] = [];
  public autoPickPerks = false;
  public autonomicConfig: AutonomicConfig = {
    enabled: false,
    mode: 'pinned',
    pinnedStats: [],
    strategy: 'cheapest',
    atpReserve: 0,
  };
  public targetingPriority: TargetingPriority = 'closest';
  public targetPriorityQueue: TargetPriorityRule[] = ['phage', 'biofilm', 'closest'];
  public stats: ComputedStats;
  public previousHighestWave = 0;
  public unlockedStrainsCount = 1;
  public mutagenBayAlreadyUnlocked = false;
  private claimedMilestones = new Set<string>();

  // Dynamic simulation state
  public running = false;
  public paused = false;
  public ended = false;
  public simTime = 0;
  public runDuration = 0;
  public realDuration = 0;
  public gameSpeed = 1;
  public spawnRadius = 270;

  public wave = 1;
  public waveElapsed = 0;
  private spawnAccumulator = 0;
  private waveSpawnedCount = 0;
  private waveTargetCount = 15;
  private bossSpawnedForWave = 0;
  private viralBurstTriggeredForWave = 0;
  private bloomSpawnedForWave = 0;
  private breachTriggeredForWave = 0;

  public atp = 0;
  public atpSpent = 0;
  public atpEarned = 0;
  public dnaEarned = 0;
  public dnaFromKills = 0;
  public dnaFromWaves = 0;
  public dnaFromBosses = 0;
  public dnaFromMilestones = 0;
  public plasmidsFromBosses = 0;
  public plasmidsFromMilestones = 0;
  public kills = 0;
  public bossKills = 0;

  public integrity = 90;
  public shield = 0;
  public maxShield = 0;
  private symbioticShieldMax = 0;
  private overfillShieldMax = 0;
  public shieldHitFlash = 0;
  public bloomOverchargeTimer = 0;
  public mitosisUsed = false;
  public mitosisInvulnTimer = 0;
  public mitosisFlash = 0;
  public coreAngle = -Math.PI / 2;
  public coreRecoil = 0;
  public coreHitFlash = 0;
  public tCellAngle = 0;
  public tCellFrenzyTimer = 0;
  public screenShake = 0;
  public reducedParticles = false;
  public showFloatingNumbers = true;

  public responseCooldowns: Record<ResponseId, number> = {
    feverPulse: 0,
    cytokineStorm: 0,
    adrenalineSurge: 0,
  };
  public responseModes: Record<ResponseId, ResponseTriggerMode> = {
    feverPulse: 'auto',
    cytokineStorm: 'auto',
    adrenalineSurge: 'auto',
  };
  public adrenalineTimer = 0;

  // Zero-GC telemetry, codex tracking, and deferred queues
  private telemetry: CombatTelemetrySnapshot = createEmptyTelemetrySnapshot();
  private causeOfBreach: CauseOfBreach | null = null;
  private firstSeenWaveThisRun: Partial<Record<PathogenType, number>> = {};
  private codexSyncedKills: Record<PathogenType, number> = createZeroPathogenRecord();
  private readonly spawnWeights = new Float64Array(SPAWNABLE_PATHOGENS.length);
  private readonly pendingSplits: PendingCoccusSplit[] = Array.from({ length: 64 }, () => ({
    x: 0,
    y: 0,
    parentRadius: 11.5,
    parentMaxHp: 1,
    parentDamage: 1,
    parentSpeed: 44,
    parentAtpReward: 1,
    parentDnaReward: 0,
  }));
  private pendingSplitCount = 0;
  private readonly pendingBossSheds: PendingBossShed[] = Array.from({ length: 8 }, () => ({
    x: 0,
    y: 0,
    bossRadius: 26,
    count: 4,
  }));
  private pendingBossShedCount = 0;
  private readonly pendingCascades: PendingCascade[] = Array.from({ length: 64 }, () => ({
    x: 0,
    y: 0,
    damage: 0,
    ringColor: '#5cb8ff',
    sparkColor: '#7bd0ff',
  }));
  private pendingCascadeCount = 0;
  private readonly pendingSpikeArcs: PendingSpikeArc[] = Array.from({ length: 32 }, () => ({
    x: 0,
    y: 0,
    excludeId: 0,
    damage: 0,
  }));
  private pendingSpikeArcCount = 0;

  private fireCooldown = 0;
  private accumulator = 0;
  private nextEntityId = 1;
  private nextBloomId = 1;
  private nextDroneId = 1;
  private nextDraftId = 1;
  private autoPickTimer = 0;
  private autonomicTimer = 0;
  private roundRobinIndex = 0;
  private netCooldownTimer = 0;
  private catalyticShaveUsedThisSec = 0;
  private catalyticShaveResetTimer = 0;
  private dmgWindowAccum = 0;
  private dmgWindowTimer = 0;
  private inStep = false;
  private inAdvanceFrame = false;
  private damageDepth = 0;
  private customRng: (() => number) | null = null;
  public currentDps = 0;
  public peakDps = 0;
  private callbacks: SimEventCallbacks;

  constructor(callbacks: SimEventCallbacks = {}) {
    this.callbacks = callbacks;
    this.stats = computeEffectiveStats({
      genomeLevels: this.genomeLevels,
      runLevels: this.runLevels,
      unlockedTraits: this.unlockedTraits,
      equippedMutagens: this.equippedMutagens,
      activePerks: this.activePerks,
    });
  }

  private nextRandom(): number {
    const raw = this.customRng ? this.customRng() : Math.random();
    if (typeof raw !== 'number' || !Number.isFinite(raw) || raw <= 0) return 0;
    if (raw >= 1) return 0.9999999;
    return raw;
  }

  private clearDeferredQueues(): void {
    this.pendingSplitCount = 0;
    this.pendingBossShedCount = 0;
    this.pendingCascadeCount = 0;
    this.pendingSpikeArcCount = 0;
  }

  private resetTelemetryInPlace(): void {
    for (const src of DAMAGE_SOURCES) {
      this.telemetry.damageDealt[src] = 0;
    }
    for (const type of PATHOGEN_TYPES) {
      this.telemetry.damageTakenByPathogen[type] = 0;
      this.telemetry.killsByPathogen[type] = 0;
      this.codexSyncedKills[type] = 0;
    }
    this.causeOfBreach = null;
    this.firstSeenWaveThisRun = {};
  }

  public startRun(opts: SimStartOptions): void {
    this.pathogens.clear();
    this.projectiles.clear();
    this.particles.clear();
    this.floatingTexts.clear();
    this.beams.length = 0;
    this.pulseRings.length = 0;
    this.blooms.length = 0;
    this.hijackedDrones.length = 0;
    this.netZones.length = 0;
    this.breachCorridor = {
      active: false,
      angle: 0,
      arcWidth: BREACH_ARC_WIDTH,
      telegraphTimer: 0,
      activeTimer: 0,
      wave: 0,
    };
    this.clearDeferredQueues();
    this.resetTelemetryInPlace();

    this.customRng = typeof opts.rng === 'function' ? opts.rng : null;
    this.strain = getStrain(opts.strainId);
    this.genomeLevels = { ...opts.genomeLevels };
    this.unlockedTraits = { ...opts.unlockedTraits };
    this.researchLevels = { ...(opts.researchLevels ?? {}) };
    this.responseLevels = { ...(opts.responseLevels ?? {}) };
    this.codexSnapshot = opts.codex ? { ...opts.codex } : {};
    this.targetingPriority = opts.targetingPriority ?? 'closest';
    this.targetPriorityQueue = sanitizeTargetQueue(opts.targetPriorityQueue);
    const snap = opts.snapshot;
    const rawPheno = snap && snap.strainId === opts.strainId ? (snap.phenotype ?? opts.phenotype) : opts.phenotype;
    this.phenotype =
      typeof rawPheno === 'string' && VALID_PHENOTYPE_IDS.has(rawPheno)
        ? (rawPheno as CorePhenotypeId)
        : 'macrophage';
    const rawPressures =
      snap && snap.strainId === opts.strainId && Array.isArray(snap.pressureModifiers)
        ? snap.pressureModifiers
        : (opts.pressureModifiers ?? []);
    this.pressureIds =
      this.strain.id === 5
        ? rawPressures.filter(
            (id, idx, arr): id is BiohazardPressureId =>
              typeof id === 'string' && VALID_PRESSURE_IDS.has(id) && arr.indexOf(id) === idx,
          )
        : [];
    this.previousHighestWave = opts.previousHighestWave ?? 0;
    this.unlockedStrainsCount = opts.unlockedStrainsCount ?? 1;
    this.mutagenBayAlreadyUnlocked = Boolean(opts.mutagenBayAlreadyUnlocked);
    this.claimedMilestones = new Set(opts.claimedMilestones ?? []);
    if (opts.autoPickPerks !== undefined) {
      this.autoPickPerks = Boolean(opts.autoPickPerks);
    }
    if (opts.autonomicConfig !== undefined) {
      this.autonomicConfig = sanitizeAutonomicConfig(opts.autonomicConfig);
    }

    this.running = true;
    this.paused = false;
    this.ended = false;
    this.accumulator = 0;
    this.fireCooldown = 0.25;
    this.spawnAccumulator = 0;
    this.autoPickTimer = 0;
    this.autonomicTimer = 0;
    this.roundRobinIndex = 0;
    this.netCooldownTimer = 2.0;
    this.catalyticShaveUsedThisSec = 0;
    this.catalyticShaveResetTimer = 0;
    this.bloomOverchargeTimer = 0;
    this.tCellFrenzyTimer = 0;
    this.dmgWindowAccum = 0;
    this.dmgWindowTimer = 0;
    this.currentDps = 0;
    this.coreRecoil = 0;
    this.coreHitFlash = 0;
    this.shieldHitFlash = 0;
    this.mitosisInvulnTimer = 0;
    this.mitosisFlash = 0;
    this.screenShake = 0;
    this.adrenalineTimer = 0;
    this.viralBurstTriggeredForWave = 0;
    this.bloomSpawnedForWave = 0;
    this.breachTriggeredForWave = 0;

    if (snap && snap.strainId === opts.strainId) {
      this.equippedMutagens = (snap.equippedMutagens ?? opts.equippedMutagens ?? []).map((m) => ({
        ...m,
      }));
      this.runLevels = { ...snap.runLevels };

      // Sanitize & restore activePerks + perkOrder BEFORE recomputeStats()
      this.activePerks = {};
      if (snap.activePerks && typeof snap.activePerks === 'object') {
        for (const key of Object.keys(snap.activePerks)) {
          if (!VALID_PERK_IDS.has(key)) continue;
          const id = key as PerkId;
          const raw = snap.activePerks[id];
          if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < 1) continue;
          const capped = Math.min(PERK_MAP[id].maxStacks, Math.floor(raw));
          if (capped >= 1) this.activePerks[id] = capped;
        }
      }
      this.perkOrder = [];
      const orderCounts: Partial<Record<PerkId, number>> = {};
      if (Array.isArray(snap.perkOrder)) {
        for (const id of snap.perkOrder) {
          if (typeof id !== 'string' || !VALID_PERK_IDS.has(id)) continue;
          const pid = id as PerkId;
          const maxNeeded = this.activePerks[pid] ?? 0;
          const used = orderCounts[pid] ?? 0;
          if (used < maxNeeded) {
            this.perkOrder.push(pid);
            orderCounts[pid] = used + 1;
          }
        }
      }
      for (const key of Object.keys(this.activePerks) as PerkId[]) {
        const needed = this.activePerks[key] ?? 0;
        let used = orderCounts[key] ?? 0;
        while (used < needed) {
          this.perkOrder.push(key);
          used++;
        }
      }

      this.recomputeStats();
      this.wave = Math.max(1, Math.floor(toNonNegFinite(snap.wave)));
      this.waveElapsed = Math.max(
        0,
        Math.min(WAVE_TOTAL_DURATION - 0.1, toNonNegFinite(snap.waveElapsed)),
      );
      this.waveTargetCount = this.getScaledWaveSpawnCount(this.wave);
      this.waveSpawnedCount = Math.floor(
        (Math.min(this.waveElapsed, WAVE_SPAWN_DURATION) / WAVE_SPAWN_DURATION) *
          this.waveTargetCount,
      );
      this.bossSpawnedForWave = 0;
      this.atp = toNonNegFinite(snap.atp);
      this.atpSpent = toNonNegFinite(snap.atpSpent);
      this.atpEarned =
        snap.atpEarned !== undefined
          ? toNonNegFinite(snap.atpEarned)
          : addFiniteClamped(this.atp, this.atpSpent);
      this.dnaEarned = toNonNegFinite(snap.dnaEarned);
      this.dnaFromKills = toNonNegFinite(snap.dnaKills);
      this.dnaFromWaves = toNonNegFinite(snap.dnaWaves);
      this.dnaFromBosses = toNonNegFinite(snap.dnaBosses);
      this.dnaFromMilestones = toNonNegFinite(snap.dnaMilestones ?? 0);
      this.plasmidsFromBosses = toNonNegFinite(snap.plasmidsBosses ?? 0);
      this.plasmidsFromMilestones = toNonNegFinite(snap.plasmidsMilestones ?? 0);
      this.integrity = Math.max(
        1,
        Math.min(this.stats.maxIntegrity, toNonNegFinite(snap.integrity)),
      );
      this.shield = Math.max(0, Math.min(this.maxShield, toNonNegFinite(snap.shield ?? this.maxShield)));
      this.mitosisUsed = Boolean(snap.mitosisUsed);
      this.runDuration = toNonNegFinite(snap.duration);
      this.realDuration =
        snap.realDuration !== undefined ? toNonNegFinite(snap.realDuration) : this.runDuration;
      this.kills = Math.floor(toNonNegFinite(snap.kills));
      this.bossKills = Math.floor(toNonNegFinite(snap.bossKills));
      this.peakDps = toNonNegFinite(snap.peakDps);
      this.gameSpeed = Math.max(1, Math.min(this.stats.maxGameSpeed, snap.gameSpeed || 1));
      this.responseCooldowns = {
        feverPulse: toNonNegFinite(snap.responseCooldowns?.feverPulse ?? 0),
        cytokineStorm: toNonNegFinite(snap.responseCooldowns?.cytokineStorm ?? 0),
        adrenalineSurge: toNonNegFinite(snap.responseCooldowns?.adrenalineSurge ?? 0),
      };
      this.responseModes = {
        feverPulse:
          (snap.responseModes?.feverPulse ?? opts.responseModes?.feverPulse) === 'bossSync'
            ? 'bossSync'
            : 'auto',
        cytokineStorm:
          (snap.responseModes?.cytokineStorm ?? opts.responseModes?.cytokineStorm) === 'bossSync'
            ? 'bossSync'
            : 'auto',
        adrenalineSurge:
          (snap.responseModes?.adrenalineSurge ?? opts.responseModes?.adrenalineSurge) === 'bossSync'
            ? 'bossSync'
            : 'auto',
      };

      // Restore pending drafts with monotonic nextDraftId
      this.pendingDrafts = [];
      const seenOfferIds = new Set<number>();
      let maxOfferId = 0;
      if (Array.isArray(snap.pendingDrafts)) {
        for (const offer of snap.pendingDrafts) {
          if (this.pendingDrafts.length >= MAX_PENDING_DRAFTS) break;
          if (!offer || typeof offer !== 'object') continue;
          const oid = Math.floor(offer.id);
          if (!Number.isFinite(oid) || oid < 1 || oid > 1e9 || seenOfferIds.has(oid)) continue;
          const choices: PerkId[] = [];
          if (Array.isArray(offer.choices)) {
            for (const c of offer.choices) {
              if (typeof c !== 'string' || !VALID_PERK_IDS.has(c)) continue;
              const pid = c as PerkId;
              if (!choices.includes(pid) && (this.activePerks[pid] ?? 0) < PERK_MAP[pid].maxStacks) {
                choices.push(pid);
              }
            }
          }
          if (choices.length === 0) continue;
          seenOfferIds.add(oid);
          maxOfferId = Math.max(maxOfferId, oid);
          this.pendingDrafts.push({
            id: oid,
            wave: Math.max(1, Math.floor(toNonNegFinite(offer.wave))),
            choices,
          });
        }
      }
      this.nextDraftId = maxOfferId + 1;

      // Restore telemetry & seed codex sync watermark so resumed kills never double-count
      if (snap.telemetry && typeof snap.telemetry === 'object') {
        for (const src of DAMAGE_SOURCES) {
          this.telemetry.damageDealt[src] = toNonNegFinite(snap.telemetry.damageDealt?.[src] ?? 0);
        }
        for (const type of PATHOGEN_TYPES) {
          this.telemetry.damageTakenByPathogen[type] = toNonNegFinite(
            snap.telemetry.damageTakenByPathogen?.[type] ?? 0,
          );
          const k = Math.floor(toNonNegFinite(snap.telemetry.killsByPathogen?.[type] ?? 0));
          this.telemetry.killsByPathogen[type] = k;
          this.codexSyncedKills[type] = k;
        }
      }
    } else {
      this.equippedMutagens = (opts.equippedMutagens ?? []).map((m) => ({ ...m }));
      this.runLevels = {};
      this.activePerks = {};
      this.perkOrder = [];
      this.pendingDrafts = [];
      this.nextDraftId = 1;
      this.recomputeStats();
      this.wave = 1;
      this.waveElapsed = 0;
      this.waveTargetCount = this.getScaledWaveSpawnCount(1);
      this.waveSpawnedCount = 0;
      this.bossSpawnedForWave = 0;
      this.atp = this.stats.startingAtp;
      this.atpSpent = 0;
      this.atpEarned = 0;
      this.dnaEarned = 0;
      this.dnaFromKills = 0;
      this.dnaFromWaves = 0;
      this.dnaFromBosses = 0;
      this.dnaFromMilestones = 0;
      this.plasmidsFromBosses = 0;
      this.plasmidsFromMilestones = 0;
      this.integrity = this.stats.maxIntegrity;
      this.shield = this.symbioticShieldMax;
      this.mitosisUsed = false;
      this.runDuration = 0;
      this.realDuration = 0;
      this.kills = 0;
      this.bossKills = 0;
      this.peakDps = 0;
      const initialSpeed =
        opts.gameSpeed !== undefined && Number.isFinite(opts.gameSpeed)
          ? Math.floor(opts.gameSpeed)
          : 1;
      this.gameSpeed = Math.max(1, Math.min(this.stats.maxGameSpeed, initialSpeed));
      this.responseCooldowns = {
        feverPulse: 8,
        cytokineStorm: 12,
        adrenalineSurge: 15,
      };
      this.responseModes = {
        feverPulse: opts.responseModes?.feverPulse === 'bossSync' ? 'bossSync' : 'auto',
        cytokineStorm: opts.responseModes?.cytokineStorm === 'bossSync' ? 'bossSync' : 'auto',
        adrenalineSurge: opts.responseModes?.adrenalineSurge === 'bossSync' ? 'bossSync' : 'auto',
      };
    }

    this.callbacks.onStateChanged?.();
  }

  public recomputeStats(): void {
    const oldMax = this.stats?.maxIntegrity ?? 90;
    const oldEnemyDamageMult = this.stats?.perks?.enemyDamageMult ?? 1;
    this.stats = computeEffectiveStats({
      genomeLevels: this.genomeLevels,
      runLevels: this.runLevels,
      unlockedTraits: this.unlockedTraits,
      researchLevels: this.researchLevels,
      equippedMutagens: this.equippedMutagens,
      activePerks: this.activePerks,
      codex: this.codexSnapshot,
      phenotype: this.phenotype,
      pressureModifiers: this.pressureIds,
      adrenalineActive: this.adrenalineTimer > 0,
    });

    if (
      this.running &&
      !this.ended &&
      oldEnemyDamageMult > 0 &&
      this.stats.perks.enemyDamageMult !== oldEnemyDamageMult
    ) {
      const ratio = this.stats.perks.enemyDamageMult / oldEnemyDamageMult;
      for (let i = 0; i < this.pathogens.active.length; i++) {
        const p = this.pathogens.active[i];
        if (p) p.damage = Math.max(0.5, p.damage * ratio);
      }
    }

    this.symbioticShieldMax =
      this.stats.mutagens.symbioticShieldPct > 0
        ? this.stats.maxIntegrity * this.stats.mutagens.symbioticShieldPct
        : 0;
    this.overfillShieldMax =
      this.stats.mutagens.overfillShieldCapPct > 0
        ? this.stats.maxIntegrity * this.stats.mutagens.overfillShieldCapPct
        : 0;
    this.maxShield = Math.max(this.symbioticShieldMax, this.overfillShieldMax);
    if (this.shield > this.maxShield) {
      this.shield = this.maxShield;
    }
    const deltaMax = this.stats.maxIntegrity - oldMax;
    if (deltaMax > 0 && this.running && !this.ended) {
      this.integrity = Math.min(this.stats.maxIntegrity, this.integrity + deltaMax);
    } else if (this.integrity > this.stats.maxIntegrity) {
      this.integrity = this.stats.maxIntegrity;
    }
  }

  public setTargetPriorityQueue(rules: TargetPriorityRule[]): void {
    this.targetPriorityQueue = sanitizeTargetQueue(rules);
  }

  public getBiofilmAuraRadius(): number {
    return BIOFILM_AURA_RADIUS * this.stats.pressure.biofilmRadiusMult;
  }

  public getOsmoticFireRateMult(): number {
    const bonus = this.stats.mutagens.osmoticMaxFireRateBonus;
    if (bonus <= 0 || this.stats.maxIntegrity <= 0) return 1;
    const hpPct = Math.max(0, Math.min(1, this.integrity / this.stats.maxIntegrity));
    const urgency = Math.max(0, Math.min(1, (1 - hpPct) / 0.75));
    return 1 + urgency * bonus;
  }

  public getBossIncomingCountdown(): number {
    if (this.wave % 10 === 9) {
      const rem = WAVE_TOTAL_DURATION - this.waveElapsed;
      if (rem > 0 && rem <= 3.0) {
        return Math.min(3, rem);
      }
    }
    if (this.wave % 10 === 0 && this.bossSpawnedForWave !== this.wave && this.waveElapsed < 0.8) {
      return Math.max(0, 0.8 - this.waveElapsed);
    }
    return 0;
  }

  public getDpsToWaveHpRatio(): number {
    const refHp = Math.max(1, getWaveBaseHp(this.wave, this.strain));
    const estDps =
      this.currentDps > 0
        ? this.currentDps
        : this.stats.cytotoxicity * this.stats.secretionRate;
    return Math.max(0, estDps / refHp);
  }

  private applyHealWithOverfill(amount: number): number {
    if (amount <= 0 || !Number.isFinite(amount)) return 0;
    const missingHp = Math.max(0, this.stats.maxIntegrity - this.integrity);
    const healedHp = Math.min(missingHp, amount);
    if (healedHp > 0) {
      this.integrity = Math.min(this.stats.maxIntegrity, this.integrity + healedHp);
    }
    const overflow = amount - healedHp;
    if (overflow > 0 && this.overfillShieldMax > 0) {
      this.shield = Math.min(this.overfillShieldMax, this.shield + overflow);
      if (this.shield > this.maxShield) {
        this.maxShield = this.shield;
      }
    }
    return healedHp;
  }

  public setSpawnRadius(radius: number): void {
    this.spawnRadius = Math.max(252, Math.min(315, radius));
  }

  public setAutoPickPerks(enabled: boolean): void {
    this.autoPickPerks = Boolean(enabled);
    if (!this.autoPickPerks) {
      this.autoPickTimer = 0;
    }
  }

  public setAutonomicConfig(cfg: AutonomicConfig): void {
    this.autonomicConfig = sanitizeAutonomicConfig(cfg);
    if (!this.autonomicConfig.enabled) {
      this.autonomicTimer = 0;
    }
  }

  public toggleResponseMode(id: ResponseId): ResponseTriggerMode {
    const next: ResponseTriggerMode = this.responseModes[id] === 'bossSync' ? 'auto' : 'bossSync';
    this.responseModes[id] = next;
    this.callbacks.onStateChanged?.();
    return next;
  }

  public isResponseHeldForBoss(id: ResponseId): boolean {
    const lvl = this.responseLevels[id] ?? 0;
    if (lvl <= 0) return false;
    if (this.responseModes[id] !== 'bossSync') return false;
    if ((this.responseCooldowns[id] ?? 0) > 0) return false;

    const boss = this.getActiveBoss();
    if (boss !== null) {
      const bossDistSq = boss.x * boss.x + boss.y * boss.y;
      if (id === 'feverPulse') {
        const r = Math.max(130, this.stats.detectionRange * 1.15);
        return bossDistSq > r * r;
      }
      const r = this.stats.detectionRange + boss.radius;
      return bossDistSq > r * r;
    }

    if (this.wave % 10 === 0 && this.bossSpawnedForWave !== this.wave) {
      return true;
    }

    const wavesUntilBoss = this.wave % 10 === 0 ? 10 : 10 - (this.wave % 10);
    const remCurWave = Math.max(0, WAVE_TOTAL_DURATION - this.waveElapsed);
    const timeToNextBoss = remCurWave + (wavesUntilBoss - 1) * WAVE_TOTAL_DURATION + 0.8;
    const maxCd = getResponseCooldown(RESPONSE_MAP[id], lvl);
    return timeToNextBoss <= maxCd;
  }

  public triggerResponseManual(id: ResponseId): boolean {
    if (!this.running || this.paused || this.ended) return false;
    const lvl = this.responseLevels[id] ?? 0;
    if (lvl <= 0) return false;
    if ((this.responseCooldowns[id] ?? 0) > 0) return false;
    this.executeResponse(id, lvl);
    this.callbacks.onStateChanged?.();
    return true;
  }

  public selectPerk(perkId: PerkId, draftId?: number): boolean {
    if (!this.running || this.ended) return false;
    if (typeof perkId !== 'string' || !VALID_PERK_IDS.has(perkId)) return false;
    if (this.pendingDrafts.length === 0) return false;
    const idx =
      draftId !== undefined ? this.pendingDrafts.findIndex((o) => o.id === draftId) : 0;
    if (idx < 0) return false;
    return this.applyPerkSelection(idx, perkId, false);
  }

  private applyPerkSelection(
    draftIndex: number,
    perkId: PerkId,
    autoPicked: boolean,
    reason?: string,
  ): boolean {
    const offer = this.pendingDrafts[draftIndex];
    if (!offer || !offer.choices.includes(perkId)) return false;
    const def = PERK_MAP[perkId];
    const curStacks = this.activePerks[perkId] ?? 0;
    if (curStacks >= def.maxStacks) return false;

    this.pendingDrafts.splice(draftIndex, 1);
    const nextStacks = curStacks + 1;
    this.activePerks[perkId] = nextStacks;
    this.perkOrder.push(perkId);

    if (nextStacks >= def.maxStacks) {
      for (let i = this.pendingDrafts.length - 1; i >= 0; i--) {
        const rem = this.pendingDrafts[i];
        const filtered = rem.choices.filter((c) => c !== perkId);
        if (filtered.length === 0) {
          this.pendingDrafts.splice(i, 1);
        } else {
          rem.choices = filtered;
        }
      }
    }

    this.recomputeStats();
    this.waveTargetCount = Math.max(this.waveSpawnedCount, this.getScaledWaveSpawnCount(this.wave));
    if (this.pendingDrafts.length === 0) {
      this.autoPickTimer = 0;
    }

    this.callbacks.onPerkSelected?.(perkId, autoPicked, reason);
    this.callbacks.onStateChanged?.();
    return true;
  }

  public advanceFrame(rawFrameDt: number): void {
    if (!this.running || this.paused || this.ended) return;
    const clampedDt = Math.max(0, Math.min(rawFrameDt, 0.1));
    this.realDuration = addFiniteClamped(this.realDuration, clampedDt);
    this.accumulator += clampedDt * this.gameSpeed;

    let steps = 0;
    this.inAdvanceFrame = true;
    try {
      while (this.accumulator >= FIXED_DT && steps < MAX_SUBSTEPS) {
        this.step(FIXED_DT);
        this.accumulator -= FIXED_DT;
        steps++;
        if (this.ended) break;
      }
    } finally {
      this.inAdvanceFrame = false;
    }
    if (steps >= MAX_SUBSTEPS) {
      this.accumulator = 0;
    }
  }

  /** Step simulation directly by dt (clamped <= 0.05s). Also useful for headless testing. */
  public step(rawDt: number): void {
    if (!this.running || this.paused || this.ended) return;
    const dt = Math.max(0, Math.min(rawDt, 0.05));

    this.inStep = true;
    try {
      this.simTime += dt;
      this.runDuration = addFiniteClamped(this.runDuration, dt);
      if (!this.inAdvanceFrame) {
        this.realDuration = addFiniteClamped(this.realDuration, dt / Math.max(1, this.gameSpeed));
      }
      this.coreRecoil = Math.max(0, this.coreRecoil - dt * 6);
      this.coreHitFlash = Math.max(0, this.coreHitFlash - dt * 4.5);
      this.shieldHitFlash = Math.max(0, this.shieldHitFlash - dt * 4.5);
      this.mitosisInvulnTimer = Math.max(0, this.mitosisInvulnTimer - dt);
      this.mitosisFlash = Math.max(0, this.mitosisFlash - dt * 1.4);
      this.tCellFrenzyTimer = Math.max(0, this.tCellFrenzyTimer - dt);
      this.bloomOverchargeTimer = Math.max(0, this.bloomOverchargeTimer - dt);
      this.screenShake = Math.max(0, this.screenShake - dt * 22);

      // Catalytic Pulse shave cap reset every 1.0s
      this.catalyticShaveResetTimer += dt;
      if (this.catalyticShaveResetTimer >= 1.0) {
        this.catalyticShaveResetTimer = 0;
        this.catalyticShaveUsedThisSec = 0;
      }

      // Adrenaline timer
      if (this.adrenalineTimer > 0) {
        this.adrenalineTimer = Math.max(0, this.adrenalineTimer - dt);
        if (this.adrenalineTimer === 0) {
          this.recomputeStats();
        }
      }

      // Regenerate membrane integrity (overflow fills shield when Phagocytic Overfill is equipped)
      if (this.stats.cellularRegen > 0) {
        this.applyHealWithOverfill(this.stats.cellularRegen * dt);
      }

      // DPS tracker
      this.dmgWindowTimer += dt;
      if (this.dmgWindowTimer >= 1.0) {
        this.currentDps = this.dmgWindowAccum / this.dmgWindowTimer;
        if (this.currentDps > this.peakDps) this.peakDps = this.currentDps;
        this.dmgWindowAccum = 0;
        this.dmgWindowTimer = 0;
      }

      this.updateAutonomicReflex(dt);
      this.updatePerkAutoPick(dt);
      this.updateWave(dt);
      this.updateBreachCorridor(dt);
      this.updateBlooms(dt);
      this.updateNetZones(dt);
      this.updateBiofilmAuras();
      this.updateImmuneResponses(dt);
      this.updateCoreCombat(dt);
      this.updateTCells(dt);
      this.updateHijackedDrones(dt);
      this.updatePathogens(dt);
      if (this.ended) return;
      this.drainPendingCascades();
      if (this.ended) return;
      this.drainPendingSpikeArcs();
      if (this.ended) return;
      this.updateProjectiles(dt);
      if (this.ended) return;
      this.flushPendingSplits();
      this.flushPendingBossSheds();
      this.updateEffects(dt);
    } finally {
      this.inStep = false;
    }
  }

  private updatePerkAutoPick(dt: number): void {
    if (!this.stats.perkAutoPickUnlocked || !this.autoPickPerks || this.pendingDrafts.length === 0) {
      this.autoPickTimer = 0;
      return;
    }
    this.autoPickTimer += dt;
    if (this.autoPickTimer < PERK_AUTOPICK_DELAY) return;
    this.autoPickTimer = 0;

    const offer = this.pendingDrafts[0];
    if (!offer) return;
    const chosen = chooseSmartAutoPickPerk(offer.choices, {
      phenotype: this.phenotype,
      equippedMutagens: this.equippedMutagens,
      unlockedTraits: this.unlockedTraits,
      responseLevels: this.responseLevels,
      activePerks: this.activePerks,
      integrityRatio: this.integrity / Math.max(1, this.stats.maxIntegrity),
    });
    if (!chosen) {
      this.pendingDrafts.shift();
      return;
    }
    this.applyPerkSelection(0, chosen.perkId, true, chosen.reason);
  }

  private computeAutonomicPurchase(
    id: StatId,
    spendableAtp: number,
    buyAmount: AutonomicBuyAmount,
  ): { count: number; totalCost: number; firstCost: number } {
    const def = STAT_MAP[id];
    if (!def || !isStatUnlocked(def, this.unlockedTraits)) {
      return { count: 0, totalCost: 0, firstCost: Infinity };
    }
    const runLvl = this.runLevels[id] ?? 0;
    const totalLvl = getTotalLevel(id, this.genomeLevels, this.runLevels);
    const remaining = Math.max(0, def.maxLevel - totalLvl);
    if (remaining <= 0 || spendableAtp <= 0) {
      return { count: 0, totalCost: 0, firstCost: Infinity };
    }

    const firstCost = getSingleCost(def, runLvl, 'atp');
    if (!Number.isFinite(firstCost) || firstCost <= 0 || firstCost > spendableAtp) {
      return { count: 0, totalCost: 0, firstCost: Infinity };
    }

    const maxCount =
      buyAmount === 'MAX' ? Math.min(remaining, 100) : Math.min(remaining, buyAmount);
    let count = 0;
    let totalCost = 0;
    while (count < maxCount) {
      const stepCost = getSingleCost(def, runLvl + count, 'atp');
      if (!Number.isFinite(stepCost) || stepCost <= 0) break;
      if (totalCost + stepCost <= spendableAtp) {
        totalCost += stepCost;
        count++;
      } else {
        break;
      }
    }
    return { count, totalCost, firstCost };
  }

  private updateAutonomicReflex(dt: number): void {
    if (!this.autonomicConfig.enabled || this.stats.autonomicSlots <= 0) {
      this.autonomicTimer = 0;
      return;
    }
    this.autonomicTimer += dt;
    if (this.autonomicTimer < AUTONOMIC_INTERVAL) return;
    this.autonomicTimer = 0;

    const minKeep = Math.max(0, this.autonomicConfig.atpReserve ?? 0);
    const strategy: AutonomicStrategy =
      this.autonomicConfig.strategy === 'roundRobin'
        ? 'roundRobin'
        : this.autonomicConfig.strategy === 'priority'
          ? 'priority'
          : 'cheapest';
    const buyAmount: AutonomicBuyAmount =
      this.autonomicConfig.buyAmount === 10
        ? 10
        : this.autonomicConfig.buyAmount === 'MAX'
          ? 'MAX'
          : 1;

    for (let attempt = 0; attempt < MAX_AUTOBUYS_PER_TICK; attempt++) {
      const spendableAtp = Math.max(0, this.atp - minKeep);
      if (spendableAtp <= 0) break;

      let candidates: readonly StatId[];
      if (this.stats.autonomicCategoryUnlocked && this.autonomicConfig.mode !== 'pinned') {
        candidates = STATS_BY_CATEGORY[this.autonomicConfig.mode].map((d) => d.id);
      } else {
        candidates = this.autonomicConfig.pinnedStats.slice(0, this.stats.autonomicSlots);
      }
      if (candidates.length === 0) break;

      let chosenId: StatId | null = null;
      let chosenPurchase = { count: 0, totalCost: 0, firstCost: Infinity };

      if (strategy === 'priority') {
        for (let i = 0; i < candidates.length; i++) {
          const id = candidates[i];
          const purchase = this.computeAutonomicPurchase(id, spendableAtp, buyAmount);
          if (purchase.count > 0) {
            chosenId = id;
            chosenPurchase = purchase;
            break;
          }
        }
      } else if (strategy === 'roundRobin') {
        const len = candidates.length;
        for (let offset = 0; offset < len; offset++) {
          const idx = (this.roundRobinIndex + offset) % len;
          const id = candidates[idx];
          const purchase = this.computeAutonomicPurchase(id, spendableAtp, buyAmount);
          if (purchase.count > 0) {
            chosenId = id;
            chosenPurchase = purchase;
            this.roundRobinIndex = (idx + 1) % len;
            break;
          }
        }
      } else {
        let bestCost = Infinity;
        for (let i = 0; i < candidates.length; i++) {
          const id = candidates[i];
          const purchase = this.computeAutonomicPurchase(id, spendableAtp, buyAmount);
          if (purchase.count > 0 && purchase.firstCost < bestCost) {
            bestCost = purchase.firstCost;
            chosenId = id;
            chosenPurchase = purchase;
          }
        }
      }

      if (chosenId === null || chosenPurchase.count <= 0) break;
      const runLvl = this.runLevels[chosenId] ?? 0;
      this.atp = Math.max(minKeep, this.atp - chosenPurchase.totalCost);
      this.atpSpent = addFiniteClamped(this.atpSpent, chosenPurchase.totalCost);
      this.runLevels[chosenId] = runLvl + chosenPurchase.count;
      this.recomputeStats();
      this.callbacks.onStateChanged?.();
      this.callbacks.onAutoBuy?.(chosenId);
    }
  }

  public spawnNutrientBloom(
    forcedKind?: NutrientBloomEntity['kind'],
    forcedX?: number,
    forcedY?: number,
  ): NutrientBloomEntity | null {
    if (this.blooms.length >= BLOOM_MAX_ACTIVE) return null;
    const minR = CORE_RADIUS + 46;
    const maxR = Math.max(minR + 10, Math.min(this.stats.detectionRange - 16, 175));
    const ang = this.nextRandom() * Math.PI * 2;
    const dist = minR + this.nextRandom() * (maxR - minR);
    let kind: NutrientBloomEntity['kind'] = 'atp';
    if (forcedKind) {
      kind = forcedKind;
    } else {
      const r = this.nextRandom();
      kind = r < 0.45 ? 'atp' : r < 0.8 ? 'dna' : 'overcharge';
    }
    const bloom: NutrientBloomEntity = {
      id: this.nextBloomId++,
      x: forcedX !== undefined && Number.isFinite(forcedX) ? forcedX : Math.cos(ang) * dist,
      y: forcedY !== undefined && Number.isFinite(forcedY) ? forcedY : Math.sin(ang) * dist,
      vx: (this.nextRandom() - 0.5) * 14,
      vy: (this.nextRandom() - 0.5) * 14,
      radius: BLOOM_RADIUS,
      life: BLOOM_MAX_LIFE,
      maxLife: BLOOM_MAX_LIFE,
      kind,
      pulsePhase: this.nextRandom() * Math.PI * 2,
    };
    this.blooms.push(bloom);
    return bloom;
  }

  private collectBloomAtIndex(idx: number): void {
    const bloom = this.blooms[idx];
    if (!bloom) return;
    this.blooms.splice(idx, 1);

    let rewardLabel = '';
    let color = '#f5c249';
    if (bloom.kind === 'atp') {
      const gain = Math.max(
        5,
        Math.round(getWaveBaseAtpReward(this.wave, this.strain) * 0.55 * this.stats.perks.atpMult),
      );
      this.atp = addFiniteClamped(this.atp, gain);
      this.atpEarned = addFiniteClamped(this.atpEarned, gain);
      rewardLabel = `+${gain} ⚡`;
      color = '#f5c249';
    } else if (bloom.kind === 'dna') {
      const gain = Math.max(
        2,
        Math.round(getWaveBaseDnaReward(this.wave, this.strain) * 0.65 * this.stats.globalDnaMult),
      );
      this.dnaEarned = addFiniteClamped(this.dnaEarned, gain);
      this.dnaFromWaves = addFiniteClamped(this.dnaFromWaves, gain);
      rewardLabel = `+${gain} 🧬`;
      color = '#5ee6a8';
    } else {
      this.bloomOverchargeTimer = BLOOM_OVERCHARGE_DURATION;
      rewardLabel = 'OVERCHARGE +30%';
      color = '#6ee7ff';
    }

    this.spawnPulseRing(bloom.x, bloom.y, 4, 34, color, 2.5, 0.42);
    this.spawnBurst(bloom.x, bloom.y, color, this.reducedParticles ? 4 : 9, 'spark');
    this.spawnFloatingText(bloom.x, bloom.y - 10, rewardLabel, color, true);
    this.callbacks.onBloomCollected?.(bloom, rewardLabel);
    this.callbacks.onStateChanged?.();
  }

  public tryCollectBloomAt(worldX: number, worldY: number): boolean {
    if (!this.running || this.paused || this.ended) return false;
    if (!Number.isFinite(worldX) || !Number.isFinite(worldY)) return false;
    for (let i = this.blooms.length - 1; i >= 0; i--) {
      const b = this.blooms[i];
      const hitR = b.radius + 18;
      const dx = worldX - b.x;
      const dy = worldY - b.y;
      if (dx * dx + dy * dy <= hitR * hitR) {
        this.collectBloomAtIndex(i);
        return true;
      }
    }
    return false;
  }

  private updateBlooms(dt: number): void {
    const minR = CORE_RADIUS + 34;
    const maxR = Math.max(minR + 12, Math.min(this.stats.detectionRange + 12, 195));
    for (let i = this.blooms.length - 1; i >= 0; i--) {
      const b = this.blooms[i];
      b.life -= dt;
      if (b.life <= 0) {
        this.blooms.splice(i, 1);
        continue;
      }
      b.pulsePhase += dt * 3.4;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      const d = Math.hypot(b.x, b.y) || 0.001;
      if (d < minR) {
        const nx = b.x / d;
        const ny = b.y / d;
        b.x = nx * minR;
        b.y = ny * minR;
        b.vx = Math.abs(b.vx) * (nx >= 0 ? 1 : -1);
        b.vy = Math.abs(b.vy) * (ny >= 0 ? 1 : -1);
      } else if (d > maxR) {
        const nx = b.x / d;
        const ny = b.y / d;
        b.x = nx * maxR;
        b.y = ny * maxR;
        b.vx = -nx * Math.abs(b.vx || 8);
        b.vy = -ny * Math.abs(b.vy || 8);
      }
    }
  }

  private updateBreachCorridor(dt: number): void {
    if (!this.breachCorridor.active) return;
    if (this.breachCorridor.telegraphTimer > 0) {
      this.breachCorridor.telegraphTimer = Math.max(0, this.breachCorridor.telegraphTimer - dt);
      return;
    }
    this.breachCorridor.activeTimer = Math.max(0, this.breachCorridor.activeTimer - dt);
    if (this.breachCorridor.activeTimer <= 0) {
      this.breachCorridor.active = false;
    }
  }

  private updateNetZones(dt: number): void {
    for (let i = this.netZones.length - 1; i >= 0; i--) {
      this.netZones[i].life -= dt;
      if (this.netZones[i].life <= 0) {
        this.netZones.splice(i, 1);
      }
    }

    const netCd = CORE_PHENOTYPE_MAP[this.phenotype].netCooldown;
    if (netCd <= 0) return;
    this.netCooldownTimer = Math.max(0, this.netCooldownTimer - dt);
    if (this.netCooldownTimer > 0) return;

    const range = this.stats.detectionRange + 20;
    const rangeSq = range * range;
    let bestTarget: PathogenEntity | null = null;
    let bestCount = 0;
    const clusterRSq = NET_ZONE_RADIUS * NET_ZONE_RADIUS;
    const list = this.pathogens.active;
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (!a || a.x * a.x + a.y * a.y > rangeSq) continue;
      let count = 1;
      for (let j = 0; j < list.length; j++) {
        if (i === j) continue;
        const b = list[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        if (dx * dx + dy * dy <= clusterRSq) count++;
      }
      if (count > bestCount) {
        bestCount = count;
        bestTarget = a;
      }
    }
    if (!bestTarget) return;

    this.netZones.push({
      x: bestTarget.x,
      y: bestTarget.y,
      radius: NET_ZONE_RADIUS,
      life: NET_ZONE_DURATION,
      maxLife: NET_ZONE_DURATION,
      slowFactor: NET_ZONE_SLOW,
    });
    this.netCooldownTimer = netCd;
    this.spawnPulseRing(bestTarget.x, bestTarget.y, 8, NET_ZONE_RADIUS, '#6ee7ff', 2.0, 0.45);
  }

  private updateHijackedDrones(dt: number): void {
    for (let i = this.hijackedDrones.length - 1; i >= 0; i--) {
      const drone = this.hijackedDrones[i];
      drone.life -= dt;
      if (drone.life <= 0) {
        this.hijackedDrones.splice(i, 1);
        continue;
      }

      let targetIdx = -1;
      let bestD2 = Infinity;
      const list = this.pathogens.active;
      for (let j = 0; j < list.length; j++) {
        const p = list[j];
        const dx = p.x - drone.x;
        const dy = p.y - drone.y;
        const d2 = dx * dx + dy * dy;
        if (p.id === drone.targetId) {
          targetIdx = j;
          break;
        }
        if (d2 < bestD2) {
          bestD2 = d2;
          targetIdx = j;
        }
      }

      if (targetIdx >= 0) {
        const target = list[targetIdx];
        drone.targetId = target.id;
        const dx = target.x - drone.x;
        const dy = target.y - drone.y;
        const dist = Math.hypot(dx, dy) || 1;
        drone.vx = (dx / dist) * HIJACKED_DRONE_SPEED;
        drone.vy = (dy / dist) * HIJACKED_DRONE_SPEED;
        drone.x += drone.vx * dt;
        drone.y += drone.vy * dt;

        const hitR = target.radius + 7;
        if (dist <= hitR) {
          const hitX = target.x;
          const hitY = target.y;
          this.hijackedDrones.splice(i, 1);
          this.spawnBurst(hitX, hitY, '#5ee6a8', this.reducedParticles ? 3 : 6, 'spark');
          this.damagePathogen(
            targetIdx,
            drone.damage,
            false,
            hitX,
            hitY,
            '#5ee6a8',
            false,
            false,
            'antibody',
          );
          if (this.ended) return;
        }
      } else {
        drone.x += drone.vx * dt * 0.4;
        drone.y += drone.vy * dt * 0.4;
      }
    }
  }

  private updateBiofilmAuras(): void {
    const list = this.pathogens.active;
    const len = list.length;
    let hasBiofilm = false;
    for (let i = 0; i < len; i++) {
      const p = list[i];
      p.auraDr = 0;
      if (p.type === 'biofilm') hasBiofilm = true;
    }
    if (!hasBiofilm) return;

    const effRadius = this.getBiofilmAuraRadius();
    const rSq = effRadius * effRadius;
    const effDr = Math.min(0.8, BIOFILM_AURA_DR + this.stats.pressure.biofilmDrAdd);
    for (let i = 0; i < len; i++) {
      const b = list[i];
      if (b.type !== 'biofilm') continue;
      const bx = b.x;
      const by = b.y;
      for (let j = 0; j < len; j++) {
        if (i === j) continue;
        const other = list[j];
        if ((other.auraDr ?? 0) >= effDr) continue;
        const dx = other.x - bx;
        const dy = other.y - by;
        if (dx * dx + dy * dy <= rSq) {
          other.auraDr = effDr;
        }
      }
    }
  }

  private executeResponse(id: ResponseId, lvl: number): void {
    const def = RESPONSE_MAP[id];
    if (id === 'feverPulse') {
      this.triggerFeverPulse(lvl);
    } else if (id === 'cytokineStorm') {
      this.triggerCytokineStorm(lvl);
    } else if (id === 'adrenalineSurge') {
      this.adrenalineTimer = def.duration + (lvl - 1) * 0.6;
      this.recomputeStats();
      this.spawnPulseRing(0, 0, CORE_RADIUS, this.stats.detectionRange * 0.88, '#f5c249', 2.8, 0.7);
      this.spawnFloatingText(0, -CORE_RADIUS - 14, 'ADRENALINE!', '#f5c249', true);
    }
    this.responseCooldowns[id] = getResponseCooldown(def, lvl);
    this.callbacks.onResponseTrigger?.(id);
  }

  private updateImmuneResponses(dt: number): void {
    const ids: ResponseId[] = ['feverPulse', 'cytokineStorm', 'adrenalineSurge'];
    for (const id of ids) {
      const lvl = this.responseLevels[id] ?? 0;
      if (lvl <= 0) continue;

      this.responseCooldowns[id] = Math.max(0, (this.responseCooldowns[id] ?? 0) - dt);
      if (this.responseCooldowns[id] > 0) continue;
      if (this.isResponseHeldForBoss(id)) continue;

      if ((id === 'feverPulse' || id === 'cytokineStorm') && this.pathogens.active.length === 0) {
        continue;
      }
      this.executeResponse(id, lvl);
    }
  }

  private triggerFeverPulse(level: number): void {
    const blastRadius = Math.max(130, this.stats.detectionRange * 1.15);
    const dmg = this.stats.cytotoxicity * (2.6 + (level - 1) * 0.75);
    const burnDps = dmg * 0.34;
    const burnDur = RESPONSE_MAP.feverPulse.duration;

    this.spawnPulseRing(0, 0, CORE_RADIUS, blastRadius, '#ff8a5c', 4.5, 0.68);
    this.spawnBurst(0, 0, '#ff9a62', this.reducedParticles ? 8 : 18, 'ember');
    this.spawnFloatingText(0, -CORE_RADIUS - 12, 'FEVER PULSE', '#ff9a62', true);
    this.screenShake = Math.max(this.screenShake, 4.5);

    for (let i = this.pathogens.active.length - 1; i >= 0; i--) {
      if (i >= this.pathogens.active.length) {
        i = this.pathogens.active.length;
        continue;
      }
      const p = this.pathogens.active[i];
      if (!p) continue;
      if (p.x * p.x + p.y * p.y > blastRadius * blastRadius) continue;
      p.burnTimer = Math.max(p.burnTimer, burnDur);
      p.burnDps = Math.max(p.burnDps, burnDps);
      const kx = p.x;
      const ky = p.y;
      const appliedBurnDps = p.burnDps;
      const dead = this.damagePathogen(
        i,
        dmg,
        false,
        kx,
        ky,
        '#ff8a5c',
        false,
        false,
        'immuneResponse',
        true,
        true,
      );
      if (dead && this.stats.perks.pyrogenicLysis) {
        this.enqueueCascade(kx, ky, this.computePyrogenicCascadeDmg(appliedBurnDps), '#ff8a5c', '#ff9a62');
      }
    }
    this.drainPendingCascades();
  }

  private triggerCytokineStorm(level: number): void {
    const maxTargets = Math.min(12, 4 + level);
    const dmg = this.stats.cytotoxicity * (2.1 + (level - 1) * 0.55);
    const slowDur = RESPONSE_MAP.cytokineStorm.duration;
    const sorted = [...this.pathogens.active].sort(
      (a, b) => a.x * a.x + a.y * a.y - (b.x * b.x + b.y * b.y),
    );
    const hitIds: number[] = [];
    let prevX = 0;
    let prevY = 0;

    this.spawnFloatingText(0, -CORE_RADIUS - 12, 'CYTOKINE STORM', '#6ee7ff', true);

    for (let k = 0; k < Math.min(maxTargets, sorted.length); k++) {
      const target = sorted[k];
      hitIds.push(target.id);
      this.beams.push({
        x1: prevX,
        y1: prevY,
        x2: target.x,
        y2: target.y,
        life: 0.28,
        maxLife: 0.28,
        color: '#6ee7ff',
        width: 2.6,
      });
      prevX = target.x;
      prevY = target.y;
    }

    for (let i = this.pathogens.active.length - 1; i >= 0; i--) {
      if (i >= this.pathogens.active.length) {
        i = this.pathogens.active.length;
        continue;
      }
      const p = this.pathogens.active[i];
      if (!p) continue;
      if (!hitIds.includes(p.id)) continue;
      p.slowTimer = Math.max(p.slowTimer, slowDur);
      this.damagePathogen(i, dmg, false, p.x, p.y, '#6ee7ff', false, false, 'immuneResponse', false);
    }
  }

  private updateWave(dt: number): void {
    this.waveElapsed += dt;

    // Spawn boss on wave % 10 === 0 near start of wave
    if (
      this.wave % 10 === 0 &&
      this.bossSpawnedForWave !== this.wave &&
      this.waveElapsed >= 0.8
    ) {
      this.bossSpawnedForWave = this.wave;
      this.spawnPathogen('superbug');
      this.callbacks.onBossSpawn?.(this.wave);
      this.spawnPulseRing(0, 0, 26, 210, '#ff4769', 3.5, 0.75);
    }

    // Dynamic Nutrient Bloom every 3 waves (W3+)
    if (
      this.wave >= 3 &&
      this.wave % 3 === 0 &&
      this.bloomSpawnedForWave !== this.wave &&
      this.waveElapsed >= 2.0
    ) {
      this.bloomSpawnedForWave = this.wave;
      this.spawnNutrientBloom();
    }

    // Breach Corridor telegraphed surge every 4 non-boss waves (W4+)
    if (
      this.wave >= 4 &&
      this.wave % 4 === 0 &&
      this.wave % 10 !== 0 &&
      this.breachTriggeredForWave !== this.wave &&
      this.waveElapsed >= 1.5
    ) {
      this.breachTriggeredForWave = this.wave;
      this.breachCorridor = {
        active: true,
        angle: this.nextRandom() * Math.PI * 2,
        arcWidth: BREACH_ARC_WIDTH,
        telegraphTimer: BREACH_TELEGRAPH_DURATION,
        activeTimer: BREACH_ACTIVE_DURATION,
        wave: this.wave,
      };
      this.callbacks.onBreachCorridor?.(this.wave);
    }

    // Strain environmental viral burst (Strains III & V)
    const burstMin = this.strain.environment.viralBurstWaveMin;
    const burstCount = this.strain.environment.viralBurstCount ?? 0;
    if (
      burstMin !== undefined &&
      burstCount > 0 &&
      this.wave >= burstMin &&
      this.viralBurstTriggeredForWave !== this.wave &&
      this.waveElapsed >= VIRAL_BURST_ELAPSED
    ) {
      this.viralBurstTriggeredForWave = this.wave;
      this.spawnViralBurst(burstCount);
    }

    // Active spawn window
    if (this.waveElapsed <= WAVE_SPAWN_DURATION && this.waveSpawnedCount < this.waveTargetCount) {
      const rate = this.waveTargetCount / WAVE_SPAWN_DURATION;
      this.spawnAccumulator += rate * dt;
      while (this.spawnAccumulator >= 1 && this.waveSpawnedCount < this.waveTargetCount) {
        this.spawnAccumulator -= 1;
        this.spawnAccumulator = Math.max(0, this.spawnAccumulator);
        this.spawnPathogen(this.pickPathogenType());
        this.waveSpawnedCount++;
      }
    }

    // Advance wave when wave timer finishes
    if (this.waveElapsed >= WAVE_TOTAL_DURATION) {
      this.completeWave();
    }
  }

  private spawnViralBurst(count: number): void {
    const baseAngle = this.nextRandom() * Math.PI * 2;
    const cfg = PATHOGEN_CONFIGS.virus;
    const baseHp = getWaveBaseHp(this.wave, this.strain);
    const baseDmg = getWaveBaseDmg(this.wave, this.strain);
    const baseAtp = getWaveBaseAtpPerKill(this.wave, this.strain);
    const baseDna = getWaveBaseDnaPerKill(this.wave, this.strain);
    const speedEnvMult = this.strain.environment.speedMultByType?.virus ?? 1;

    for (let i = 0; i < count; i++) {
      const p = this.pathogens.acquire();
      if (!p) break;
      const spread = (i - (count - 1) / 2) * 0.16;
      const angle = baseAngle + spread;
      const dist = this.spawnRadius + (i % 2) * 8;
      p.id = this.nextEntityId++;
      p.type = 'virus';
      p.x = Math.cos(angle) * dist;
      p.y = Math.sin(angle) * dist;
      p.vx = 0;
      p.vy = 0;
      p.knockVx = 0;
      p.knockVy = 0;
      p.radius = cfg.radius;
      p.maxHp = Math.max(1, baseHp * cfg.hpMult);
      p.hp = p.maxHp;
      p.damage = Math.max(0.5, baseDmg * cfg.dmgMult * this.stats.perks.enemyDamageMult);
      p.speed = cfg.speed * speedEnvMult * (0.95 + this.nextRandom() * 0.12);
      p.atpReward = baseAtp * cfg.atpMult;
      p.dnaReward = baseDna * cfg.dnaMult;
      p.angle = Math.atan2(-p.y, -p.x);
      p.phase = this.nextRandom() * Math.PI * 2;
      p.attackTimer = 0.35;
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
      this.recordPathogenSighting('virus', this.wave);
    }
    this.spawnFloatingText(
      Math.cos(baseAngle) * (this.spawnRadius - 80),
      Math.sin(baseAngle) * (this.spawnRadius - 80),
      'VIRAL BURST',
      '#ff785a',
      false,
    );
  }

  private pickPathogenType(): PathogenType {
    const env = this.strain.environment;
    let totalWeight = 0;

    for (let i = 0; i < SPAWNABLE_PATHOGENS.length; i++) {
      const type = SPAWNABLE_PATHOGENS[i];
      const cfg = PATHOGEN_CONFIGS[type];
      const minWave = env.minWaveOverrides?.[type] ?? cfg.minWave;
      if (this.wave < minWave) {
        this.spawnWeights[i] = 0;
        continue;
      }

      let w = cfg.weight;
      if (type === 'virus') w += Math.min(18, this.wave * 0.45);
      else if (type === 'spore') w += Math.min(14, Math.max(0, this.wave - 4) * 0.35);
      else if (type === 'amoeba') w += Math.min(10, Math.max(0, this.wave - 7) * 0.25);
      else if (type === 'coccus') w += Math.min(10, Math.max(0, this.wave - minWave) * 0.22);
      else if (type === 'biofilm') w += Math.min(8, Math.max(0, this.wave - minWave) * 0.18);
      else if (type === 'phage') w += Math.min(8, Math.max(0, this.wave - minWave) * 0.18);

      w *= env.weightMults?.[type] ?? 1;
      this.spawnWeights[i] = Math.max(0, w);
      totalWeight += this.spawnWeights[i];
    }

    if (totalWeight <= 0) return 'bacillus';
    let roll = this.nextRandom() * totalWeight;
    for (let i = 0; i < SPAWNABLE_PATHOGENS.length; i++) {
      const w = this.spawnWeights[i];
      if (w <= 0) continue;
      roll -= w;
      if (roll <= 0) return SPAWNABLE_PATHOGENS[i];
    }
    return 'bacillus';
  }

  private spawnPathogen(type: PathogenType): void {
    const p = this.pathogens.acquire();
    if (!p) return;

    const cfg = PATHOGEN_CONFIGS[type];
    let angle = this.nextRandom() * Math.PI * 2;
    if (
      type !== 'superbug' &&
      this.breachCorridor.active &&
      this.breachCorridor.telegraphTimer <= 0 &&
      this.breachCorridor.activeTimer > 0 &&
      this.nextRandom() < 0.65
    ) {
      angle = this.breachCorridor.angle + (this.nextRandom() - 0.5) * this.breachCorridor.arcWidth;
    }
    const dist = this.spawnRadius + (type === 'superbug' ? 16 : this.nextRandom() * 22);
    const baseHp = getWaveBaseHp(this.wave, this.strain);
    const baseDmg = getWaveBaseDmg(this.wave, this.strain);
    const baseAtp = getWaveBaseAtpPerKill(this.wave, this.strain);
    const baseDna = getWaveBaseDnaPerKill(this.wave, this.strain);
    const speedEnvMult = this.strain.environment.speedMultByType?.[type] ?? 1;

    p.id = this.nextEntityId++;
    p.type = type;
    p.x = Math.cos(angle) * dist;
    p.y = Math.sin(angle) * dist;
    p.vx = 0;
    p.vy = 0;
    p.knockVx = 0;
    p.knockVy = 0;
    p.radius = cfg.radius;
    p.maxHp = Math.max(1, baseHp * cfg.hpMult);
    p.hp = p.maxHp;
    p.damage = Math.max(0.5, baseDmg * cfg.dmgMult * this.stats.perks.enemyDamageMult);
    p.speed =
      cfg.speed * speedEnvMult * (type === 'superbug' ? 1 : 0.92 + this.nextRandom() * 0.16);
    p.atpReward = baseAtp * cfg.atpMult;
    p.dnaReward = baseDna * cfg.dnaMult;
    p.angle = Math.atan2(-p.y, -p.x);
    p.phase = this.nextRandom() * Math.PI * 2;
    p.attackTimer = type === 'amoeba' ? 1.4 : 0.35;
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
    this.recordPathogenSighting(type, this.wave);
  }

  private getScaledWaveSpawnCount(wave: number): number {
    return Math.min(
      220,
      Math.round(
        getWaveSpawnCount(wave) *
          this.stats.mutagens.spawnRateMult *
          this.stats.perks.spawnRateMult *
          this.stats.pressure.spawnRateMult,
      ),
    );
  }

  private completeWave(): void {
    const finishedWave = this.wave;
    const atpGain =
      (getWaveBaseAtpReward(finishedWave, this.strain) + this.stats.atpPerWave) *
      this.stats.perks.atpMult;
    const dnaGain =
      (getWaveBaseDnaReward(finishedWave, this.strain) + this.stats.dnaPerWave) *
      this.stats.globalDnaMult;

    this.atp = addFiniteClamped(this.atp, atpGain);
    this.atpEarned = addFiniteClamped(this.atpEarned, atpGain);
    this.dnaEarned = addFiniteClamped(this.dnaEarned, dnaGain);
    this.dnaFromWaves = addFiniteClamped(this.dnaFromWaves, dnaGain);

    // First-time Wave 25 DNA milestone cache (fixed displayed cache)
    let milestoneDna = 0;
    if (finishedWave === DNA_MILESTONE_WAVE) {
      const dnaKey = `${this.strain.id}:${DNA_MILESTONE_WAVE}`;
      if (!this.claimedMilestones.has(dnaKey)) {
        this.claimedMilestones.add(dnaKey);
        milestoneDna = getMilestoneDnaReward(this.strain.id, finishedWave);
        if (milestoneDna > 0) {
          this.dnaFromMilestones = addFiniteClamped(this.dnaFromMilestones, milestoneDna);
          this.dnaEarned = addFiniteClamped(this.dnaEarned, milestoneDna);
          this.spawnFloatingText(0, -CORE_RADIUS - 28, `+${milestoneDna} 🧬`, '#5ee6a8', true);
        }
      }
    }

    // First-time wave milestone Plasmids (50, 100, 150 per Strain)
    let milestonePlasmids = 0;
    if (WAVE_MILESTONES.includes(finishedWave)) {
      const mKey = `${this.strain.id}:${finishedWave}`;
      if (!this.claimedMilestones.has(mKey)) {
        this.claimedMilestones.add(mKey);
        const baseMilestone = getMilestonePlasmidReward(this.strain.id, finishedWave);
        milestonePlasmids =
          baseMilestone > 0
            ? Math.max(1, Math.round(baseMilestone * this.stats.pressure.plasmidMult))
            : 0;
        this.plasmidsFromMilestones = addFiniteClamped(
          this.plasmidsFromMilestones,
          milestonePlasmids,
        );
        this.spawnFloatingText(0, -CORE_RADIUS - 28, `+${milestonePlasmids} 🧪`, '#6ce5ff', true);
      }
    }

    // Queue non-blocking 1-of-3 Adaptive Evolution Draft every 15 waves
    if (
      finishedWave > 0 &&
      finishedWave % PERK_WAVE_INTERVAL === 0 &&
      this.pendingDrafts.length < MAX_PENDING_DRAFTS
    ) {
      const choices = rollPerkDraftChoices(
        {
          activePerks: this.activePerks,
          unlockedTraits: this.unlockedTraits,
          responseLevels: this.responseLevels,
          equippedMutagens: this.equippedMutagens,
        },
        PERK_DRAFT_CHOICE_COUNT,
        () => this.nextRandom(),
      );
      if (choices.length > 0) {
        const offer: PerkDraftOffer = {
          id: this.nextDraftId++,
          wave: finishedWave,
          choices,
        };
        this.pendingDrafts.push(offer);
        this.callbacks.onPerkDraftQueued?.({
          id: offer.id,
          wave: offer.wave,
          choices: [...offer.choices],
        });
      }
    }

    // Symbiotic Shield regenerates every 3 waves (only up to symbioticShieldMax)
    if (this.symbioticShieldMax > 0 && finishedWave % 3 === 0) {
      this.shield = Math.max(this.shield, this.symbioticShieldMax);
      this.spawnPulseRing(0, 0, CORE_RADIUS, CORE_RADIUS + 34, '#5ee6a8', 2.8, 0.6);
      this.spawnFloatingText(0, -CORE_RADIUS - 14, 'SHIELD UP', '#5ee6a8', false);
    }

    this.spawnPulseRing(0, 0, CORE_RADIUS, this.stats.detectionRange, '#38e8d6', 2.2, 0.65);

    const spontGains: StatId[] = [];
    if (this.unlockedTraits.spontaneous) {
      const checks: Array<{ cat: 'antibodies' | 'membrane' | 'metabolism'; chance: number }> = [
        { cat: 'antibodies', chance: this.stats.spontaneousAntibodies },
        { cat: 'membrane', chance: this.stats.spontaneousMembrane },
        { cat: 'metabolism', chance: this.stats.spontaneousMetabolism },
      ];
      for (const chk of checks) {
        if (this.nextRandom() * 100 < chk.chance) {
          const picked = this.grantFreeRandomLevel(chk.cat);
          if (picked) spontGains.push(picked);
        }
      }
    }

    this.wave++;
    this.waveElapsed = 0;
    this.waveSpawnedCount = 0;
    this.waveTargetCount = this.getScaledWaveSpawnCount(this.wave);

    this.callbacks.onWaveComplete?.(finishedWave, spontGains, milestonePlasmids, milestoneDna);
    this.callbacks.onStateChanged?.();
  }

  private grantFreeRandomLevel(category: 'antibodies' | 'membrane' | 'metabolism'): StatId | null {
    const eligible = (Object.keys(STAT_MAP) as StatId[]).filter((id) => {
      const def = STAT_MAP[id];
      if (def.category !== category) return false;
      if (!isStatUnlocked(def, this.unlockedTraits)) return false;
      return getTotalLevel(id, this.genomeLevels, this.runLevels) < def.maxLevel;
    });
    if (eligible.length === 0) return null;
    const chosen = eligible[Math.floor(this.nextRandom() * eligible.length)];
    this.runLevels[chosen] = (this.runLevels[chosen] ?? 0) + 1;
    this.recomputeStats();
    return chosen;
  }

  private updateCoreCombat(dt: number): void {
    this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    const range = this.stats.detectionRange;
    const targets = this.findTargetsInRange(range);
    if (targets.length === 0) return;

    const primary = targets[0];
    const desiredAngle = Math.atan2(primary.y, primary.x);
    let diff = desiredAngle - this.coreAngle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.coreAngle += diff * Math.min(1, dt * 14);

    if (this.fireCooldown > 0) return;

    const isMultishot = Boolean(
      this.unlockedTraits.multishot &&
        this.stats.multishotTargets > 1 &&
        this.nextRandom() * 100 < this.stats.multishotChance,
    );
    const shotCount = isMultishot ? Math.min(this.stats.multishotTargets, targets.length) : 1;

    for (let i = 0; i < shotCount; i++) {
      this.fireAntibody(targets[i]);
    }

    const phageMult = getPhageSecretionMult(
      this.getLatchedPhageCount(),
      this.stats.memory.phageResist,
    );
    const osmoticMult = this.getOsmoticFireRateMult();
    this.coreRecoil = 1;
    this.fireCooldown = 1 / Math.max(0.2, this.stats.secretionRate * phageMult * osmoticMult);
    this.callbacks.onShoot?.(isMultishot && shotCount > 1);
  }

  private getMatrixRuleMatch(p: PathogenEntity, rule: TargetPriorityRule, d2: number): { matched: boolean; tieBreak: number } {
    switch (rule) {
      case 'boss':
        return { matched: p.type === 'superbug', tieBreak: d2 };
      case 'phage':
        return { matched: p.type === 'phage', tieBreak: d2 };
      case 'amoeba':
        return { matched: p.type === 'amoeba', tieBreak: d2 };
      case 'biofilm':
        return { matched: p.type === 'biofilm', tieBreak: d2 };
      case 'highestHp':
        return { matched: true, tieBreak: -p.hp };
      case 'fastest':
        return { matched: true, tieBreak: -p.speed };
      case 'closest':
      default:
        return { matched: true, tieBreak: d2 };
    }
  }

  private findTargetsInRange(range: number): PathogenEntity[] {
    const r2 = range * range;
    const useMatrix = this.stats.targetMatrixUnlocked && this.targetPriorityQueue.length > 0;
    const candidates: Array<{ entity: PathogenEntity; rank: number; score: number }> = [];

    for (let i = 0; i < this.pathogens.active.length; i++) {
      const p = this.pathogens.active[i];
      const d2 = p.x * p.x + p.y * p.y;
      if (d2 > (range + p.radius) * (range + p.radius) && d2 > r2) continue;
      if (useMatrix) {
        let rank = this.targetPriorityQueue.length;
        let tieBreak = d2;
        for (let rIdx = 0; rIdx < this.targetPriorityQueue.length; rIdx++) {
          const m = this.getMatrixRuleMatch(p, this.targetPriorityQueue[rIdx], d2);
          if (m.matched) {
            rank = rIdx;
            tieBreak = m.tieBreak;
            break;
          }
        }
        candidates.push({ entity: p, rank, score: tieBreak });
      } else {
        let score = d2;
        switch (this.targetingPriority) {
          case 'highestHp':
            score = -p.hp;
            break;
          case 'fastest':
            score = -p.speed;
            break;
          case 'bossFirst':
            score = p.type === 'superbug' ? -1e18 + d2 : d2;
            break;
          case 'closest':
          default:
            score = d2;
            break;
        }
        candidates.push({ entity: p, rank: 0, score });
      }
    }

    candidates.sort((a, b) => (a.rank !== b.rank ? a.rank - b.rank : a.score - b.score));
    return candidates.map((c) => c.entity);
  }

  private fireAntibody(target: PathogenEntity): void {
    const proj = this.projectiles.acquire();
    if (!proj) return;

    const dx = target.x;
    const dy = target.y;
    const dist = Math.hypot(dx, dy) || 1;
    const nx = dx / dist;
    const ny = dy / dist;

    const isCrit = this.nextRandom() * 100 < this.stats.critChance;
    const overchargeMult = this.bloomOverchargeTimer > 0 ? BLOOM_OVERCHARGE_DMG_MULT : 1;
    const dmg = this.stats.cytotoxicity * overchargeMult * (isCrit ? this.stats.critMultiplier : 1);
    const willBounce =
      this.unlockedTraits.bounce &&
      this.stats.bounceCount > 0 &&
      this.nextRandom() * 100 < this.stats.bounceChance;

    const muzzleDist = CORE_RADIUS + 4;
    proj.fromEnemy = false;
    proj.x = nx * muzzleDist;
    proj.y = ny * muzzleDist;
    proj.prevX = proj.x;
    proj.prevY = proj.y;
    proj.vx = nx * BOLT_SPEED;
    proj.vy = ny * BOLT_SPEED;
    proj.radius = isCrit ? 4.8 : 3.6;
    proj.damage = dmg;
    proj.isCrit = isCrit;
    proj.life = 1.25;
    proj.bouncesLeft = willBounce ? this.stats.bounceCount : 0;
    proj.hitIds.length = 0;
    proj.bounceDepth = 0;
    proj.sourceType = undefined;
    proj.pierceLeft = CORE_PHENOTYPE_MAP[this.phenotype].pierce;

    if (isCrit) {
      this.callbacks.onCrit?.();
    }
  }

  private updateTCells(dt: number): void {
    const count = this.stats.orbitingTCells;
    if (count <= 0) return;

    const frenzyMult =
      this.tCellFrenzyTimer > 0 && this.stats.perks.tCellFrenzy ? TCELL_FRENZY_SPEED_MULT : 1;
    this.tCellAngle =
      (this.tCellAngle + this.stats.tCellOrbitSpeed * frenzyMult * dt) % (Math.PI * 2);
    const orbitR = this.getTCellOrbitRadius();

    for (let c = 0; c < count; c++) {
      const ang = this.tCellAngle + (c * Math.PI * 2) / count;
      const tx = Math.cos(ang) * orbitR;
      const ty = Math.sin(ang) * orbitR;

      for (let i = this.pathogens.active.length - 1; i >= 0; i--) {
        if (i >= this.pathogens.active.length) {
          i = this.pathogens.active.length;
          continue;
        }
        const p = this.pathogens.active[i];
        if (!p) continue;
        const hitDist = p.radius + 9;
        const dx = p.x - tx;
        const dy = p.y - ty;
        if (dx * dx + dy * dy <= hitDist * hitDist) {
          if (p.type === 'superbug') {
            if (p.tCellCooldown <= 0) {
              const bossDmg = this.stats.cytotoxicity * 2.5 + p.hp * 0.025;
              p.tCellCooldown = 0.5;
              const bossDead = this.damagePathogen(
                i,
                bossDmg,
                false,
                tx,
                ty,
                '#7df9e8',
                false,
                false,
                'tCell',
                true,
              );
              if (bossDead && this.stats.perks.tCellFrenzy) {
                this.tCellFrenzyTimer = TCELL_FRENZY_DURATION;
              }
              this.spawnBurst(p.x, p.y, '#7df9e8', 5, 'spark');
              this.callbacks.onTCellSlice?.(true);
            }
          } else {
            const instaDmg = toNonNegFinite(p.hp);
            this.telemetry.damageDealt.tCell = addFiniteClamped(
              this.telemetry.damageDealt.tCell,
              instaDmg,
            );
            this.spawnBurst(p.x, p.y, '#7df9e8', 8, 'lysis');
            this.killPathogen(i, true, true);
            if (this.stats.perks.tCellFrenzy) {
              this.tCellFrenzyTimer = TCELL_FRENZY_DURATION;
            }
            this.callbacks.onTCellSlice?.(false);
          }
        }
      }
      for (let bi = this.blooms.length - 1; bi >= 0; bi--) {
        const b = this.blooms[bi];
        const hitR = b.radius + 11;
        const bdx = b.x - tx;
        const bdy = b.y - ty;
        if (bdx * bdx + bdy * bdy <= hitR * hitR) {
          this.collectBloomAtIndex(bi);
        }
      }
    }
  }

  public getTCellOrbitRadius(): number {
    return Math.max(76, Math.min(148, this.stats.detectionRange * 0.66));
  }

  public getLatchedPhageCount(): number {
    let count = 0;
    const list = this.pathogens.active;
    for (let i = 0; i < list.length; i++) {
      if (list[i].type === 'phage' && list[i].latched) count++;
    }
    return count;
  }

  public getWaveSpawnedCount(): number {
    return this.waveSpawnedCount;
  }

  private getNetZoneSlowAt(p: PathogenEntity): number {
    let slowMult = 1;
    for (let i = 0; i < this.netZones.length; i++) {
      const z = this.netZones[i];
      const reach = z.radius + p.radius;
      const dx = p.x - z.x;
      const dy = p.y - z.y;
      if (dx * dx + dy * dy <= reach * reach) {
        slowMult *= 1 - z.slowFactor;
      }
    }
    return slowMult;
  }

  private isPathogenSlowed(p: PathogenEntity): boolean {
    if (p.slowTimer > 0) return true;
    if (this.stats.mutagens.cryoSlowFactor > 0) {
      const r = this.stats.detectionRange;
      if (p.x * p.x + p.y * p.y <= r * r) return true;
    }
    if (this.netZones.length > 0 && this.getNetZoneSlowAt(p) < 1) return true;
    return false;
  }

  private startBossPhaseTelegraph(p: PathogenEntity): void {
    const kind: Exclude<BossPhaseKind, 'none'> = this.strain.environment.bossApexCombo
      ? 'apexCombo'
      : Math.floor(Math.max(10, this.wave) / 10) % 2 === 1
        ? 'viralShed'
        : 'carapaceHarden';
    p.bossPhaseTriggered = true;
    p.bossPhaseKind = kind;
    p.bossTelegraphTimer = BOSS_TELEGRAPH_DURATION;

    const ringColor = kind === 'carapaceHarden' ? '#f5c249' : '#ff4769';
    const label =
      kind === 'apexCombo'
        ? 'PHASE II · APEX'
        : kind === 'carapaceHarden'
          ? 'PHASE II · ARMOR'
          : 'PHASE II · SHED';
    const labelColor =
      kind === 'viralShed' ? '#ff785a' : kind === 'carapaceHarden' ? '#f5c249' : '#ff4769';

    this.spawnPulseRing(p.x, p.y, p.radius, p.radius + 54, ringColor, 3.2, 0.75);
    this.spawnFloatingText(p.x, p.y - p.radius - 12, label, labelColor, true);
    this.callbacks.onBossPhase?.(kind, this.wave);
  }

  private executeBossPhasePulse(p: PathogenEntity): void {
    const kind = p.bossPhaseKind ?? 'none';
    if (kind === 'carapaceHarden' || kind === 'apexCombo') {
      p.bossArmorTimer = BOSS_ARMOR_DURATION;
      this.spawnPulseRing(p.x, p.y, p.radius, p.radius + 64, '#f5c249', 3.4, 0.55);
      this.spawnFloatingText(p.x, p.y - p.radius - 10, 'ARMORED', '#f5c249', true);
    }
    if (kind === 'viralShed' || kind === 'apexCombo') {
      if (this.pendingBossShedCount < this.pendingBossSheds.length) {
        const slot = this.pendingBossSheds[this.pendingBossShedCount++];
        slot.x = p.x;
        slot.y = p.y;
        slot.bossRadius = p.radius;
        slot.count = kind === 'apexCombo' ? 6 : 4;
      }
      this.spawnPulseRing(p.x, p.y, p.radius, p.radius + 78, '#ff785a', 3.2, 0.55);
    }
  }

  private updatePathogens(dt: number): void {
    const enemySpeedMult =
      this.stats.perks.enemySpeedMult * this.stats.pressure.enemySpeedMult;
    for (let i = this.pathogens.active.length - 1; i >= 0; i--) {
      if (i >= this.pathogens.active.length) {
        i = this.pathogens.active.length;
        continue;
      }
      const p = this.pathogens.active[i];
      if (!p) continue;
      p.phase += dt * (p.type === 'virus' ? 14 : p.type === 'superbug' ? 4 : 7.5);
      if (p.hitFlash > 0) p.hitFlash = Math.max(0, p.hitFlash - dt * 6);
      if (p.tCellCooldown > 0) p.tCellCooldown = Math.max(0, p.tCellCooldown - dt);
      if (p.slowTimer > 0) p.slowTimer = Math.max(0, p.slowTimer - dt);

      // Boss Phase II timers & defensive fallback trigger
      if (p.type === 'superbug') {
        if ((p.bossArmorTimer ?? 0) > 0) {
          p.bossArmorTimer = Math.max(0, (p.bossArmorTimer ?? 0) - dt);
        }
        if ((p.bossTelegraphTimer ?? 0) > 0) {
          p.bossTelegraphTimer = Math.max(0, (p.bossTelegraphTimer ?? 0) - dt);
          if (p.bossTelegraphTimer === 0) {
            this.executeBossPhasePulse(p);
          }
        } else if (!p.bossPhaseTriggered && p.hp > 0 && p.hp <= p.maxHp * BOSS_PHASE_HP_RATIO) {
          this.startBossPhaseTelegraph(p);
        }
      }

      // Burn DoT (Fever Pulse)
      if (p.burnTimer > 0) {
        p.burnTimer = Math.max(0, p.burnTimer - dt);
        if (this.nextRandom() < dt * 4 && !this.reducedParticles) {
          this.spawnSingleParticle(
            p.x,
            p.y,
            (this.nextRandom() - 0.5) * 20,
            -18,
            2.2,
            0.35,
            '#ff8a5c',
            'ember',
          );
        }
        const kx = p.x;
        const ky = p.y;
        const burnDps = p.burnDps;
        const dead = this.damagePathogen(
          i,
          burnDps * dt,
          false,
          kx,
          ky,
          '#ff8a5c',
          true,
          false,
          'immuneResponse',
          true,
          true,
        );
        if (dead && this.stats.perks.pyrogenicLysis) {
          this.enqueueCascade(kx, ky, this.computePyrogenicCascadeDmg(burnDps), '#ff8a5c', '#ff9a62');
        }
        if (dead || this.pathogens.active[i] !== p) continue;
      }

      const dist = Math.hypot(p.x, p.y) || 0.001;
      const dirX = -p.x / dist;
      const dirY = -p.y / dist;
      p.angle = Math.atan2(dirY, dirX);

      // Damped knockback velocity
      p.knockVx *= Math.exp(-9 * dt);
      p.knockVy *= Math.exp(-9 * dt);

      let slowFactor = p.slowTimer > 0 ? 0.55 : 1;
      if (this.stats.mutagens.cryoSlowFactor > 0 && dist <= this.stats.detectionRange) {
        slowFactor *= 1 - this.stats.mutagens.cryoSlowFactor;
      }
      if (this.netZones.length > 0) {
        slowFactor *= this.getNetZoneSlowAt(p);
      }
      if (p.type === 'superbug' && (p.bossTelegraphTimer ?? 0) > 0) {
        slowFactor *= 0.35;
      }
      const contactDist = CORE_RADIUS + p.radius;

      // Parasitic Phage latching strictly inside Detection Perimeter firing range
      if (p.type === 'phage') {
        const latchDist = Math.max(contactDist + 6, this.stats.detectionRange - 6);
        const canLatch = this.stats.detectionRange > contactDist + 4;
        const knockSpeedSq = p.knockVx * p.knockVx + p.knockVy * p.knockVy;
        if (canLatch) {
          if (!p.latched && dist <= latchDist && knockSpeedSq < PHAGE_UNLATCH_KNOCK_SPEED_SQ) {
            p.latched = true;
          } else if (
            p.latched &&
            (knockSpeedSq >= PHAGE_UNLATCH_KNOCK_SPEED_SQ || dist > this.stats.detectionRange + 2)
          ) {
            p.latched = false;
          }
        } else {
          p.latched = false;
        }
      }

      if (p.type === 'phage' && p.latched) {
        p.vx = 0;
        p.vy = 0;
        if (this.shield > 0 && this.mitosisInvulnTimer <= 0) {
          const baseDrain = Math.max(p.damage * 0.65, this.maxShield * 0.04);
          const drainPerSec = baseDrain * Math.max(0, 1 - this.stats.memory.phageResist);
          const drained = Math.min(this.shield, drainPerSec * dt);
          if (drained > 0) {
            this.shield = Math.max(0, this.shield - drained);
            this.shieldHitFlash = Math.max(this.shieldHitFlash, 0.35);
            this.telemetry.damageTakenByPathogen.phage = addFiniteClamped(
              this.telemetry.damageTakenByPathogen.phage,
              drained,
            );
          }
        }
      } else if (p.type === 'amoeba' && dist <= AMOEBA_HALT_DIST) {
        // Hold at mid-range and lob acid vesicles
        p.vx = 0;
        p.vy = 0;
        p.attackTimer -= dt;
        if (p.attackTimer <= 0) {
          p.attackTimer = PATHOGEN_CONFIGS.amoeba.attackCooldown;
          this.fireAcidVesicle(p);
        }
      } else if (dist > contactDist) {
        p.vx = dirX * p.speed * slowFactor * enemySpeedMult;
        p.vy = dirY * p.speed * slowFactor * enemySpeedMult;
      } else {
        // Contact with Immune Core membrane
        p.vx = 0;
        p.vy = 0;
        const pushDist = contactDist;
        p.x = -dirX * pushDist;
        p.y = -dirY * pushDist;
        p.attackTimer -= dt;
        if (p.attackTimer <= 0) {
          p.attackTimer = PATHOGEN_CONFIGS[p.type].attackCooldown;
          const dmgResult = this.applyCoreDamage(p.damage, p.type);
          if (dmgResult !== 'ok') return;

          // Antigen Spikes contact reflection
          if (this.unlockedTraits.antigenSpikes && this.stats.antigenSpikes > 0) {
            const mult = p.type === 'superbug' ? 0.5 : 1;
            const reflectDmg = p.maxHp * (this.stats.antigenSpikes / 100) * mult;
            const attackerId = p.id;
            const ax = p.x;
            const ay = p.y;
            this.damagePathogen(
              i,
              reflectDmg,
              false,
              ax,
              ay,
              '#7df9e8',
              false,
              true,
              'antigenSpikes',
            );
            if (this.ended) return;
            if (this.stats.perks.spikeFeedback) {
              this.enqueueSpikeArc(
                ax,
                ay,
                attackerId,
                Math.max(reflectDmg * 0.55, this.stats.cytotoxicity * 1.5),
              );
            }
            if (!this.pathogens.active[i] || this.pathogens.active[i].id !== p.id) {
              continue;
            }
          }
        }
      }

      p.x += (p.vx + p.knockVx) * dt;
      p.y += (p.vy + p.knockVy) * dt;

      // Prevent crossing past core membrane
      const postDist = Math.hypot(p.x, p.y) || 0.001;
      if (postDist < contactDist) {
        p.x = (p.x / postDist) * contactDist;
        p.y = (p.y / postDist) * contactDist;
      }
      // Soft outer clamp so knockback can't push infinitely offscreen
      const maxDist = this.spawnRadius + 40;
      if (postDist > maxDist) {
        p.x = (p.x / postDist) * maxDist;
        p.y = (p.y / postDist) * maxDist;
      }
    }
  }

  private fireAcidVesicle(source: PathogenEntity): void {
    const proj = this.projectiles.acquire();
    if (!proj) return;
    const dist = Math.hypot(source.x, source.y) || 1;
    const nx = -source.x / dist;
    const ny = -source.y / dist;
    proj.fromEnemy = true;
    proj.x = source.x + nx * source.radius;
    proj.y = source.y + ny * source.radius;
    proj.prevX = proj.x;
    proj.prevY = proj.y;
    proj.vx = nx * ACID_SPEED;
    proj.vy = ny * ACID_SPEED;
    proj.radius = 4.6;
    proj.damage = source.damage;
    proj.isCrit = false;
    proj.life = 3.2;
    proj.bouncesLeft = 0;
    proj.hitIds.length = 0;
    proj.bounceDepth = 0;
    proj.sourceType = source.type;
  }

  private updateProjectiles(dt: number): void {
    for (let i = this.projectiles.active.length - 1; i >= 0; i--) {
      if (i >= this.projectiles.active.length) {
        i = this.projectiles.active.length;
        continue;
      }
      const pr = this.projectiles.active[i];
      if (!pr) continue;
      pr.prevX = pr.x;
      pr.prevY = pr.y;
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      pr.life -= dt;

      if (pr.life <= 0 || pr.x * pr.x + pr.y * pr.y > (this.spawnRadius + 60) ** 2) {
        this.projectiles.releaseAt(i);
        continue;
      }

      if (pr.fromEnemy) {
        const hitR = CORE_RADIUS + pr.radius;
        if (pr.x * pr.x + pr.y * pr.y <= hitR * hitR) {
          const hitX = pr.x;
          const hitY = pr.y;
          const dmgResult = this.applyCoreDamage(pr.damage, pr.sourceType ?? 'amoeba');
          this.spawnBurst(hitX, hitY, '#a3f745', 5, 'spark');
          if (dmgResult !== 'ok') return;
          if (i < this.projectiles.active.length && this.projectiles.active[i] === pr) {
            this.projectiles.releaseAt(i);
          }
        }
        continue;
      }

      // Friendly antibody segment-vs-circle hit test
      let hitIndex = -1;
      for (let j = 0; j < this.pathogens.active.length; j++) {
        const p = this.pathogens.active[j];
        if (!p || pr.hitIds.includes(p.id)) continue;
        const hitR = p.radius + pr.radius;
        if (segmentCircleHit(pr.prevX, pr.prevY, pr.x, pr.y, p.x, p.y, hitR)) {
          hitIndex = j;
          break;
        }
      }

      if (hitIndex === -1) continue;

      const hit = this.pathogens.active[hitIndex];
      const hitX = hit.x;
      const hitY = hit.y;
      const hitId = hit.id;
      const isBounced = (pr.bounceDepth ?? 0) > 0;
      const cryoTriggered = pr.isCrit && this.stats.perks.cryoShatter && this.isPathogenSlowed(hit);
      const hitDamage = cryoTriggered ? pr.damage * 1.45 : pr.damage;

      // Apply knockback on non-boss (also unlatches Parasitic Phage)
      if (
        this.unlockedTraits.knockback &&
        hit.type !== 'superbug' &&
        this.nextRandom() * 100 < this.stats.knockbackChance
      ) {
        const dist = Math.hypot(hit.x, hit.y) || 1;
        hit.knockVx += (hit.x / dist) * this.stats.knockbackForce;
        hit.knockVy += (hit.y / dist) * this.stats.knockbackForce;
        if (hit.type === 'phage' && hit.latched) {
          hit.latched = false;
        }
      }

      // Apply Phagocytosis lifesteal (overfill charges shield when Phagocytic Overfill equipped)
      if (this.unlockedTraits.phagocytosis && this.stats.phagocytosis > 0) {
        const heal = hitDamage * (this.stats.phagocytosis / 100);
        if (heal > 0 && (this.integrity < this.stats.maxIntegrity || this.overfillShieldMax > 0)) {
          this.applyHealWithOverfill(heal);
          if (!this.reducedParticles && this.nextRandom() < 0.35) {
            this.spawnSingleParticle(
              hitX,
              hitY,
              -hitX * 0.9,
              -hitY * 0.9,
              2.4,
              0.32,
              '#5ee6a8',
              'heal',
            );
          }
        }
      }

      const dmgSource: DamageSource = isBounced ? 'chainBind' : pr.isCrit ? 'crit' : 'antibody';
      const killed = this.damagePathogen(
        hitIndex,
        hitDamage,
        pr.isCrit,
        hitX,
        hitY,
        pr.isCrit ? '#f5c249' : '#7df9e8',
        false,
        true,
        dmgSource,
      );
      if (this.ended) return;

      // Cryo-Shatter AoE around crit hit on slowed target
      if (cryoTriggered) {
        const shatterDmg = hitDamage * 0.35;
        this.spawnPulseRing(hitX, hitY, 4, CRYO_SHATTER_RADIUS, '#6ee7ff', 2.2, 0.34);
        this.spawnBurst(hitX, hitY, '#6ee7ff', this.reducedParticles ? 4 : 7, 'spark');
        for (let j = this.pathogens.active.length - 1; j >= 0; j--) {
          if (j >= this.pathogens.active.length) {
            j = this.pathogens.active.length;
            continue;
          }
          const other = this.pathogens.active[j];
          if (!other || other.id === hitId) continue;
          const dx = other.x - hitX;
          const dy = other.y - hitY;
          const reach = CRYO_SHATTER_RADIUS + other.radius;
          if (dx * dx + dy * dy <= reach * reach) {
            this.damagePathogen(j, shatterDmg, false, other.x, other.y, '#6ee7ff', false, false, 'crit');
          }
        }
      }

      // NK Cell pierce: keep flying straight through target before consuming bounces/releasing
      if ((pr.pierceLeft ?? 0) > 0) {
        pr.hitIds.push(hitId);
        pr.pierceLeft = (pr.pierceLeft ?? 1) - 1;
        continue;
      }

      // Chain-Bind bounce logic (+ Chain Vampirism heal & audio hop callback)
      if (pr.bouncesLeft > 0) {
        pr.hitIds.push(hitId);
        const next = this.findNearestUnhit(hitX, hitY, 72, pr.hitIds);
        if (next) {
          this.beams.push({
            x1: hitX,
            y1: hitY,
            x2: next.x,
            y2: next.y,
            life: 0.16,
            maxLife: 0.16,
            color: '#7df9e8',
            width: 2.1,
          });
          const ndx = next.x - hitX;
          const ndy = next.y - hitY;
          const nd = Math.hypot(ndx, ndy) || 1;
          pr.x = hitX;
          pr.y = hitY;
          pr.prevX = hitX;
          pr.prevY = hitY;
          pr.vx = (ndx / nd) * BOLT_SPEED * 1.15;
          pr.vy = (ndy / nd) * BOLT_SPEED * 1.15;
          pr.bouncesLeft--;
          pr.bounceDepth = (pr.bounceDepth ?? 0) + 1;
          pr.life = 0.6;
          if (!killed) {
            pr.damage *= 0.9;
          }
          if (
            this.stats.perks.chainVampirism &&
            (this.integrity < this.stats.maxIntegrity || this.overfillShieldMax > 0)
          ) {
            const vampHeal = Math.max(1, this.stats.maxIntegrity * 0.012);
            this.applyHealWithOverfill(vampHeal);
            if (!this.reducedParticles) {
              this.spawnSingleParticle(
                hitX,
                hitY,
                -hitX * 0.85,
                -hitY * 0.85,
                2.5,
                0.34,
                '#5ee6a8',
                'heal',
              );
            }
          }
          this.callbacks.onChainBounce?.(pr.bounceDepth);
          continue;
        }
      }

      if (i < this.projectiles.active.length && this.projectiles.active[i] === pr) {
        this.projectiles.releaseAt(i);
      }
    }
  }

  private findNearestUnhit(
    x: number,
    y: number,
    maxRange: number,
    hitIds: number[],
  ): PathogenEntity | null {
    let best: PathogenEntity | null = null;
    let bestD2 = maxRange * maxRange;
    for (let i = 0; i < this.pathogens.active.length; i++) {
      const p = this.pathogens.active[i];
      if (!p || hitIds.includes(p.id)) continue;
      const dx = p.x - x;
      const dy = p.y - y;
      const d2 = dx * dx + dy * dy;
      if (d2 <= bestD2) {
        bestD2 = d2;
        best = p;
      }
    }
    return best;
  }

  private computePyrogenicCascadeDmg(burnDps: number): number {
    return (
      Math.max(this.stats.cytotoxicity * 2.4, burnDps * 1.2) *
      Math.max(0.35, this.stats.mutagens.lysisCascadePct)
    );
  }

  private enqueueCascade(
    x: number,
    y: number,
    damage: number,
    ringColor: string,
    sparkColor: string,
  ): void {
    if (damage <= 0 || this.pendingCascadeCount >= this.pendingCascades.length) return;
    const slot = this.pendingCascades[this.pendingCascadeCount++];
    slot.x = x;
    slot.y = y;
    slot.damage = damage;
    slot.ringColor = ringColor;
    slot.sparkColor = sparkColor;
  }

  private enqueueSpikeArc(x: number, y: number, excludeId: number, damage: number): void {
    if (damage <= 0 || this.pendingSpikeArcCount >= this.pendingSpikeArcs.length) return;
    const slot = this.pendingSpikeArcs[this.pendingSpikeArcCount++];
    slot.x = x;
    slot.y = y;
    slot.excludeId = excludeId;
    slot.damage = damage;
  }

  private detonateLysisCascade(
    kx: number,
    ky: number,
    burstDmg: number,
    ringColor: string,
    sparkColor: string,
  ): void {
    if (burstDmg <= 0) return;
    this.spawnPulseRing(kx, ky, 6, LYSIS_CASCADE_RADIUS, ringColor, 2.4, 0.38);
    this.spawnBurst(kx, ky, sparkColor, this.reducedParticles ? 4 : 8, 'spark');
    let targetsHit = 0;
    let killsInBurst = 0;
    for (let j = this.pathogens.active.length - 1; j >= 0; j--) {
      if (j >= this.pathogens.active.length) {
        j = this.pathogens.active.length;
        continue;
      }
      const other = this.pathogens.active[j];
      if (!other) continue;
      const dx = other.x - kx;
      const dy = other.y - ky;
      const reach = LYSIS_CASCADE_RADIUS + other.radius;
      if (dx * dx + dy * dy <= reach * reach) {
        targetsHit++;
        const killedOther = this.damagePathogen(
          j,
          burstDmg,
          false,
          other.x,
          other.y,
          sparkColor,
          false,
          false,
          'lysisCascade',
        );
        if (killedOther) killsInBurst++;
      }
    }
    if (targetsHit > 0) {
      this.callbacks.onLysisCascade?.(targetsHit, killsInBurst);
    }
  }

  private drainPendingCascades(): void {
    if (this.pendingCascadeCount === 0) return;
    const count = this.pendingCascadeCount;
    this.pendingCascadeCount = 0;
    for (let i = 0; i < count; i++) {
      if (this.ended) return;
      const c = this.pendingCascades[i];
      this.detonateLysisCascade(c.x, c.y, c.damage, c.ringColor, c.sparkColor);
    }
  }

  private drainPendingSpikeArcs(): void {
    if (this.pendingSpikeArcCount === 0) return;
    const count = this.pendingSpikeArcCount;
    this.pendingSpikeArcCount = 0;
    const maxRangeSq = SPIKE_FEEDBACK_RANGE * SPIKE_FEEDBACK_RANGE;

    for (let a = 0; a < count; a++) {
      if (this.ended) return;
      const arc = this.pendingSpikeArcs[a];
      let firstId = -1;
      let firstD2 = maxRangeSq;
      let secondId = -1;
      let secondD2 = maxRangeSq;
      let firstX = 0;
      let firstY = 0;
      let secondX = 0;
      let secondY = 0;

      for (let i = 0; i < this.pathogens.active.length; i++) {
        const p = this.pathogens.active[i];
        if (!p || p.id === arc.excludeId) continue;
        const dx = p.x - arc.x;
        const dy = p.y - arc.y;
        const d2 = dx * dx + dy * dy;
        if (d2 > maxRangeSq) continue;
        if (d2 < firstD2) {
          secondId = firstId;
          secondD2 = firstD2;
          secondX = firstX;
          secondY = firstY;
          firstId = p.id;
          firstD2 = d2;
          firstX = p.x;
          firstY = p.y;
        } else if (d2 < secondD2) {
          secondId = p.id;
          secondD2 = d2;
          secondX = p.x;
          secondY = p.y;
        }
      }

      if (firstId !== -1) {
        this.beams.push({
          x1: arc.x,
          y1: arc.y,
          x2: firstX,
          y2: firstY,
          life: 0.2,
          maxLife: 0.2,
          color: '#7df9e8',
          width: 2.0,
        });
        const idx1 = this.pathogens.active.findIndex((p) => p.id === firstId);
        if (idx1 >= 0) {
          this.damagePathogen(idx1, arc.damage, false, firstX, firstY, '#7df9e8', false, false, 'antigenSpikes');
        }
      }
      if (secondId !== -1) {
        this.beams.push({
          x1: firstId !== -1 ? firstX : arc.x,
          y1: firstId !== -1 ? firstY : arc.y,
          x2: secondX,
          y2: secondY,
          life: 0.2,
          maxLife: 0.2,
          color: '#7df9e8',
          width: 1.8,
        });
        const idx2 = this.pathogens.active.findIndex((p) => p.id === secondId);
        if (idx2 >= 0) {
          this.damagePathogen(
            idx2,
            arc.damage,
            false,
            secondX,
            secondY,
            '#7df9e8',
            false,
            false,
            'antigenSpikes',
          );
        }
      }
    }
  }

  private flushPendingSplits(): void {
    if (this.pendingSplitCount === 0) return;
    const count = this.pendingSplitCount;
    this.pendingSplitCount = 0;
    const daughterEnvMult = this.strain.environment.daughterSpeedMult ?? 1;

    for (let i = 0; i < count; i++) {
      const s = this.pendingSplits[i];
      const dist = Math.hypot(s.x, s.y);
      const ux = dist > 0.001 ? s.x / dist : 1;
      const uy = dist > 0.001 ? s.y / dist : 0;
      const tx = -uy;
      const ty = ux;
      const offset = Math.max(7, s.parentRadius * 0.72);
      const dRadius = Math.max(6.5, s.parentRadius * 0.65);
      const baseParentSpeed = s.parentSpeed > 0 ? s.parentSpeed : PATHOGEN_CONFIGS.coccus.speed;
      const maxDist = this.spawnRadius + 40;
      const minDist = CORE_RADIUS + dRadius;

      this.spawnPulseRing(s.x, s.y, 4, 24, '#f5c249', 1.8, 0.28);
      this.spawnBurst(s.x, s.y, '#f5c249', this.reducedParticles ? 3 : 6, 'spark');

      const splitCount = Math.max(2, this.stats.pressure.coccusSplitCount);
      for (let side = 0; side < splitCount; side++) {
        const d = this.pathogens.acquire();
        if (!d) return;
        const spreadIdx = splitCount === 2 ? (side === 0 ? -1 : 1) : side - 1;
        const fanAngle = spreadIdx * (splitCount === 2 ? 0 : Math.PI * 0.34);
        const cosF = Math.cos(fanAngle);
        const sinF = Math.sin(fanAngle);
        const dirX = splitCount === 2 ? tx * spreadIdx : tx * cosF + ux * sinF;
        const dirY = splitCount === 2 ? ty * spreadIdx : ty * cosF + uy * sinF;
        let dx = s.x + dirX * offset;
        let dy = s.y + dirY * offset;
        const dDist = Math.hypot(dx, dy) || 0.001;
        if (dDist < minDist) {
          dx = (dx / dDist) * minDist;
          dy = (dy / dDist) * minDist;
        } else if (dDist > maxDist) {
          dx = (dx / dDist) * maxDist;
          dy = (dy / dDist) * maxDist;
        }

        d.id = this.nextEntityId++;
        d.type = 'coccus';
        d.isDaughter = true;
        d.x = dx;
        d.y = dy;
        d.vx = 0;
        d.vy = 0;
        d.knockVx = dirX * 32;
        d.knockVy = dirY * 32;
        d.radius = dRadius;
        d.maxHp = Math.max(1, s.parentMaxHp * 0.36);
        d.hp = d.maxHp;
        d.damage = Math.max(0.5, s.parentDamage * 0.65);
        d.speed = baseParentSpeed * 1.45 * daughterEnvMult;
        d.atpReward = s.parentAtpReward * 0.25;
        d.dnaReward = s.parentDnaReward * 0.2;
        d.angle = Math.atan2(-dy, -dx);
        d.phase = this.nextRandom() * Math.PI * 2;
        d.attackTimer = 0.45;
        d.hitFlash = 0;
        d.burnTimer = 0;
        d.burnDps = 0;
        d.slowTimer = 0;
        d.tCellCooldown = 0;
        d.auraDr = 0;
        d.latched = false;
        d.bossPhaseTriggered = false;
        d.bossTelegraphTimer = 0;
        d.bossArmorTimer = 0;
        d.bossPhaseKind = 'none';
        this.recordPathogenSighting('coccus', this.wave);
      }
    }
  }

  private flushPendingBossSheds(): void {
    if (this.pendingBossShedCount === 0) return;
    const count = this.pendingBossShedCount;
    this.pendingBossShedCount = 0;
    const cfg = PATHOGEN_CONFIGS.virus;
    const baseHp = getWaveBaseHp(this.wave, this.strain);
    const baseDmg = getWaveBaseDmg(this.wave, this.strain);
    const baseAtp = getWaveBaseAtpPerKill(this.wave, this.strain);
    const baseDna = getWaveBaseDnaPerKill(this.wave, this.strain);
    const speedEnvMult = this.strain.environment.speedMultByType?.virus ?? 1;
    const minDist = CORE_RADIUS + cfg.radius;
    const maxDist = this.spawnRadius + 40;

    for (let sIdx = 0; sIdx < count; sIdx++) {
      const shed = this.pendingBossSheds[sIdx];
      for (let k = 0; k < shed.count; k++) {
        const v = this.pathogens.acquire();
        if (!v) return;
        const ang = (k / shed.count) * Math.PI * 2 + this.nextRandom() * 0.2;
        let vx = shed.x + Math.cos(ang) * (shed.bossRadius + 10);
        let vy = shed.y + Math.sin(ang) * (shed.bossRadius + 10);
        const d = Math.hypot(vx, vy) || 0.001;
        if (d < minDist) {
          vx = (vx / d) * minDist;
          vy = (vy / d) * minDist;
        } else if (d > maxDist) {
          vx = (vx / d) * maxDist;
          vy = (vy / d) * maxDist;
        }

        v.id = this.nextEntityId++;
        v.type = 'virus';
        v.x = vx;
        v.y = vy;
        v.vx = 0;
        v.vy = 0;
        v.knockVx = Math.cos(ang) * 45;
        v.knockVy = Math.sin(ang) * 45;
        v.radius = cfg.radius;
        v.maxHp = Math.max(1, baseHp * cfg.hpMult * 0.75);
        v.hp = v.maxHp;
        v.damage = Math.max(0.5, baseDmg * cfg.dmgMult * this.stats.perks.enemyDamageMult);
        v.speed = cfg.speed * 1.25 * speedEnvMult;
        v.atpReward = baseAtp * cfg.atpMult * 0.35;
        v.dnaReward = baseDna * cfg.dnaMult * 0.35;
        v.angle = Math.atan2(-vy, -vx);
        v.phase = this.nextRandom() * Math.PI * 2;
        v.attackTimer = 0.45;
        v.hitFlash = 0;
        v.burnTimer = 0;
        v.burnDps = 0;
        v.slowTimer = 0;
        v.tCellCooldown = 0;
        v.isDaughter = false;
        v.auraDr = 0;
        v.latched = false;
        v.bossPhaseTriggered = false;
        v.bossTelegraphTimer = 0;
        v.bossArmorTimer = 0;
        v.bossPhaseKind = 'none';
        this.recordPathogenSighting('virus', this.wave);
      }
    }
  }

  public damagePathogen(
    index: number,
    amount: number,
    isCrit: boolean,
    fxX: number,
    fxY: number,
    color: string,
    silentText = false,
    allowCascade = true,
    source?: DamageSource,
    suppressSplit = false,
    isFeverBurn = false,
  ): boolean {
    const p = this.pathogens.active[index];
    if (!p || amount <= 0 || !Number.isFinite(amount)) return false;

    const resolvedSource: DamageSource = source ?? (isCrit ? 'crit' : 'antibody');
    const mem = this.stats.memory;
    const speciesMult =
      p.type === 'virus'
        ? mem.virusDmgMult
        : p.type === 'spore'
          ? mem.sporeDmgMult
          : p.type === 'superbug'
            ? mem.superbugDmgMult
            : 1;
    const phenoBypass = CORE_PHENOTYPE_MAP[this.phenotype].armorBypass;
    const rawAuraDr = p.auraDr ?? 0;
    const effAuraDr =
      rawAuraDr * Math.max(0, 1 - mem.biofilmPenetration) * Math.max(0, 1 - phenoBypass);
    const rawBossDr = p.type === 'superbug' && (p.bossArmorTimer ?? 0) > 0 ? BOSS_ARMOR_DR : 0;
    const effBossDr = rawBossDr * Math.max(0, 1 - phenoBypass);
    const effectiveAmount = amount * speciesMult * (1 - effAuraDr) * (1 - effBossDr);
    if (effectiveAmount <= 0) return false;

    const prevHp = Math.max(0, p.hp);
    const recordedDmg = Math.min(prevHp, effectiveAmount);

    this.damageDepth++;
    try {
      p.hp -= effectiveAmount;
      p.hitFlash = 1;
      this.dmgWindowAccum = addFiniteClamped(this.dmgWindowAccum, effectiveAmount);
      this.telemetry.damageDealt[resolvedSource] = addFiniteClamped(
        this.telemetry.damageDealt[resolvedSource],
        recordedDmg,
      );

      if (this.showFloatingNumbers && !silentText) {
        this.spawnFloatingText(
          fxX + (this.nextRandom() - 0.5) * 10,
          fxY - p.radius - 2,
          isCrit ? `${formatCompactDmg(effectiveAmount)}!` : formatCompactDmg(effectiveAmount),
          isCrit ? '#f5c249' : color,
          isCrit,
        );
      }

      if (
        p.hp > 0 &&
        p.type === 'superbug' &&
        !p.bossPhaseTriggered &&
        p.hp <= p.maxHp * BOSS_PHASE_HP_RATIO
      ) {
        this.startBossPhaseTelegraph(p);
      }

      if (p.hp <= 0) {
        const cascadePct = isCrit && allowCascade ? this.stats.mutagens.lysisCascadePct : 0;
        const kx = p.x;
        const ky = p.y;
        const burstDmg = cascadePct > 0 ? effectiveAmount * cascadePct : 0;
        const shouldSuppressSplit = isCrit || suppressSplit || isFeverBurn;

        // Catalytic Pulse: crit kills shave active Response cooldowns (capped per second)
        if (
          isCrit &&
          this.stats.mutagens.catalyticCdShaveSec > 0 &&
          this.catalyticShaveUsedThisSec < CATALYTIC_SHAVE_CAP_PER_SEC
        ) {
          const shave = Math.min(
            this.stats.mutagens.catalyticCdShaveSec,
            CATALYTIC_SHAVE_CAP_PER_SEC - this.catalyticShaveUsedThisSec,
          );
          this.catalyticShaveUsedThisSec += shave;
          const rids: ResponseId[] = ['feverPulse', 'cytokineStorm', 'adrenalineSurge'];
          for (const rid of rids) {
            if ((this.responseLevels[rid] ?? 0) > 0 && (this.responseCooldowns[rid] ?? 0) > 0) {
              this.responseCooldowns[rid] = Math.max(0, this.responseCooldowns[rid] - shave);
            }
          }
        }

        this.killPathogen(index, false, shouldSuppressSplit);

        if (burstDmg > 0) {
          this.detonateLysisCascade(kx, ky, burstDmg, '#5cb8ff', '#7bd0ff');
        }
        return true;
      }
      return false;
    } finally {
      this.damageDepth--;
      if (!this.inStep && this.damageDepth === 0 && !this.ended && this.pendingSplitCount > 0) {
        this.flushPendingSplits();
      }
    }
  }

  private recordPathogenSighting(type: PathogenType, wave: number): void {
    const existing = this.firstSeenWaveThisRun[type];
    if (existing === undefined || wave < existing) {
      this.firstSeenWaveThisRun[type] = wave;
    }
  }

  public flushCodexUpdates(target: Partial<Record<PathogenType, PathogenCodexEntry>>): boolean {
    let changed = false;
    for (const type of PATHOGEN_TYPES) {
      const seenWave = this.firstSeenWaveThisRun[type];
      const totalKills = this.telemetry.killsByPathogen[type] ?? 0;
      const prevSynced = this.codexSyncedKills[type] ?? 0;
      const deltaKills = Math.max(0, totalKills - prevSynced);

      if (seenWave === undefined && deltaKills === 0) continue;

      const existing = target[type];
      if (!existing) {
        target[type] = {
          discovered: true,
          kills: Math.min(CODEX_MAX_KILLS, deltaKills),
          firstSeenWave: seenWave ?? this.wave,
        };
        changed = true;
      } else {
        if (!existing.discovered) {
          existing.discovered = true;
          changed = true;
        }
        if (deltaKills > 0) {
          existing.kills = Math.min(CODEX_MAX_KILLS, existing.kills + deltaKills);
          changed = true;
        }
        if (
          seenWave !== undefined &&
          seenWave > 0 &&
          (existing.firstSeenWave === 0 || seenWave < existing.firstSeenWave)
        ) {
          existing.firstSeenWave = seenWave;
          changed = true;
        }
      }
      this.codexSyncedKills[type] = totalKills;
    }
    return changed;
  }

  public getRunCodexDiscoveries(): Partial<Record<PathogenType, number>> {
    return { ...this.firstSeenWaveThisRun };
  }

  private killPathogen(index: number, byTCell: boolean, suppressSplit = false): void {
    const p = this.pathogens.active[index];
    if (!p) return;

    const type = p.type;
    const isBoss = type === 'superbug';
    const resourceMult = this.stats.mutagens.killResourceMult;
    const speciesDnaMult = type === 'bacillus' ? this.stats.memory.bacillusDnaMult : 1;
    const atpGain =
      p.atpReward *
      (1 + this.stats.atpPerKillBonus / 100) *
      resourceMult *
      this.stats.perks.atpMult;
    const dnaGain =
      p.dnaReward *
      (1 + this.stats.dnaPerKillBonus / 100) *
      this.stats.globalDnaMult *
      resourceMult *
      speciesDnaMult;

    this.atp = addFiniteClamped(this.atp, atpGain);
    this.atpEarned = addFiniteClamped(this.atpEarned, atpGain);
    this.dnaEarned = addFiniteClamped(this.dnaEarned, dnaGain);
    let plasmidGain = 0;
    if (isBoss) {
      this.dnaFromBosses = addFiniteClamped(this.dnaFromBosses, dnaGain);
      this.bossKills++;
      const basePlasmids = getBossPlasmidReward(this.wave, this.strain.id);
      plasmidGain =
        basePlasmids > 0
          ? Math.max(1, Math.round(basePlasmids * this.stats.pressure.plasmidMult))
          : 0;
      if (
        this.stats.memory.superbugBonusPlasmidChance > 0 &&
        this.nextRandom() < this.stats.memory.superbugBonusPlasmidChance
      ) {
        plasmidGain += 1;
      }
      this.plasmidsFromBosses = addFiniteClamped(this.plasmidsFromBosses, plasmidGain);
      this.screenShake = Math.max(this.screenShake, 7);
    } else {
      this.dnaFromKills = addFiniteClamped(this.dnaFromKills, dnaGain);
    }
    this.kills++;
    this.telemetry.killsByPathogen[type] = (this.telemetry.killsByPathogen[type] ?? 0) + 1;
    this.recordPathogenSighting(type, this.wave);

    // Enqueue Mitotic Coccus split if non-daughter and not suppressed (including Immune Memory chance)
    const memorySuppressed =
      this.stats.memory.coccusFissionSuppressChance > 0 &&
      this.nextRandom() < this.stats.memory.coccusFissionSuppressChance;
    if (
      type === 'coccus' &&
      !p.isDaughter &&
      !byTCell &&
      !suppressSplit &&
      !memorySuppressed &&
      this.pendingSplitCount < this.pendingSplits.length
    ) {
      const slot = this.pendingSplits[this.pendingSplitCount++];
      slot.x = p.x;
      slot.y = p.y;
      slot.parentRadius = p.radius;
      slot.parentMaxHp = p.maxHp;
      slot.parentDamage = p.damage;
      slot.parentSpeed = p.speed;
      slot.parentAtpReward = p.atpReward;
      slot.parentDnaReward = p.dnaReward;
    }

    // Bacteriophage Hijack mutagen: spawn homing hunter drone on non-boss kill
    if (
      !isBoss &&
      this.stats.mutagens.phageHijackChance > 0 &&
      this.hijackedDrones.length < HIJACKED_DRONE_MAX &&
      this.nextRandom() < this.stats.mutagens.phageHijackChance
    ) {
      this.hijackedDrones.push({
        id: this.nextDroneId++,
        x: p.x,
        y: p.y,
        vx: 0,
        vy: 0,
        damage: this.stats.cytotoxicity * this.stats.mutagens.phageHijackDmgMult,
        life: HIJACKED_DRONE_LIFE,
        maxLife: HIJACKED_DRONE_LIFE,
        targetId: -1,
      });
    }

    const burstColor = getPathogenBurstColor(type);
    const count = this.reducedParticles ? (isBoss ? 10 : 4) : isBoss ? 26 : 9;
    this.spawnBurst(p.x, p.y, burstColor, count, 'lysis');
    if (isBoss) {
      this.spawnPulseRing(p.x, p.y, p.radius, p.radius + 90, '#ff4769', 3.5, 0.6);
      this.spawnFloatingText(p.x, p.y - 12, `+${Math.round(dnaGain)} 🧬`, '#5ee6a8', true);
      if (plasmidGain > 0) {
        this.spawnFloatingText(p.x, p.y - 26, `+${plasmidGain} 🧪`, '#6ce5ff', true);
        this.callbacks.onBossPlasmidDrop?.(plasmidGain);
      }
    } else if (byTCell && this.showFloatingNumbers) {
      this.spawnFloatingText(p.x, p.y - 8, 'LYSED', '#7df9e8', false);
    }

    this.pathogens.releaseAt(index);
    if (type === 'biofilm') {
      this.updateBiofilmAuras();
    }
    this.callbacks.onKill?.(type, isBoss);
  }

  public applyCoreDamage(
    rawDamage: number,
    sourceType: PathogenType = 'bacillus',
  ): 'ok' | 'mitosis' | 'ended' {
    if (this.ended) return 'ended';
    if (this.mitosisInvulnTimer > 0) return 'ok';
    const adjustedRaw =
      sourceType === 'amoeba' && this.stats.memory.amoebaDmgReduction > 0
        ? rawDamage * Math.max(0, 1 - this.stats.memory.amoebaDmgReduction)
        : rawDamage;
    const afterPercent = adjustedRaw * (1 - this.stats.lipidBarrier / 100);
    const mitigated = toNonNegFinite(
      Math.max(adjustedRaw * 0.08, afterPercent - this.stats.thickenedWall),
    );
    this.telemetry.damageTakenByPathogen[sourceType] = addFiniteClamped(
      this.telemetry.damageTakenByPathogen[sourceType],
      mitigated,
    );
    let finalDmg = mitigated;

    // Symbiotic Shield absorbs incoming damage before Membrane Integrity
    if (this.shield > 0) {
      const absorbed = Math.min(this.shield, finalDmg);
      this.shield = Math.max(0, this.shield - absorbed);
      finalDmg -= absorbed;
      this.shieldHitFlash = 1;
      if (finalDmg <= 0) {
        this.screenShake = Math.max(this.screenShake, Math.min(3, absorbed * 0.08 + 0.8));
        this.callbacks.onCoreHit?.(absorbed);
        return 'ok';
      }
    }

    this.integrity = Math.max(0, this.integrity - finalDmg);
    this.coreHitFlash = 1;
    this.screenShake = Math.max(this.screenShake, Math.min(5, finalDmg * 0.15 + 1.5));
    this.callbacks.onCoreHit?.(finalDmg);

    if (this.integrity <= 0) {
      if (!this.mitosisUsed && this.stats.mutagens.mitosisRevivePct > 0) {
        this.triggerCellularMitosis();
        return 'mitosis';
      }
      this.causeOfBreach = {
        pathogenType: sourceType,
        fatalDamage: toNonNegFinite(finalDmg),
        wave: this.wave,
      };
      this.endRun();
      return 'ended';
    }
    return 'ok';
  }

  private triggerCellularMitosis(): void {
    this.mitosisUsed = true;
    this.integrity = Math.max(1, this.stats.maxIntegrity * this.stats.mutagens.mitosisRevivePct);
    this.mitosisInvulnTimer = MITOSIS_INVULN_DURATION;
    this.mitosisFlash = 1;
    this.screenShake = Math.max(this.screenShake, 8);
    this.clearDeferredQueues();

    this.spawnPulseRing(0, 0, CORE_RADIUS, this.spawnRadius + 40, '#f5c249', 5.5, 0.85);
    this.spawnPulseRing(0, 0, CORE_RADIUS, this.spawnRadius, '#7df9e8', 3, 0.65);
    this.spawnBurst(0, 0, '#f5c249', this.reducedParticles ? 12 : 28, 'spark');
    this.spawnFloatingText(0, -CORE_RADIUS - 16, 'CELLULAR MITOSIS!', '#f5c249', true);

    // Clear enemy acid vesicles
    for (let i = this.projectiles.active.length - 1; i >= 0; i--) {
      if (i >= this.projectiles.active.length) {
        i = this.projectiles.active.length;
        continue;
      }
      const pr = this.projectiles.active[i];
      if (pr && pr.fromEnemy) {
        this.projectiles.releaseAt(i);
      }
    }

    // Pulse-lyse all non-boss pathogens on screen (suppressing Coccus splits)
    for (let i = this.pathogens.active.length - 1; i >= 0; i--) {
      if (i >= this.pathogens.active.length) {
        i = this.pathogens.active.length;
        continue;
      }
      const p = this.pathogens.active[i];
      if (!p) continue;
      if (p.type !== 'superbug') {
        this.killPathogen(i, false, true);
      } else {
        const dist = Math.hypot(p.x, p.y) || 1;
        p.knockVx += (p.x / dist) * 140;
        p.knockVy += (p.y / dist) * 140;
      }
    }

    this.callbacks.onMitosisTrigger?.();
    this.callbacks.onStateChanged?.();
  }

  public getCombatTelemetry(): CombatTelemetry {
    const totalPlasmids = addFiniteClamped(this.plasmidsFromBosses, this.plasmidsFromMilestones);
    const realDur = toNonNegFinite(this.realDuration);
    return {
      damageDealt: { ...this.telemetry.damageDealt },
      damageTakenByPathogen: { ...this.telemetry.damageTakenByPathogen },
      killsByPathogen: { ...this.telemetry.killsByPathogen },
      causeOfBreach: this.causeOfBreach ? { ...this.causeOfBreach } : null,
      realDuration: realDur,
      simDuration: toNonNegFinite(this.runDuration),
      atpEarned: toNonNegFinite(this.atpEarned),
      dnaPerMin: safeRatePerInterval(this.dnaEarned, realDur, 60),
      atpPerMin: safeRatePerInterval(this.atpEarned, realDur, 60),
      plasmidsPerHour: safeRatePerInterval(totalPlasmids, realDur, 3600),
    };
  }

  public endRun(): void {
    if (this.ended) return;
    this.ended = true;
    this.running = false;
    this.paused = false;
    this.clearDeferredQueues();

    const isNewRecord = this.wave > this.previousHighestWave;
    let unlockedStrainId: number | null = null;
    if (
      this.wave >= STRAIN_UNLOCK_WAVE &&
      this.strain.id === this.unlockedStrainsCount &&
      this.unlockedStrainsCount < 5
    ) {
      unlockedStrainId = this.unlockedStrainsCount + 1;
    }

    const meetsBayGate =
      (this.strain.id === 1 && this.wave >= 100) ||
      (this.strain.id === 2 && this.wave >= 50) ||
      unlockedStrainId === 2;
    const unlockedMutagenBay = !this.mutagenBayAlreadyUnlocked && meetsBayGate;
    const telemetry = this.getCombatTelemetry();

    const summary: RunSummary = {
      strainId: this.strain.id,
      waveReached: this.wave,
      isNewRecord,
      unlockedStrainId,
      unlockedMutagenBay,
      duration: toNonNegFinite(this.runDuration),
      kills: this.kills,
      bossKills: this.bossKills,
      atpSpent: toNonNegFinite(Math.round(this.atpSpent)),
      peakDps: toNonNegFinite(this.peakDps),
      dnaFromKills: toNonNegFinite(this.dnaFromKills),
      dnaFromWaves: toNonNegFinite(this.dnaFromWaves),
      dnaFromBosses: toNonNegFinite(this.dnaFromBosses),
      totalDnaEarned: toNonNegFinite(this.dnaEarned),
      plasmidsFromBosses: toNonNegFinite(this.plasmidsFromBosses),
      plasmidsFromMilestones: toNonNegFinite(this.plasmidsFromMilestones),
      totalPlasmidsEarned: addFiniteClamped(this.plasmidsFromBosses, this.plasmidsFromMilestones),
      realDuration: telemetry.realDuration,
      atpEarned: toNonNegFinite(Math.round(telemetry.atpEarned)),
      dnaFromMilestones: toNonNegFinite(this.dnaFromMilestones),
      activePerks: { ...this.activePerks },
      perkOrder: [...this.perkOrder],
      telemetry,
      phenotype: this.phenotype,
      pressureModifiers: [...this.pressureIds],
      equippedMutagens: this.equippedMutagens.map((m) => ({ ...m })),
    };
    this.callbacks.onRunEnd?.(summary);
  }

  public purchaseRunUpgrade(id: StatId, multiplier: BuyMultiplier): number {
    if (!this.running || this.ended) return 0;
    const def = STAT_MAP[id];
    if (!isStatUnlocked(def, this.unlockedTraits)) return 0;

    const runLvl = this.runLevels[id] ?? 0;
    const totalLvl = getTotalLevel(id, this.genomeLevels, this.runLevels);
    const info = computeBulkPurchase(def, totalLvl, runLvl, this.atp, multiplier, 'atp');
    if (info.isMaxed || !info.canAfford || info.count <= 0) return 0;

    this.atp = Math.max(0, this.atp - info.totalCost);
    this.atpSpent = addFiniteClamped(this.atpSpent, info.totalCost);
    this.runLevels[id] = runLvl + info.count;
    this.recomputeStats();
    this.callbacks.onStateChanged?.();
    return info.count;
  }

  public cycleGameSpeed(): number {
    const max = this.stats.maxGameSpeed;
    this.gameSpeed = this.gameSpeed >= max ? 1 : this.gameSpeed + 1;
    return this.gameSpeed;
  }

  public getActiveBoss(): PathogenEntity | null {
    for (let i = 0; i < this.pathogens.active.length; i++) {
      if (this.pathogens.active[i].type === 'superbug') {
        return this.pathogens.active[i];
      }
    }
    return null;
  }

  public getWaveProgress(): number {
    return Math.max(0, Math.min(1, this.waveElapsed / WAVE_TOTAL_DURATION));
  }

  public getClaimedMilestones(): string[] {
    return Array.from(this.claimedMilestones);
  }

  public createSnapshot(): RunSnapshot {
    return {
      strainId: this.strain.id,
      wave: this.wave,
      waveElapsed: toNonNegFinite(this.waveElapsed),
      atp: toNonNegFinite(this.atp),
      dnaEarned: toNonNegFinite(this.dnaEarned),
      dnaKills: toNonNegFinite(this.dnaFromKills),
      dnaWaves: toNonNegFinite(this.dnaFromWaves),
      dnaBosses: toNonNegFinite(this.dnaFromBosses),
      runLevels: { ...this.runLevels },
      integrity: toNonNegFinite(this.integrity),
      duration: toNonNegFinite(this.runDuration),
      kills: this.kills,
      bossKills: this.bossKills,
      atpSpent: toNonNegFinite(this.atpSpent),
      peakDps: toNonNegFinite(this.peakDps),
      gameSpeed: this.gameSpeed,
      responseCooldowns: {
        feverPulse: toNonNegFinite(this.responseCooldowns.feverPulse),
        cytokineStorm: toNonNegFinite(this.responseCooldowns.cytokineStorm),
        adrenalineSurge: toNonNegFinite(this.responseCooldowns.adrenalineSurge),
      },
      equippedMutagens: this.equippedMutagens.map((m) => ({ ...m })),
      shield: toNonNegFinite(this.shield),
      mitosisUsed: this.mitosisUsed,
      plasmidsBosses: toNonNegFinite(this.plasmidsFromBosses),
      plasmidsMilestones: toNonNegFinite(this.plasmidsFromMilestones),
      realDuration: toNonNegFinite(this.realDuration),
      atpEarned: toNonNegFinite(this.atpEarned),
      dnaMilestones: toNonNegFinite(this.dnaFromMilestones),
      activePerks: { ...this.activePerks },
      perkOrder: [...this.perkOrder],
      pendingDrafts: this.pendingDrafts.map((o) => ({
        id: o.id,
        wave: o.wave,
        choices: [...o.choices],
      })),
      responseModes: { ...this.responseModes },
      phenotype: this.phenotype,
      pressureModifiers: [...this.pressureIds],
      telemetry: {
        damageDealt: { ...this.telemetry.damageDealt },
        damageTakenByPathogen: { ...this.telemetry.damageTakenByPathogen },
        killsByPathogen: { ...this.telemetry.killsByPathogen },
      },
    };
  }

  private updateEffects(dt: number): void {
    for (let i = this.particles.active.length - 1; i >= 0; i--) {
      const pt = this.particles.active[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        this.particles.releaseAt(i);
        continue;
      }
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= Math.exp(-3.5 * dt);
      pt.vy *= Math.exp(-3.5 * dt);
    }

    for (let i = this.floatingTexts.active.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts.active[i];
      ft.life -= dt;
      if (ft.life <= 0) {
        this.floatingTexts.releaseAt(i);
        continue;
      }
      ft.y += ft.vy * dt;
    }

    for (let i = this.beams.length - 1; i >= 0; i--) {
      this.beams[i].life -= dt;
      if (this.beams[i].life <= 0) {
        this.beams.splice(i, 1);
      }
    }

    for (let i = this.pulseRings.length - 1; i >= 0; i--) {
      const ring = this.pulseRings[i];
      ring.life -= dt;
      if (ring.life <= 0) {
        this.pulseRings.splice(i, 1);
        continue;
      }
      const t = 1 - ring.life / ring.maxLife;
      ring.radius = ring.maxRadius * (1 - Math.pow(1 - t, 3));
    }
  }

  public spawnBurst(
    x: number,
    y: number,
    color: string,
    count: number,
    kind: ParticleEntity['kind'],
  ): void {
    for (let i = 0; i < count; i++) {
      const ang = this.nextRandom() * Math.PI * 2;
      const spd = kind === 'lysis' ? 28 + this.nextRandom() * 88 : 20 + this.nextRandom() * 55;
      this.spawnSingleParticle(
        x,
        y,
        Math.cos(ang) * spd,
        Math.sin(ang) * spd,
        kind === 'lysis' ? 1.8 + this.nextRandom() * 2.8 : 1.5 + this.nextRandom() * 1.6,
        0.35 + this.nextRandom() * 0.35,
        color,
        kind,
      );
    }
  }

  public spawnSingleParticle(
    x: number,
    y: number,
    vx: number,
    vy: number,
    radius: number,
    maxLife: number,
    color: string,
    kind: ParticleEntity['kind'],
  ): void {
    const pt = this.particles.acquire();
    if (!pt) return;
    pt.x = x;
    pt.y = y;
    pt.vx = vx;
    pt.vy = vy;
    pt.radius = radius;
    pt.life = maxLife;
    pt.maxLife = maxLife;
    pt.color = color;
    pt.alpha = 1;
    pt.kind = kind;
  }

  public spawnPulseRing(
    x: number,
    y: number,
    startR: number,
    maxR: number,
    color: string,
    lineWidth: number,
    duration: number,
  ): void {
    this.pulseRings.push({
      x,
      y,
      radius: startR,
      maxRadius: maxR,
      life: duration,
      maxLife: duration,
      color,
      lineWidth,
    });
  }

  public spawnFloatingText(
    x: number,
    y: number,
    text: string,
    color: string,
    isCrit: boolean,
  ): void {
    const ft = this.floatingTexts.acquire();
    if (!ft) return;
    ft.x = x;
    ft.y = y;
    ft.vy = isCrit ? -38 : -26;
    ft.text = text;
    ft.color = color;
    ft.life = isCrit ? 0.72 : 0.56;
    ft.maxLife = ft.life;
    ft.isCrit = isCrit;
    ft.scale = isCrit ? 1.15 : 1;
  }
}

function segmentCircleHit(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  cx: number,
  cy: number,
  r: number,
): boolean {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  let t = 0;
  if (lenSq > 0.0001) {
    t = Math.max(0, Math.min(1, ((cx - x1) * dx + (cy - y1) * dy) / lenSq));
  }
  const px = x1 + t * dx;
  const py = y1 + t * dy;
  const ex = cx - px;
  const ey = cy - py;
  return ex * ex + ey * ey <= r * r;
}

function formatCompactDmg(v: number): string {
  if (v < 1000) return `${Math.round(v)}`;
  if (v < 1e6) return `${(v / 1000).toFixed(1)}K`;
  if (v < 1e9) return `${(v / 1e6).toFixed(1)}M`;
  return `${(v / 1e9).toFixed(1)}B`;
}

export function getPathogenBurstColor(type: PathogenType): string {
  switch (type) {
    case 'virus':
      return '#ff8a6b';
    case 'spore':
      return '#e0c078';
    case 'amoeba':
      return '#a3f745';
    case 'coccus':
      return '#f5c249';
    case 'biofilm':
      return '#5ee6a8';
    case 'phage':
      return '#6ee7ff';
    case 'superbug':
      return '#ff4769';
    case 'bacillus':
      return '#b8e986';
  }
}
