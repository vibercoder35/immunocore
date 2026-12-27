import { describe, expect, it, vi } from 'vitest';
import { BIOFILM_AURA_RADIUS, PATHOGEN_TYPES, STRAINS } from '../../src/data/strains';
import type { PathogenEntity } from '../../src/data/types';
import { CORE_RADIUS, Simulation } from '../../src/engine/simulation';
import { ArenaRenderer } from '../../src/render/canvas';
import { drawPathogen, drawPathogenPreview } from '../../src/render/microbes';

function isPurpleColor(color: string): boolean {
  let r = 0;
  let g = 0;
  let b = 0;
  const hex = /^#([0-9a-f]{6})$/i.exec(color.trim());
  if (hex) {
    r = parseInt(hex[1].slice(0, 2), 16);
    g = parseInt(hex[1].slice(2, 4), 16);
    b = parseInt(hex[1].slice(4, 6), 16);
  } else {
    const rgba = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/i.exec(color.trim());
    if (!rgba) return false;
    r = Number(rgba[1]);
    g = Number(rgba[2]);
    b = Number(rgba[3]);
  }
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  if (max <= 25 || delta === 0) return false;
  const sat = delta / max;
  let hue = 0;
  if (max === r) hue = ((g - b) / delta) % 6;
  else if (max === g) hue = (b - r) / delta + 2;
  else hue = (r - g) / delta + 4;
  hue *= 60;
  if (hue < 0) hue += 360;
  return (r > 90 && b > 120 && g < Math.min(r, b) * 0.72) || (hue >= 250 && hue <= 315 && sat > 0.22);
}

function createSpyContext(includeRoundRect = true) {
  const colors: string[] = [];
  const events: Array<{ op: string; args: unknown[] }> = [];
  const gradStops: Array<{ stops: Array<[number, string]>; args: number[] }> = [];
  let saveDepth = 0;
  let dashState: number[] = [];
  let radialGradCount = 0;

  const assertFiniteArgs = (op: string, args: unknown[]) => {
    for (const a of args) {
      if (typeof a === 'number' && !Number.isFinite(a)) {
        throw new Error(`Non-finite arg in ${op}: ${String(a)}`);
      }
    }
  };

  const makeGrad = (args: number[]) => {
    const entry = { stops: [] as Array<[number, string]>, args };
    gradStops.push(entry);
    return {
      addColorStop: (offset: number, color: string) => {
        if (!Number.isFinite(offset)) throw new Error(`Non-finite stop offset: ${offset}`);
        colors.push(color);
        entry.stops.push([offset, color]);
      },
    };
  };

  const ctx: Record<string, unknown> = {
    globalAlpha: 1,
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    lineDashOffset: 0,
    textAlign: 'left',
    textBaseline: 'alphabetic',
    font: '12px sans-serif',
    _fillStyle: '#000',
    _strokeStyle: '#000',
    get fillStyle() {
      return this._fillStyle;
    },
    set fillStyle(v: unknown) {
      if (typeof v === 'string') colors.push(v);
      this._fillStyle = v;
    },
    get strokeStyle() {
      return this._strokeStyle;
    },
    set strokeStyle(v: unknown) {
      if (typeof v === 'string') colors.push(v);
      this._strokeStyle = v;
    },
    save: vi.fn(() => {
      saveDepth++;
      events.push({ op: 'save', args: [] });
    }),
    restore: vi.fn(() => {
      saveDepth--;
      if (saveDepth < 0) throw new Error('Unbalanced restore()');
      events.push({ op: 'restore', args: [] });
    }),
    setTransform: vi.fn((...args: number[]) => assertFiniteArgs('setTransform', args)),
    translate: vi.fn((...args: number[]) => {
      assertFiniteArgs('translate', args);
      events.push({ op: 'translate', args });
    }),
    rotate: vi.fn((...args: number[]) => assertFiniteArgs('rotate', args)),
    scale: vi.fn((...args: number[]) => assertFiniteArgs('scale', args)),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    moveTo: vi.fn((...args: number[]) => assertFiniteArgs('moveTo', args)),
    lineTo: vi.fn((...args: number[]) => assertFiniteArgs('lineTo', args)),
    arc: vi.fn((...args: number[]) => {
      assertFiniteArgs('arc', args);
      if (args[2] < 0) throw new Error(`Negative arc radius: ${args[2]}`);
      events.push({ op: 'arc', args });
    }),
    ellipse: vi.fn((...args: number[]) => {
      assertFiniteArgs('ellipse', args);
      events.push({ op: 'ellipse', args });
    }),
    fill: vi.fn(),
    stroke: vi.fn(),
    fillRect: vi.fn((...args: number[]) => assertFiniteArgs('fillRect', args)),
    fillText: vi.fn(),
    setLineDash: vi.fn((d: number[]) => {
      dashState = [...d];
      events.push({ op: 'setLineDash', args: [dashState] });
    }),
    createRadialGradient: vi.fn((...args: number[]) => {
      assertFiniteArgs('createRadialGradient', args);
      radialGradCount++;
      events.push({ op: 'createRadialGradient', args });
      return makeGrad(args);
    }),
    createLinearGradient: vi.fn((...args: number[]) => {
      assertFiniteArgs('createLinearGradient', args);
      return makeGrad(args);
    }),
  };

  if (includeRoundRect) {
    ctx.roundRect = vi.fn((...args: number[]) => assertFiniteArgs('roundRect', args));
  }

  return {
    ctx: ctx as unknown as CanvasRenderingContext2D,
    colors,
    events,
    gradStops,
    getSaveDepth: () => saveDepth,
    getDashState: () => dashState,
    getRadialGradCount: () => radialGradCount,
  };
}

