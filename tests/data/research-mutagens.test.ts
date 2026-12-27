import { describe, expect, it } from 'vitest';
import {
  applyMutagenPreset,
  computeMutagenModifiers,
  createDefaultMutagenPresets,
  DEFAULT_MUTAGEN_MODIFIERS,
  DEFAULT_MUTAGEN_PRESETS,
  MUTAGEN_MAX_SLOTS,
  MUTAGEN_PRESET_COUNT,
  MUTAGEN_PRESET_NAMES,
  sanitizePresetMutagens,
} from '../../src/data/mutagens';
import {
  getResearchCost,
  RESEARCH_DEFINITIONS,
  RESEARCH_MAP,
} from '../../src/data/research';
import type { EquippedMutagenState, MutagenId } from '../../src/data/types';

describe('New Bio-Research definitions (evolutionAutopick & autonomicReflex)', () => {
  it('registers evolutionAutopick and autonomicReflex in RESEARCH_DEFINITIONS and RESEARCH_MAP', () => {
    expect(RESEARCH_DEFINITIONS).toHaveLength(10);

    const autopick = RESEARCH_MAP.evolutionAutopick;
    expect(autopick).toBeDefined();
    expect(autopick.id).toBe('evolutionAutopick');
    expect(autopick.maxLevel).toBe(1);
    expect(autopick.baseCostDna).toBe(180);
    expect(autopick.growth).toBe(1);
    expect(getResearchCost(autopick, 0)).toBe(180);
    expect(autopick.effectLabel(0)).toContain('Manual');
    expect(autopick.effectLabel(1)).toContain('Auto-Pick');

    const autonomic = RESEARCH_MAP.autonomicReflex;
    expect(autonomic).toBeDefined();
    expect(autonomic.id).toBe('autonomicReflex');
    expect(autonomic.maxLevel).toBe(3);
    expect(autonomic.baseCostDna).toBe(95);
    expect(autonomic.growth).toBe(2.15);
    expect(getResearchCost(autonomic, 0)).toBe(95);
    expect(getResearchCost(autonomic, 1)).toBe(Math.round(95 * 2.15));
    expect(getResearchCost(autonomic, 2)).toBe(Math.round(95 * 2.15 ** 2));
    expect(autonomic.effectLabel(0)).toContain('0');
    expect(autonomic.effectLabel(1)).toContain('1');
    expect(autonomic.effectLabel(2)).toContain('2');
    expect(autonomic.effectLabel(3)).toContain('Category');
  });
});

