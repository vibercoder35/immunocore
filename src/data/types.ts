export type StatCategory = 'antibodies' | 'membrane' | 'metabolism';

export type BuyMultiplier = 1 | 5 | 10 | 'MAX';

export type PathogenType =
  | 'bacillus'
  | 'virus'
  | 'spore'
  | 'amoeba'
  | 'coccus'
  | 'biofilm'
  | 'phage'
  | 'superbug';

export type TargetingPriority = 'closest' | 'highestHp' | 'fastest' | 'bossFirst';

export type TraitId =
  | 'knockback'
  | 'antigenSpikes'
  | 'phagocytosis'
  | 'multishot'
  | 'bounce'
  | 'orbitingTCells'
  | 'spontaneous';

export type StatId =
  // Antibodies (11)
  | 'cytotoxicity'
  | 'secretionRate'
  | 'critChance'
  | 'critMultiplier'
  | 'detectionRange'
  | 'multishotChance'
  | 'multishotTargets'
  | 'bounceChance'
  | 'bounceCount'
  | 'knockbackChance'
  | 'knockbackForce'
  // Membrane (7)
  | 'maxIntegrity'
  | 'cellularRegen'
  | 'lipidBarrier'
  | 'thickenedWall'
  | 'antigenSpikes'
  | 'phagocytosis'
  | 'orbitingTCells'
  // Metabolism (7)
  | 'atpPerKillBonus'
  | 'atpPerWave'
  | 'dnaPerKillBonus'
  | 'dnaPerWave'
  | 'spontaneousAntibodies'
  | 'spontaneousMembrane'
  | 'spontaneousMetabolism';

export type ResearchId =
  | 'acceleratedCulture'
  | 'primedCytoplasm'
  | 'cytoskeletalFlux'
  | 'helixAmplification'
  | 'adaptiveTargeting'
  | 'membraneReinforcement'
  | 'evolutionAutopick'
  | 'autonomicReflex'
  | 'offlineIncubator'
  | 'autoReInoculate';

export type ResponseId = 'feverPulse' | 'cytokineStorm' | 'adrenalineSurge';

export type ResponseTriggerMode = 'auto' | 'bossSync';

export type TargetPriorityRule =
  | 'phage'
  | 'biofilm'
  | 'amoeba'
  | 'boss'
  | 'fastest'
  | 'highestHp'
  | 'closest';

export type AutonomicStrategy = 'cheapest' | 'roundRobin' | 'priority';

export type AutonomicBuyAmount = 1 | 10 | 'MAX';

export type CorePhenotypeId = 'macrophage' | 'neutrophil' | 'nkCell';

export interface CorePhenotypeDef {
  id: CorePhenotypeId;
  name: string;
  shortName: string;
  role: string;
  unlockCostDna: number;
  accentHex: string;
  shortDesc: string;
  damageMult: number;
  secretionMult: number;
  critMultAdd: number;
  rangeMult: number;
  pierce: number;
  armorBypass: number;
  netCooldown: number;
}

export type BiohazardPressureId =
  | 'hypoxicMedium'
  | 'hyperMitosis'
  | 'denseBiofilm'
  | 'acceleratedSurge';

export interface BiohazardPressureDef {
  id: BiohazardPressureId;
  name: string;
  shortName: string;
  shortDesc: string;
  dnaBonusPct: number;
  plasmidBonusPct: number;
}

export interface PressureModifiers {
  active: BiohazardPressureId[];
  regenMult: number;
  coccusSplitCount: number;
  biofilmRadiusMult: number;
  biofilmDrAdd: number;
  enemySpeedMult: number;
  spawnRateMult: number;
  dnaMult: number;
  plasmidMult: number;
}

export interface ImmuneMemoryModifiers {
  bacillusDnaMult: number;
  virusDmgMult: number;
  sporeDmgMult: number;
  amoebaDmgReduction: number;
  coccusFissionSuppressChance: number;
  biofilmPenetration: number;
  phageResist: number;
  superbugDmgMult: number;
  superbugBonusPlasmidChance: number;
}

export type MutagenRarity = 'common' | 'rare' | 'epic';