function makeEntity(overrides: Partial<PathogenEntity>): PathogenEntity {
  return {
    id: 1,
    type: 'bacillus',
    x: 40,
    y: 30,
    vx: 0,
    vy: 0,
    knockVx: 0,
    knockVy: 0,
    radius: 12,
    hp: 80,
    maxHp: 100,
    damage: 5,
    speed: 30,
    atpReward: 1,
    dnaReward: 1,
    angle: 0.4,
    phase: 1.5,
    attackTimer: 0.5,
    hitFlash: 0,
    burnTimer: 0,
    burnDps: 0,
    slowTimer: 0,
    tCellCooldown: 0,
    ...overrides,
  };
}

describe('Procedural microbes renderer (M4)', () => {
  it('draws all 8 pathogens cleanly (normal, flash, with/without roundRect) and zero purple colors', () => {
    for (const includeRoundRect of [true, false]) {
      const spy = createSpyContext(includeRoundRect);
      for (const type of PATHOGEN_TYPES) {
        drawPathogen(spy.ctx, makeEntity({ type, hitFlash: 0 }));
        drawPathogen(spy.ctx, makeEntity({ type, hitFlash: 0.8 }));
      }
      // Coccus parent vs daughter
      drawPathogen(spy.ctx, makeEntity({ type: 'coccus', isDaughter: false }));
      drawPathogen(spy.ctx, makeEntity({ type: 'coccus', isDaughter: true }));
      // Phage free vs latched
      drawPathogen(spy.ctx, makeEntity({ type: 'phage', latched: false }));
      drawPathogen(spy.ctx, makeEntity({ type: 'phage', latched: true }));
      // Superbug Phase II states
      drawPathogen(
        spy.ctx,
        makeEntity({ type: 'superbug', radius: 26, bossPhaseTriggered: true, bossTelegraphTimer: 0.8, bossPhaseKind: 'viralShed' }),
      );
      drawPathogen(
        spy.ctx,
        makeEntity({ type: 'superbug', radius: 26, bossPhaseTriggered: true, bossArmorTimer: 3.2, bossPhaseKind: 'carapaceHarden' }),
      );
      drawPathogen(
        spy.ctx,
        makeEntity({
          type: 'superbug',
          radius: 26,
          bossPhaseTriggered: true,
          bossTelegraphTimer: 0.6,
          bossArmorTimer: 3.0,
          bossPhaseKind: 'apexCombo',
        }),
      );

      expect(spy.getSaveDepth()).toBe(0);
      expect(spy.getDashState()).toEqual([]);
      expect(spy.colors.filter(isPurpleColor)).toEqual([]);
    }
  });

  it('guards drawPathogenPreview against extreme/NaN times and box sizes (no Infinity/NaN)', () => {
    const spy = createSpyContext(false);
    const badTimes = [0, -0, 1.25, 1e308, -1e308, Number.MAX_VALUE, Number.NaN, Infinity, -Infinity];
    const badBoxes = [Number.NaN, Infinity, -Infinity, 0, -24, 1e-308, 1e308, 64];

    for (const type of PATHOGEN_TYPES) {
      for (const t of badTimes) {
        drawPathogenPreview(spy.ctx, type, t, 32, 32, 64);
      }
      for (const b of badBoxes) {
        drawPathogenPreview(spy.ctx, type, 1.0, 32, 32, b);
      }
    }
    expect(spy.getSaveDepth()).toBe(0);
    expect(spy.getDashState()).toEqual([]);
    expect(spy.colors.filter(isPurpleColor)).toEqual([]);
  });
});

