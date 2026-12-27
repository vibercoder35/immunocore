import type { StatDefinition } from './types';

const SUFFIXES = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi'];

export function formatNumber(value: number, decimals = 1): string {
  if (!Number.isFinite(value)) return '0';
  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(value);
  if (abs < 1000) {
    if (abs >= 100) return `${sign}${Math.round(abs)}`;
    if (abs >= 10) return `${sign}${Number.isInteger(abs) ? abs : abs.toFixed(1)}`;
    return `${sign}${Number.isInteger(abs) ? abs : abs.toFixed(decimals)}`;
  }
  let tier = Math.floor(Math.log10(abs) / 3);
  if (tier >= SUFFIXES.length) tier = SUFFIXES.length - 1;
  const scaled = abs / Math.pow(10, tier * 3);
  const str = scaled >= 100 ? scaled.toFixed(0) : scaled >= 10 ? scaled.toFixed(1) : scaled.toFixed(2);
  return `${sign}${str}${SUFFIXES[tier]}`;
}

export function formatInt(value: number): string {
  if (!Number.isFinite(value)) return '0';
  if (Math.abs(value) < 10000) return Math.round(value).toLocaleString('en-US');
  return formatNumber(value, 1);
}

export function formatStatValue(def: StatDefinition, value: number): string {
  switch (def.unit) {
    case 'percent':
      return `${value.toFixed(1).replace(/\.0$/, '')}%`;
    case 'rate':
      return `${value.toFixed(2)}/s`;
    case 'mult':
      return `×${value.toFixed(2).replace(/0$/, '')}`;
    case 'range':
      return `${Math.round(value)}u`;
    case 'int':
      return `${Math.round(value)}`;
    case 'force':
      return `${Math.round(value)}`;
    case 'perWave':
      return `+${formatNumber(value, 1)}`;
    case 'flat':
    default:
      return formatNumber(value, 1);
  }
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  if (hrs > 0) return `${hrs}:${mm}:${ss}`;
  return `${mins}:${ss}`;
}

export function formatPercent(value: number): string {
  return `${value.toFixed(1).replace(/\.0$/, '')}%`;
}
