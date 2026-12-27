// @vitest-environment happy-dom
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { applyMutagenPreset } from '../../src/data/mutagens';
import { computeTotalGenomeSpentDna, CRISPR_RESPEC_PLASMID_COST, isCrisprUnlocked } from '../../src/data/upgrades';
import { initPwaUpdater } from '../../src/platform/pwa';
import { createDefaultSave, loadSave, persistSave, STORAGE_KEY } from '../../src/storage/save';
import { PwaUpdateBanner } from '../../src/ui/pwaBanner';
import { getPwaRegisterMockState, resetPwaRegisterMock, triggerNeedRefresh } from '../mocks/pwaRegister';

const CSS_PATH = path.resolve(process.cwd(), 'src/styles/main.css');

function rgbToHsl(r: number, g: number, b: number): { h: number; s: number; l: number } {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  switch (max) {
    case rn:
      h = (gn - bn) / d + (gn < bn ? 6 : 0);
      break;
    case gn:
      h = (bn - rn) / d + 2;
      break;
    default:
      h = (rn - gn) / d + 4;
      break;
  }
  return { h: h * 60, s, l };
}

function isPurple(r: number, g: number, b: number): boolean {
  const { h, s } = rgbToHsl(r, g, b);
  return h >= 250 && h <= 315 && s > 0.22;
}

describe('M6 Integration Flows & Visual Guardrails', () => {
  beforeEach(() => {
    localStorage.clear();
    resetPwaRegisterMock();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('performs 100% CRISPR DNA refund without inflating lifetimeStats.totalDnaEarned', () => {
    const save = createDefaultSave();
    save.highestWaveByStrain['1'] = 55;
    save.plasmids = 25;
    save.genomeLevels = { cytotoxicity: 4, maxIntegrity: 3, dnaPerWave: 2 };
    save.lifetimeStats.totalDnaEarned = 500;
    const spent = computeTotalGenomeSpentDna(save.genomeLevels);
    expect(spent).toBeGreaterThan(0);
    expect(isCrisprUnlocked(save)).toBe(true);

    // Execute exact respec contract from main.ts
    save.plasmids -= CRISPR_RESPEC_PLASMID_COST;
    save.dna += spent;
    save.genomeLevels = {};
    persistSave(save);

    const reloaded = loadSave();
    expect(reloaded.plasmids).toBe(15);
    expect(reloaded.dna).toBe(spent);
    expect(reloaded.genomeLevels).toEqual({});
    expect(reloaded.lifetimeStats.totalDnaEarned).toBe(500);
  });

  it('round-trips Mutagen Farm/Push/Boss presets through localStorage', () => {
    const save = createDefaultSave();
    save.mutagenBayUnlocked = true;
    save.mutagenSlotsUnlocked = 3;
    save.mutagenCopies = {
      hyperProliferation: 1,
      cytotoxicSurge: 1,
      metabolicOverclock: 1,
      cryoViscosity: 1,
    };
    save.mutagenPresets[0].mutagens = ['hyperProliferation', 'metabolicOverclock'];
    save.mutagenPresets[1].mutagens = ['cytotoxicSurge', 'cryoViscosity'];
    persistSave(save);

    const loaded = loadSave();
    const farm = applyMutagenPreset(loaded, 0);
    expect(farm).toEqual(['hyperProliferation', 'metabolicOverclock']);
    expect(loaded.equippedMutagens).toEqual(['hyperProliferation', 'metabolicOverclock']);

    const push = applyMutagenPreset(loaded, 1);
    expect(push).toEqual(['cytotoxicSurge', 'cryoViscosity']);
    expect(localStorage.getItem(STORAGE_KEY)).toContain('hyperProliferation');
  });

  it('shows PWA update banner on triggerNeedRefresh and calls updateSW(true) only on user tap', async () => {
    let savedBeforeReload = false;
    const banner = new PwaUpdateBanner({
      onReload: async () => {
        savedBeforeReload = true;
        await updater.applyUpdate();
      },
    });
    const updater = initPwaUpdater({
      onNeedRefresh: () => banner.show(),
    });
    document.body.appendChild(banner.el);

    expect(banner.isVisible()).toBe(false);
    triggerNeedRefresh();
    expect(banner.isVisible()).toBe(true);
    expect(getPwaRegisterMockState().updateCalls.length).toBe(0);

    (banner.el.querySelector('#pwa-reload-btn') as HTMLButtonElement).click();
    await new Promise((r) => window.setTimeout(r, 0));
    expect(savedBeforeReload).toBe(true);
    expect(getPwaRegisterMockState().updateCalls).toEqual([{ reloadPage: true }]);
  });

  it('contains zero purple colors (hue 250..315, sat > 0.22) across src/styles/main.css', () => {
    const css = fs.readFileSync(CSS_PATH, 'utf8');
    const offenders: string[] = [];

    for (const m of css.matchAll(/#([0-9a-fA-F]{3,8})\b/g)) {
      const hex = m[1];
      let r = 0;
      let g = 0;
      let b = 0;
      if (hex.length === 3 || hex.length === 4) {
        r = parseInt(hex[0] + hex[0], 16);
        g = parseInt(hex[1] + hex[1], 16);
        b = parseInt(hex[2] + hex[2], 16);
      } else if (hex.length === 6 || hex.length === 8) {
        r = parseInt(hex.slice(0, 2), 16);
        g = parseInt(hex.slice(2, 4), 16);
        b = parseInt(hex.slice(4, 6), 16);
      } else {
        continue;
      }
      if (isPurple(r, g, b)) offenders.push(`#${hex}`);
    }

    for (const m of css.matchAll(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/g)) {
      const r = Number(m[1]);
      const g = Number(m[2]);
      const b = Number(m[3]);
      if (isPurple(r, g, b)) offenders.push(m[0]);
    }

    for (const m of css.matchAll(/hsla?\(\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)%/g)) {
      const h = Number(m[1]);
      const s = Number(m[2]) / 100;
      if (h >= 250 && h <= 315 && s > 0.22) offenders.push(m[0]);
    }

    expect(offenders).toEqual([]);
  });

  it('uses no bare setTimeout( calls anywhere under src/', () => {
    const srcRoot = path.resolve(process.cwd(), 'src');
    const hits: string[] = [];
    const walk = (dir: string): void => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (entry.name.endsWith('.ts')) {
          const text = fs.readFileSync(full, 'utf8');
          if (/(?<![.\w])setTimeout\s*\(/.test(text)) {
            hits.push(path.relative(srcRoot, full));
          }
        }
      }
    };
    walk(srcRoot);
    expect(hits).toEqual([]);
  });
});