export type MutagenId =
  | 'hyperProliferation'
  | 'cytotoxicSurge'
  | 'metabolicOverclock'
  | 'cryoViscosity'
  | 'tCellOverdrive'
  | 'lysisCascade'
  | 'symbioticShield'
  | 'cellularMitosis'
  | 'phageHijack'
  | 'phagocyticOverfill'
  | 'catalyticPulse'
  | 'osmoticAdrenaline';

export interface MutagenDefinition {
  id: MutagenId;
  name: string;
  shortName: string;
  rarity: MutagenRarity;
  role: string;
  iconSvg: string;
  shortDesc: string;
  maxLevel: 5;
  effectSummary: (level: number) => string;
}

export interface EquippedMutagenState {
  id: MutagenId;
  level: number;
  overclock?: number;
}

export interface MutagenModifiers {
  spawnRateMult: number;
  killResourceMult: number;
  damageMult: number;
  dnaMult: number;
  cryoSlowFactor: number;
  bonusTCells: number;
  tCellSpeedMult: number;
  lysisCascadePct: number;
  symbioticShieldPct: number;
  mitosisRevivePct: number;
  phageHijackChance: number;
  phageHijackDmgMult: number;
  overfillShieldCapPct: number;
  catalyticCdShaveSec: number;
  osmoticMaxFireRateBonus: number;
}

export interface MutagenPreset {
  name: string;
  mutagens: MutagenId[];
}

export type PerkCategory = 'pure' | 'tradeoff' | 'synergy';

export type PerkId =
  // Pure (6)
  | 'hyperAntibodies'
  | 'rapidSecretion'
  | 'osmoticReserve'
  | 'genomicSiphon'
  | 'atpCatalyst'
  | 'criticalResonance'
  // Trade-Off (5)
  | 'cytokineOverload'
  | 'biofilmHarvest'
  | 'glassLysosome'
  | 'hyperMetabolism'
  | 'berserkMembrane'
  // Synergy (5)
  | 'pyrogenicLysis'
  | 'cryoShatter'
  | 'chainVampirism'
  | 'spikeFeedback'
  | 'tCellFrenzy';

export interface PerkPrerequisite {
  anyTraits?: TraitId[];
  anyResponses?: ResponseId[];
  anyMutagens?: MutagenId[];
}

export interface PerkDefinition {
  id: PerkId;
  name: string;
  category: PerkCategory;
  shortDesc: string;
  tradeoffDesc?: string;
  accentHex: string;
  maxStacks: number;
  weight: number;
  prerequisite?: PerkPrerequisite;
}

export interface PerkDraftOffer {
  id: number;
  wave: number;
  choices: PerkId[];
}

export interface PerkModifiers {
  damageMult: number;
  secretionMult: number;
  critChanceAdd: number;
  critMultAdd: number;
  maxIntegrityMult: number;
  regenMult: number;
  lipidBarrierAdd: number;
  dnaMult: number;
  atpMult: number;
  spawnRateMult: number;
  enemySpeedMult: number;
  enemyDamageMult: number;
  pyrogenicLysis: boolean;
  cryoShatter: boolean;
  chainVampirism: boolean;
  spikeFeedback: boolean;
  tCellFrenzy: boolean;
}

export type DamageSource =
  | 'antibody'
  | 'crit'
  | 'chainBind'
  | 'lysisCascade'
  | 'tCell'
  | 'antigenSpikes'
  | 'immuneResponse';

export interface CauseOfBreach {
  pathogenType: PathogenType;
  fatalDamage: number;
  wave: number;
}

export interface CombatTelemetrySnapshot {
  damageDealt: Record<DamageSource, number>;
  damageTakenByPathogen: Record<PathogenType, number>;
  killsByPathogen: Record<PathogenType, number>;
}

export interface CombatTelemetry extends CombatTelemetrySnapshot {
  causeOfBreach: CauseOfBreach | null;
  realDuration: number;
  simDuration: number;
  atpEarned: number;
  dnaPerMin: number;
  atpPerMin: number;
  plasmidsPerHour: number;
}

export interface AutonomicConfig {
  enabled: boolean;
  mode: 'pinned' | StatCategory;
  pinnedStats: StatId[];
  strategy?: AutonomicStrategy;
  atpReserve?: number;
  buyAmount?: AutonomicBuyAmount;
}

export interface NutrientBloomEntity {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  life: number;
  maxLife: number;
  kind: 'atp' | 'dna' | 'overcharge';
  pulsePhase: number;
}