describe('Mutagen Loadout Presets helpers', () => {
  it('defines Farm/Push/Boss defaults and creates non-aliased copies', () => {
    expect(MUTAGEN_PRESET_COUNT).toBe(3);
    expect(MUTAGEN_PRESET_NAMES).toEqual(['Farm', 'Push', 'Boss']);
    expect(Object.isFrozen(DEFAULT_MUTAGEN_PRESETS)).toBe(true);
    expect(DEFAULT_MUTAGEN_PRESETS.map((p) => p.name)).toEqual(['Farm', 'Push', 'Boss']);
    for (const p of DEFAULT_MUTAGEN_PRESETS) {
      expect(Object.isFrozen(p)).toBe(true);
      expect(Object.isFrozen(p.mutagens)).toBe(true);
      expect(p.mutagens).toEqual([]);
    }

    const a = createDefaultMutagenPresets();
    const b = createDefaultMutagenPresets();
    expect(a).toHaveLength(3);
    expect(a).not.toBe(b);
    expect(a[0]).not.toBe(b[0]);
    expect(a[0].mutagens).not.toBe(b[0].mutagens);

    a[0].name = 'Custom';
    a[0].mutagens.push('cytotoxicSurge');
    expect(b[0].name).toBe('Farm');
    expect(b[0].mutagens).toEqual([]);
    expect(DEFAULT_MUTAGEN_PRESETS[0].mutagens).toEqual([]);
  });

  it('sanitizes preset mutagens: filters invalid, duplicates, unowned, and clamps maxSlots (including 0..5 & non-finite)', () => {
    const raw = [
      'cytotoxicSurge',
      'cytotoxicSurge',
      'fakeMutagen',
      123,
      null,
      'cryoViscosity',
      'lysisCascade',
      'symbioticShield',
      'cellularMitosis',
      'tCellOverdrive',
    ];

    // Without copiesMap: keeps up to MUTAGEN_MAX_SLOTS unique valid IDs
    expect(sanitizePresetMutagens(raw)).toEqual([
      'cytotoxicSurge',
      'cryoViscosity',
      'lysisCascade',
      'symbioticShield',
      'cellularMitosis',
    ]);
    expect(sanitizePresetMutagens(raw)).toHaveLength(MUTAGEN_MAX_SLOTS);

    // With copiesMap: strips unowned (0 copies / missing / NaN)
    const owned: Partial<Record<MutagenId, number>> = {
      cytotoxicSurge: 1,
      cryoViscosity: 0,
      lysisCascade: 4,
      symbioticShield: Number.NaN,
      cellularMitosis: 2,
    };
    expect(sanitizePresetMutagens(raw, owned, 5)).toEqual([
      'cytotoxicSurge',
      'lysisCascade',
      'cellularMitosis',
    ]);

    // Slot caps 0..5 + over-cap + floats + negative + non-finite
    expect(sanitizePresetMutagens(raw, owned, 0)).toEqual([]);
    expect(sanitizePresetMutagens(raw, owned, 1)).toEqual(['cytotoxicSurge']);
    expect(sanitizePresetMutagens(raw, owned, 2.9)).toEqual(['cytotoxicSurge', 'lysisCascade']);
    expect(sanitizePresetMutagens(raw, owned, 99)).toEqual([
      'cytotoxicSurge',
      'lysisCascade',
      'cellularMitosis',
    ]);
    expect(sanitizePresetMutagens(raw, owned, -3)).toEqual([]);
    expect(sanitizePresetMutagens(raw, owned, Number.NaN)).toEqual([]);
    expect(sanitizePresetMutagens(raw, owned, Number.POSITIVE_INFINITY)).toEqual([]);
    expect(sanitizePresetMutagens('not-an-array', owned, 5)).toEqual([]);

    // Prototype pollution on copiesMap ignored
    const protoCopies = Object.create({ cytotoxicSurge: 15 }) as Partial<Record<MutagenId, number>>;
    expect(sanitizePresetMutagens(['cytotoxicSurge'], protoCopies, 5)).toEqual([]);
  });

  it('applies valid presets with ownership & slot clamping and ignores out-of-bounds indices', () => {
    const save = {
      mutagenSlotsUnlocked: 2,
      mutagenCopies: {
        hyperProliferation: 3,
        metabolicOverclock: 2,
        cytotoxicSurge: 4,
        cellularMitosis: 0, // unowned
      } as Partial<Record<MutagenId, number>>,
      equippedMutagens: ['cytotoxicSurge'] as MutagenId[],
      mutagenPresets: [
        {
          name: 'Farm',
          mutagens: ['hyperProliferation', 'metabolicOverclock', 'cytotoxicSurge'] as MutagenId[],
        },
        {
          name: 'Push',
          mutagens: ['cellularMitosis', 'cytotoxicSurge'] as MutagenId[],
        },
        {
          name: 'Boss',
          mutagens: [] as MutagenId[],
        },
      ],
    };

    // Apply slot 0 -> capped to mutagenSlotsUnlocked (2)
    const applied0 = applyMutagenPreset(save, 0);
    expect(applied0).toEqual(['hyperProliferation', 'metabolicOverclock']);
    expect(save.equippedMutagens).toEqual(['hyperProliferation', 'metabolicOverclock']);
    // Returned array must not alias save.equippedMutagens
    applied0.push('cytotoxicSurge');
    expect(save.equippedMutagens).toEqual(['hyperProliferation', 'metabolicOverclock']);

    // Apply slot 1 -> filters out unowned cellularMitosis
    const applied1 = applyMutagenPreset(save, 1);
    expect(applied1).toEqual(['cytotoxicSurge']);
    expect(save.equippedMutagens).toEqual(['cytotoxicSurge']);

    // Apply slot 2 -> empties loadout cleanly
    const applied2 = applyMutagenPreset(save, 2);
    expect(applied2).toEqual([]);
    expect(save.equippedMutagens).toEqual([]);

    // Out-of-bounds / invalid indices do not mutate equippedMutagens
    save.equippedMutagens = ['cytotoxicSurge'];
    expect(applyMutagenPreset(save, -1)).toEqual(['cytotoxicSurge']);
    expect(applyMutagenPreset(save, 3)).toEqual(['cytotoxicSurge']);
    expect(applyMutagenPreset(save, 0.5)).toEqual(['cytotoxicSurge']);
    expect(applyMutagenPreset(save, Number.NaN)).toEqual(['cytotoxicSurge']);
    expect(save.equippedMutagens).toEqual(['cytotoxicSurge']);
  });

  it('guards NaN, non-finite, and malformed entries inside computeMutagenModifiers without leaking NaN (C1-Adv2)', () => {
    const poisoned = computeMutagenModifiers([
      { id: 'cytotoxicSurge', level: Number.NaN },
      { id: 'metabolicOverclock', level: Number.POSITIVE_INFINITY },
      { id: 'cryoViscosity', level: Number.NEGATIVE_INFINITY },
      null as unknown as EquippedMutagenState,
      undefined as unknown as EquippedMutagenState,
    ]);
    expect(poisoned).toEqual(DEFAULT_MUTAGEN_MODIFIERS);
    expect(Number.isFinite(poisoned.damageMult)).toBe(true);
    expect(Number.isFinite(poisoned.dnaMult)).toBe(true);

    const mixed = computeMutagenModifiers([
      { id: 'cytotoxicSurge', level: Number.NaN },
      { id: 'metabolicOverclock', level: 2 },
    ]);
    expect(mixed.damageMult).toBe(1);
    expect(mixed.dnaMult).toBeCloseTo(1.25, 10);
  });
});
