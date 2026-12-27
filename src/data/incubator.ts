import type { OfflineIncubationReport, SaveData } from './types';

export const OFFLINE_MIN_ELAPSED_SEC = 300; // 5 minutes
export const OFFLINE_PLASMID_MIN_SEC = 1800; // 30 minutes
export const OFFLINE_MAX_DNA_YIELD = 1e9;
export const OFFLINE_MAX_PLASMID_YIELD = 250;

export function getOfflineIncubatorParams(researchLevel: number): {
  ratePct: number;
  capHours: number;
} {
  const lvl =
    typeof researchLevel === 'number' && Number.isFinite(researchLevel) && researchLevel > 0
      ? Math.min(5, Math.floor(researchLevel))
      : 0;
  return {
    ratePct: 20 + lvl * 5,
    capHours: 4 + lvl * 1.5,
  };
}

export function getBestRecordedDnaPerMin(
  bestDnaPerMinByStrain?: Record<string, number> | null,
): number {
  if (!bestDnaPerMinByStrain || typeof bestDnaPerMinByStrain !== 'object') return 0;
  let best = 0;
  for (const key of Object.keys(bestDnaPerMinByStrain)) {
    const val = bestDnaPerMinByStrain[key];
    if (typeof val === 'number' && Number.isFinite(val) && val > best) {
      best = val;
    }
  }
  return best;
}

/**
 * Compute capped offline DNA/Plasmid yield.
 * Guards against clock skew (negative elapsed), NaN, zero completed runs, and sub-5m gaps.
 */
export function computeOfflineIncubation(
  save: Pick<
    SaveData,
    'lastActiveAt' | 'bestDnaPerMinByStrain' | 'researchLevels' | 'lifetimeStats' | 'mutagenBayUnlocked' | 'unlockedStrains'
  >,
  nowMs: number,
): OfflineIncubationReport | null {
  if (!Number.isFinite(nowMs) || nowMs <= 0) return null;
  if (!save.lifetimeStats || save.lifetimeStats.runsCompleted < 1) return null;

  const last = save.lastActiveAt;
  if (typeof last !== 'number' || !Number.isFinite(last) || last <= 0) return null;

  const rawElapsedSec = (nowMs - last) / 1000;
  if (!Number.isFinite(rawElapsedSec) || rawElapsedSec < OFFLINE_MIN_ELAPSED_SEC) {
    return null;
  }

  const bestDnaPerMin = getBestRecordedDnaPerMin(save.bestDnaPerMinByStrain);
  if (bestDnaPerMin <= 0) return null;

  const { ratePct, capHours } = getOfflineIncubatorParams(save.researchLevels?.offlineIncubator ?? 0);
  const capSec = capHours * 3600;
  const cappedSec = Math.min(rawElapsedSec, capSec);
  const minutes = cappedSec / 60;
  const dnaEarned = Math.min(
    OFFLINE_MAX_DNA_YIELD,
    Math.floor(bestDnaPerMin * (ratePct / 100) * minutes),
  );
  if (dnaEarned <= 0) return null;

  let plasmidsEarned = 0;
  if (save.mutagenBayUnlocked && cappedSec >= OFFLINE_PLASMID_MIN_SEC) {
    const hours = cappedSec / 3600;
    const strainFactor = Math.max(1, Math.min(5, save.unlockedStrains ?? 1));
    plasmidsEarned = Math.min(
      OFFLINE_MAX_PLASMID_YIELD,
      Math.floor(hours * strainFactor * (1 + (ratePct - 20) / 50)),
    );
  }

  return {
    elapsedSec: rawElapsedSec,
    cappedSec,
    capHours,
    ratePct,
    dnaEarned,
    plasmidsEarned,
  };
}