export interface BreachCorridorState {
  active: boolean;
  angle: number;
  arcWidth: number;
  telegraphTimer: number;
  activeTimer: number;
  wave: number;
}

export interface HijackedDroneEntity {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  damage: number;
  life: number;
  maxLife: number;
  targetId: number;
}

export interface NetZoneEntity {
  x: number;
  y: number;
  radius: number;
  life: number;
  maxLife: number;
  slowFactor: number;
}

export interface OfflineIncubationReport {
  elapsedSec: number;
  cappedSec: number;
  capHours: number;
  ratePct: number;
  dnaEarned: number;
  plasmidsEarned: number;
}

export interface RunHistoryEntry {
  id: number;
  timestamp: string;
  strainId: number;
  phenotype: CorePhenotypeId;
  pressureCount: number;
  waveReached: number;
  duration: number;
  realDuration: number;
  kills: number;
  bossKills: number;
  totalDnaEarned: number;
  totalPlasmidsEarned: number;
  dnaPerMin: number;
  atpPerMin: number;
  plasmidsPerHour: number;
  causeOfBreach: CauseOfBreach | null;
  equippedMutagens: EquippedMutagenState[];
  activePerks: Partial<Record<PerkId, number>>;
}

export interface PathogenCodexEntry {
  discovered: boolean;
  kills: number;
  firstSeenWave: number;
}

export interface PathogenCodexMeta {
  type: PathogenType;
  name: string;
  role: string;
  accentHex: string;
  minWave: number;
  summary: string;
  specialRules: string[];
  counterplay: string;
}

export interface StrainEnvironmentRule {
  name: string;
  description: string;
  minWaveOverrides?: Partial<Record<PathogenType, number>>;
  weightMults?: Partial<Record<PathogenType, number>>;
  speedMultByType?: Partial<Record<PathogenType, number>>;
  daughterSpeedMult?: number;
  viralBurstWaveMin?: number;
  viralBurstCount?: number;
  bossApexCombo?: boolean;
}

export interface StrainMilestoneDef {
  wave: 25 | 50 | 100 | 150;
  rewardType: 'dna' | 'plasmids';
  amount: number;
  unlocksStrain?: number;
  unlocksMutagenBay?: boolean;
}

export interface StatBreakdown {
  statId: StatId | 'globalDnaMult';
  label: string;
  factors: Array<{ source: string; detail: string }>;
  effectiveValue: number;
  formattedValue: string;
}

export type BossPhaseKind = 'none' | 'viralShed' | 'carapaceHarden' | 'apexCombo';

export interface PathogenEntity {
  id: number;
  type: PathogenType;
  x: number;
  y: number;
  vx: number;
  vy: number;
  knockVx: number;
  knockVy: number;
  radius: number;
  hp: number;
  maxHp: number;
  damage: number;
  speed: number;
  atpReward: number;
  dnaReward: number;
  angle: number;
  phase: number;
  attackTimer: number;
  hitFlash: number;
  burnTimer: number;
  burnDps: number;
  slowTimer: number;
  tCellCooldown: number;
  isDaughter?: boolean;
  auraDr?: number;
  latched?: boolean;
  bossPhaseTriggered?: boolean;
  bossTelegraphTimer?: number;
  bossArmorTimer?: number;
  bossPhaseKind?: BossPhaseKind;
}

export interface ProjectileEntity {
  fromEnemy: boolean;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  isCrit: boolean;
  life: number;
  bouncesLeft: number;
  hitIds: number[];
  bounceDepth?: number;
  sourceType?: PathogenType;
  pierceLeft?: number;
}

export interface StatDefinition {
  id: StatId;
  category: StatCategory;
  name: string;
  shortDesc: string;
  traitRequired?: TraitId;
  maxLevel: number;
  baseValue: number;
  valuePerLevel: number;
  valueCurve?: 'linear' | 'compound';
  compoundFactor?: number;
  unit: 'flat' | 'percent' | 'rate' | 'mult' | 'range' | 'int' | 'force' | 'perWave';
  atpBaseCost: number;
  atpGrowth: number;
  dnaBaseCost: number;
  dnaGrowth: number;
}

export interface TraitDefinition {
  id: TraitId;
  category: StatCategory;
  name: string;
  shortDesc: string;
  unlockCostDna: number;
  stats: StatId[];
}

