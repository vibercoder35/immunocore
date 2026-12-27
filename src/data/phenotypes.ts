import type { CorePhenotypeDef, CorePhenotypeId } from './types';

export const CORE_PHENOTYPE_DEFINITIONS: readonly CorePhenotypeDef[] = [
  {
    id: 'macrophage',
    name: 'Macrophage',
    shortName: 'Macro',
    role: 'Balanced',
    unlockCostDna: 0,
    accentHex: '#38e8d6',
    shortDesc: 'Balanced generalist cell with steady firing arc and full Detection Perimeter.',
    damageMult: 1,
    secretionMult: 1,
    critMultAdd: 0,
    rangeMult: 1,
    pierce: 0,
    armorBypass: 0,
    netCooldown: 0,
  },
  {
    id: 'neutrophil',
    name: 'Neutrophil',
    shortName: 'NET',
    role: 'NET-Caster',
    unlockCostDna: 220,
    accentHex: '#6ee7ff',
    shortDesc: 'Faster firing (-15% range) that casts chromatin NET snares slowing clusters every 7s.',
    damageMult: 0.95,
    secretionMult: 1.3,
    critMultAdd: 0,
    rangeMult: 0.85,
    pierce: 0,
    armorBypass: 0,
    netCooldown: 7,
  },
  {
    id: 'nkCell',
    name: 'NK Cell',
    shortName: 'NK',
    role: 'Sniper',
    unlockCostDna: 360,
    accentHex: '#f5c249',
    shortDesc: 'Heavy perforin bolts (+65% DMG, +0.45× Crit) with 1 pierce & 50% DR/armor bypass.',
    damageMult: 1.65,
    secretionMult: 0.78,
    critMultAdd: 0.45,
    rangeMult: 1.06,
    pierce: 1,
    armorBypass: 0.5,
    netCooldown: 0,
  },
];

export const CORE_PHENOTYPE_MAP: Record<CorePhenotypeId, CorePhenotypeDef> = Object.fromEntries(
  CORE_PHENOTYPE_DEFINITIONS.map((p) => [p.id, p]),
) as Record<CorePhenotypeId, CorePhenotypeDef>;

export const VALID_PHENOTYPE_IDS: ReadonlySet<string> = new Set(
  CORE_PHENOTYPE_DEFINITIONS.map((p) => p.id),
);
