import type { ImmuneMemoryModifiers, PathogenCodexEntry, PathogenType } from './types';

export const MEMORY_KILL_THRESHOLDS = [100, 1000, 10000, 50000, 250000] as const;
export const MEMORY_MAX_RANK = 5;

export interface MemoryRankInfo {
  rank: number;
  kills: number;
  prevThreshold: number;
  nextThreshold: number;
  progressRatio: number;
  isMaxed: boolean;
}

export const MEMORY_LABELS: Record<PathogenType, (rank: number) => string> = {
  bacillus: (r) => (r <= 0 ? 'Unranked' : `+${r * 4}% DNA from Bacillus`),
  virus: (r) => (r <= 0 ? 'Unranked' : `+${r * 6}% DMG vs Virus`),
  spore: (r) => (r <= 0 ? 'Unranked' : `+${r * 6}% DMG vs Armored Spore`),
  amoeba: (r) => (r <= 0 ? 'Unranked' : `-${r * 5}% Acid Vesicle DMG taken`),
  coccus: (r) => (r <= 0 ? 'Unranked' : `+${r * 5}% non-crit split suppress`),
  biofilm: (r) => (r <= 0 ? 'Unranked' : `+${r * 8}% Biofilm DR penetration`),
  phage: (r) => (r <= 0 ? 'Unranked' : `-${r * 10}% latch slow & drain`),
  superbug: (r) => (r <= 0 ? 'Unranked' : `+${r * 5}% Boss DMG · +${r * 4}% extra 🧪`),
};

export const DEFAULT_IMMUNE_MEMORY_MODIFIERS: Readonly<ImmuneMemoryModifiers> = Object.freeze({
  bacillusDnaMult: 1,
  virusDmgMult: 1,
  sporeDmgMult: 1,
  amoebaDmgReduction: 0,
  coccusFissionSuppressChance: 0,
  biofilmPenetration: 0,
  phageResist: 0,
  superbugDmgMult: 1,
  superbugBonusPlasmidChance: 0,
});

export function getMemoryRank(kills: number): number {
  if (typeof kills !== 'number' || !Number.isFinite(kills) || kills <= 0) return 0;
  const k = Math.floor(kills);
  let rank = 0;
  for (const t of MEMORY_KILL_THRESHOLDS) {
    if (k >= t) rank++;
  }
  return Math.min(MEMORY_MAX_RANK, rank);
}

export function getMemoryProgress(kills: number): MemoryRankInfo {
  const safeKills = typeof kills === 'number' && Number.isFinite(kills) && kills > 0 ? Math.floor(kills) : 0;
  const rank = getMemoryRank(safeKills);
  if (rank >= MEMORY_MAX_RANK) {
    const cap = MEMORY_KILL_THRESHOLDS[MEMORY_MAX_RANK - 1];
    return {
      rank: MEMORY_MAX_RANK,
      kills: safeKills,
      prevThreshold: cap,
      nextThreshold: cap,
      progressRatio: 1,
      isMaxed: true,
    };
  }
  const prevThreshold = rank === 0 ? 0 : MEMORY_KILL_THRESHOLDS[rank - 1];
  const nextThreshold = MEMORY_KILL_THRESHOLDS[rank];
  const span = Math.max(1, nextThreshold - prevThreshold);
  return {
    rank,
    kills: safeKills,
    prevThreshold,
    nextThreshold,
    progressRatio: Math.max(0, Math.min(1, (safeKills - prevThreshold) / span)),
    isMaxed: false,
  };
}

export function computeImmuneMemoryModifiers(
  codex?: Partial<Record<PathogenType, PathogenCodexEntry>> | null,
): ImmuneMemoryModifiers {
  if (!codex || typeof codex !== 'object') {
    return { ...DEFAULT_IMMUNE_MEMORY_MODIFIERS };
  }

  const rankOf = (type: PathogenType): number => {
    if (!Object.prototype.hasOwnProperty.call(codex, type)) return 0;
    const entry = codex[type];
    return entry && typeof entry.kills === 'number' ? getMemoryRank(entry.kills) : 0;
  };

  const b = rankOf('bacillus');
  const v = rankOf('virus');
  const sp = rankOf('spore');
  const am = rankOf('amoeba');
  const co = rankOf('coccus');
  const bi = rankOf('biofilm');
  const ph = rankOf('phage');
  const sb = rankOf('superbug');

  return {
    bacillusDnaMult: 1 + b * 0.04,
    virusDmgMult: 1 + v * 0.06,
    sporeDmgMult: 1 + sp * 0.06,
    amoebaDmgReduction: Math.min(0.25, am * 0.05),
    coccusFissionSuppressChance: Math.min(0.25, co * 0.05),
    biofilmPenetration: Math.min(0.4, bi * 0.08),
    phageResist: Math.min(0.5, ph * 0.1),
    superbugDmgMult: 1 + sb * 0.05,
    superbugBonusPlasmidChance: Math.min(0.2, sb * 0.04),
  };
}