export interface StrainConfig {
  id: number;
  name: string;
  subtitle: string;
  hpMult: number;
  dmgMult: number;
  dnaMult: number;
  atpMult: number;
  unlockWaveRequired: number;
  tintHex: string;
  environment: StrainEnvironmentRule;
}

export interface PathogenBaseConfig {
  type: PathogenType;
  name: string;
  minWave: number;
  hpMult: number;
  dmgMult: number;
  speed: number;
  radius: number;
  atpMult: number;
  dnaMult: number;
  weight: number;
  attackCooldown: number;
}

export interface ResearchDefinition {
  id: ResearchId;
  name: string;
  shortDesc: string;
  maxLevel: number;
  baseCostDna: number;
  growth: number;
  effectLabel: (level: number) => string;
}

export interface ResponseDefinition {
  id: ResponseId;
  name: string;
  shortLabel: string;
  shortDesc: string;
  unlockCostDna: number;
  maxLevel: number;
  upgradeBaseCostDna: number;
  upgradeGrowth: number;
  baseCooldown: number;
  cooldownPerLevel: number;
  duration: number;
  accentHex: string;
  effectLabel: (level: number) => string;
}

export interface ComputedStats {
  cytotoxicity: number;
  secretionRate: number;
  critChance: number;
  critMultiplier: number;
  detectionRange: number;
  multishotChance: number;
  multishotTargets: number;
  bounceChance: number;
  bounceCount: number;
  knockbackChance: number;
  knockbackForce: number;
  maxIntegrity: number;
  cellularRegen: number;
  lipidBarrier: number;
  thickenedWall: number;
  antigenSpikes: number;
  phagocytosis: number;
  orbitingTCells: number;
  atpPerKillBonus: number;
  atpPerWave: number;
  dnaPerKillBonus: number;
  dnaPerWave: number;
  spontaneousAntibodies: number;
  spontaneousMembrane: number;
  spontaneousMetabolism: number;
  // Derived from research
  tCellOrbitSpeed: number;
  globalDnaMult: number;
  startingAtp: number;
  lipidBarrierCap: number;
  maxGameSpeed: number;
  targetingUnlocked: boolean;
  targetMatrixUnlocked: boolean;
  perkAutoPickUnlocked: boolean;
  autonomicSlots: number;
  autonomicCategoryUnlocked: boolean;
  offlineRatePct: number;
  offlineCapHours: number;
  autoReInoculateUnlocked: boolean;
  // Derived from phenotype, immune memory, biohazard pressure
  phenotype: CorePhenotypeId;
  memory: ImmuneMemoryModifiers;
  pressure: PressureModifiers;
  // Derived from equipped Mutagens
  mutagens: MutagenModifiers;
  // Derived from active Adaptive Evolution Perks
  perks: PerkModifiers;
}

export interface GameSettings {
  showFloatingNumbers: boolean;
  reducedParticles: boolean;
  muted: boolean;
  volume: number;
  targetingPriority: TargetingPriority;
  wakeLockEnabled: boolean;
  oledDimmerEnabled: boolean;
  hapticsEnabled: boolean;
  autoPickPerks: boolean;
  autoReInoculate: boolean;
  gameSpeed: number;
  targetPriorityQueue: TargetPriorityRule[];
  showDpsRatio: boolean;
  colorblindMode: boolean;
  ambientEnabled: boolean;
  ambientVolume: number;
  responseModes: Record<ResponseId, ResponseTriggerMode>;
}

export interface RunSnapshot {
  strainId: number;
  wave: number;
  waveElapsed: number;
  atp: number;
  dnaEarned: number;
  dnaKills: number;
  dnaWaves: number;
  dnaBosses: number;
  runLevels: Partial<Record<StatId, number>>;
  integrity: number;
  duration: number;
  kills: number;
  bossKills: number;
  atpSpent: number;
  peakDps: number;
  gameSpeed: number;
  responseCooldowns: Record<ResponseId, number>;
  equippedMutagens: EquippedMutagenState[];
  shield: number;
  mitosisUsed: boolean;
  plasmidsBosses: number;
  plasmidsMilestones: number;
  realDuration: number;
  atpEarned: number;
  dnaMilestones: number;
  activePerks: Partial<Record<PerkId, number>>;
  perkOrder: PerkId[];
  pendingDrafts: PerkDraftOffer[];
  responseModes: Record<ResponseId, ResponseTriggerMode>;
  telemetry: CombatTelemetrySnapshot;
  phenotype?: CorePhenotypeId;
  pressureModifiers?: BiohazardPressureId[];
}