describe('ArenaRenderer cached strain hues & pre-pass ordering (M4)', () => {
  function makeMockCanvas(w = 360, h = 400) {
    const spy = createSpyContext(true);
    let width = w;
    let height = h;
    const canvas = {
      width: 0,
      height: 0,
      style: { width: '', height: '' },
      parentElement: {
        getBoundingClientRect: () => ({ width, height }),
      },
      getContext: () => spy.ctx,
      setSize: (nw: number, nh: number) => {
        width = nw;
        height = nh;
      },
    };
    return { canvas: canvas as unknown as HTMLCanvasElement & { setSize: (nw: number, nh: number) => void }, spy };
  }

  it('caches background radial gradient per (strainId, tintHex, width, height) with zero purple drift on Strain 5', () => {
    const { canvas, spy } = makeMockCanvas(360, 400);
    const renderer = new ArenaRenderer(canvas);
    const sim = new Simulation();
    sim.startRun({ strainId: 1, genomeLevels: {}, unlockedTraits: {} });

    const bgCalls = () =>
      spy.events.filter((e) => e.op === 'createRadialGradient' && (e.args as number[])[0] === 180).length;

    for (let i = 0; i < 6; i++) renderer.render(sim, 0.016);
    expect(bgCalls()).toBe(1);
    expect(spy.gradStops[0].stops.map((s) => s[1])).toEqual(['#0c2030', '#07111a', '#040a10']);

    for (const s of STRAINS.slice(1)) {
      const before = bgCalls();
      sim.strain = s;
      renderer.render(sim, 0.016);
      renderer.render(sim, 0.016);
      renderer.render(sim, 0.016);
      expect(bgCalls() - before).toBe(1);
    }

    // Identical resize causes 0 reallocations; new dimensions cause 1
    const beforeSameResize = bgCalls();
    renderer.resize();
    renderer.render(sim, 0.016);
    expect(bgCalls()).toBe(beforeSameResize);

    canvas.setSize(375, 420);
    renderer.resize();
    renderer.render(sim, 0.016);
    expect(spy.events.filter((e) => e.op === 'createRadialGradient' && (e.args as number[])[0] === 187.5).length).toBe(1);

    expect(spy.colors.filter(isPurpleColor)).toEqual([]);
    renderer.dispose();
  });

  it('draws Biofilm auras & latched Phage tethers strictly BEFORE pathogen bodies and handles adversarial dt/coords', () => {
    const { canvas, spy } = makeMockCanvas(360, 400);
    const renderer = new ArenaRenderer(canvas);
    const sim = new Simulation();
    sim.startRun({ strainId: 2, genomeLevels: {}, unlockedTraits: {} });
    sim.pathogens.clear();

    const bf = sim.pathogens.acquire()!;
    Object.assign(bf, makeEntity({ id: 10, type: 'biofilm', x: 80, y: 0, radius: 15.5, auraDr: 0 }));
    const shielded = sim.pathogens.acquire()!;
    Object.assign(shielded, makeEntity({ id: 11, type: 'bacillus', x: 90, y: 20, radius: 10, auraDr: 0.38 }));
    const phage = sim.pathogens.acquire()!;
    Object.assign(phage, makeEntity({ id: 12, type: 'phage', x: sim.stats.detectionRange, y: 0, radius: 10.5, latched: true }));

    sim.shield = 20;
    sim.maxShield = 40;
    renderer.render(sim, Number.NaN);

    const auraIdx = spy.events.findIndex(
      (e) => e.op === 'arc' && (e.args as number[])[0] === 80 && (e.args as number[])[2] === BIOFILM_AURA_RADIUS,
    );
    const bodyIdx = spy.events.findIndex(
      (e) => e.op === 'translate' && (e.args as number[])[0] === 80 && (e.args as number[])[1] === 0,
    );
    expect(auraIdx).toBeGreaterThan(-1);
    expect(bodyIdx).toBeGreaterThan(auraIdx);

    const shieldEdgeArcIdx = spy.events.findIndex(
      (e) => e.op === 'arc' && Math.abs((e.args as number[])[0] - (CORE_RADIUS + 9)) < 0.01,
    );
    expect(shieldEdgeArcIdx).toBeGreaterThan(-1);
    expect(shieldEdgeArcIdx).toBeLessThan(bodyIdx);

    // Zero-coord latched phage produces 0 NaN
    phage.x = 0;
    phage.y = 0;
    sim.shield = 0;
    renderer.render(sim, Infinity);
    expect(spy.getSaveDepth()).toBe(0);
    expect(spy.getDashState()).toEqual([]);
    expect(spy.colors.filter(isPurpleColor)).toEqual([]);
    renderer.dispose();
  });
});