export interface RunSummary {
  strainId: number;
  waveReached: number;
  isNewRecord: boolean;
  unlockedStrainId: number | null;
  unlockedMutagenBay: boolean;
  duration: number;
  kills: number;
  bossKills: number;
  atpSpent: number;
  peakDps: number;
  dnaFromKills: number;
  dnaFromWaves: number;
  dnaFromBosses: number;
  totalDnaEarned: number;
  plasmidsFromBosses: number;
  plasmidsFromMilestones: number;
  totalPlasmidsEarned: number;
  realDuration?: number;
  atpEarned?: number;
  dnaFromMilestones?: number;
  activePerks?: Partial<Record<PerkId, number>>;
  perkOrder?: PerkId[];
  telemetry?: CombatTelemetry;
  phenotype?: CorePhenotypeId;
  pressureModifiers?: BiohazardPressureId[];
  equippedMutagens?: EquippedMutagenState[];
}

export interface SaveData {
  schemaVersion: number;
  updatedAt: string;
  lastActiveAt: number;
  dna: number;
  plasmids: number;
  mutagenBayUnlocked: boolean;
  mutagenSlotsUnlocked: number;
  mutagenCopies: Partial<Record<MutagenId, number>>;
  equippedMutagens: MutagenId[];
  mutagenPresets: MutagenPreset[];
  mutagenOverclock: Partial<Record<MutagenId, number>>;
  claimedMilestones: string[];
  selectedStrain: number;
  unlockedStrains: number;
  highestWaveByStrain: Record<string, number>;
  bestDnaPerMinByStrain: Record<string, number>;
  runHistory: RunHistoryEntry[];
  selectedPhenotype: CorePhenotypeId;
  unlockedPhenotypes: Partial<Record<CorePhenotypeId, boolean>>;
  pressureModifiers: BiohazardPressureId[];
  onboardingStep: number;
  genomeLevels: Partial<Record<StatId, number>>;
  unlockedTraits: Partial<Record<TraitId, boolean>>;
  researchLevels: Partial<Record<ResearchId, number>>;
  responseLevels: Partial<Record<ResponseId, number>>;
  autonomicConfig: AutonomicConfig;
  codex: Partial<Record<PathogenType, PathogenCodexEntry>>;
  settings: GameSettings;
  lifetimeStats: {
    runsCompleted: number;
    totalKills: number;
    totalBossKills: number;
    totalDnaEarned: number;
    totalPlasmidsEarned: number;
  };
  activeRun: RunSnapshot | null;
}

export interface SimEventCallbacks {
  onShoot?: (isMultishot: boolean) => void;
  onCrit?: () => void;
  onKill?: (type: PathogenType, isBoss: boolean) => void;
  onTCellSlice?: (isBoss: boolean) => void;
  onWaveComplete?: (
    wave: number,
    spontGains: StatId[],
    milestonePlasmids: number,
    milestoneDna?: number,
  ) => void;
  onBossSpawn?: (wave: number) => void;
  onBossPlasmidDrop?: (amount: number) => void;
  onBossPhase?: (kind: 'viralShed' | 'carapaceHarden' | 'apexCombo', wave: number) => void;
  onChainBounce?: (hopIndex: number) => void;
  onLysisCascade?: (targetsHit: number, killsInBurst: number) => void;
  onPerkDraftQueued?: (offer: PerkDraftOffer) => void;
  onPerkSelected?: (perkId: PerkId, autoPicked: boolean, reason?: string) => void;
  onAutoBuy?: (statId: StatId) => void;
  onBloomCollected?: (bloom: NutrientBloomEntity, rewardLabel: string) => void;
  onBreachCorridor?: (wave: number) => void;
  onCoreHit?: (damage: number) => void;
  onResponseTrigger?: (id: ResponseId) => void;
  onMitosisTrigger?: () => void;
  onRunEnd?: (summary: RunSummary) => void;
  onStateChanged?: () => void;
}
