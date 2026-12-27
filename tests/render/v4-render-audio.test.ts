// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { SoundEngine } from '../../src/audio/sfx';
import { CORE_PHENOTYPE_DEFINITIONS } from '../../src/data/phenotypes';
import {
  drawBreachCorridor,
  drawHijackedDrone,
  drawImmuneCore,
  drawNetZone,
  drawNutrientBloom,
  drawPathogen,
} from '../../src/render/microbes';
import { renderCultureCertificateCanvas } from '../../src/render/shareCard';

function makeMockCtx(): CanvasRenderingContext2D {
  const grad = { addColorStop: vi.fn() };
  return {
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    scale: vi.fn(),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    arc: vi.fn(),
    ellipse: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    fillRect: vi.fn(),
    fillText: vi.fn(),
    setLineDash: vi.fn(),
    createRadialGradient: vi.fn(() => grad),
    createLinearGradient: vi.fn(() => grad),
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    strokeStyle: '',
    fillStyle: '',
    globalAlpha: 1,
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    lineDashOffset: 0,
  } as unknown as CanvasRenderingContext2D;
}

describe('v4 Render, ShareCard & Ambient Audio', () => {
  it('draws all Core Phenotypes, v4 micro-event entities, and colorblind markers safely including NaN inputs', () => {
    const ctx = makeMockCtx();

    for (const p of CORE_PHENOTYPE_DEFINITIONS) {
      expect(() =>
        drawImmuneCore(ctx, 1.5, 0.3, 0.2, 0, { phenotype: p.id, colorblind: true, hasSpikes: true }),
      ).not.toThrow();
      expect(() =>
        drawImmuneCore(ctx, Number.NaN, Number.NaN, 0, 0, { phenotype: p.id }),
      ).not.toThrow();
    }

    drawNutrientBloom(
      ctx,
      { id: 1, x: 40, y: 20, vx: 1, vy: 1, radius: 13, life: 10, maxLife: 18, kind: 'dna', pulsePhase: 0.4 },
      2.1,
      true,
    );
    drawNutrientBloom(
      ctx,
      { id: 2, x: Number.NaN, y: 0, vx: 0, vy: 0, radius: 13, life: 5, maxLife: 10, kind: 'atp', pulsePhase: 0 },
      1,
    );

    drawBreachCorridor(
      ctx,
      { active: true, angle: 0.8, arcWidth: Math.PI / 3, telegraphTimer: 1.5, activeTimer: 9, wave: 4 },
      112,
      250,
      3.2,
      true,
    );
    drawNetZone(ctx, { x: 50, y: -20, radius: 46, life: 2.5, maxLife: 3.5, slowFactor: 0.45 }, 1.2);
    drawHijackedDrone(
      ctx,
      { id: 1, x: 30, y: 30, vx: 80, vy: 10, damage: 12, life: 4, maxLife: 6.5, targetId: 10 },
      0.7,
    );

    drawPathogen(
      ctx,
      {
        id: 1,
        type: 'phage',
        x: 40,
        y: 0,
        vx: 0,
        vy: 0,
        knockVx: 0,
        knockVy: 0,
        radius: 10,
        hp: 40,
        maxHp: 100,
        damage: 5,
        speed: 40,
        atpReward: 1,
        dnaReward: 1,
        angle: 0,
        phase: 1,
        attackTimer: 1,
        hitFlash: 0,
        burnTimer: 0,
        burnDps: 0,
        slowTimer: 0,
        tCellCooldown: 0,
      },
      true,
    );

    expect((ctx.arc as ReturnType<typeof vi.fn>).mock.calls.length).toBeGreaterThan(15);
  });

  it('creates a 540x960 Culture Certificate canvas safely when 2D context is unavailable', () => {
    const canvas = renderCultureCertificateCanvas(
      {
        strainId: 2,
        waveReached: 55,
        isNewRecord: true,
        unlockedStrainId: null,
        unlockedMutagenBay: false,
        duration: 420,
        kills: 850,
        bossKills: 5,
        atpSpent: 12000,
        peakDps: 4200,
        dnaFromKills: 300,
        dnaFromWaves: 200,
        dnaFromBosses: 150,
        totalDnaEarned: 650,
        plasmidsFromBosses: 12,
        plasmidsFromMilestones: 20,
        totalPlasmidsEarned: 32,
        phenotype: 'nkCell',
        equippedMutagens: [{ id: 'cytotoxicSurge', level: 5, overclock: 2 }],
      },
      { strainName: 'Biofilm Marsh', highestWave: 55 },
    );
    expect(canvas.width).toBe(540);
    expect(canvas.height).toBe(960);
  });

  it('manages ambient hydrophone moods, volume clamping, mute, bloom SFX, and dispose cleanly', () => {
    const makeNode = () => ({
      type: 'sine',
      frequency: { value: 0, setTargetAtTime: vi.fn(), setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
      Q: { value: 0 },
      gain: { value: 0, setTargetAtTime: vi.fn(), setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
      threshold: { value: 0 },
      ratio: { value: 0 },
      connect: vi.fn(),
      disconnect: vi.fn(),
      start: vi.fn(),
      stop: vi.fn(),
    });

    const mockCtx = {
      state: 'running',
      currentTime: 1,
      sampleRate: 44100,
      destination: {},
      createDynamicsCompressor: vi.fn(() => makeNode()),
      createGain: vi.fn(() => makeNode()),
      createBiquadFilter: vi.fn(() => makeNode()),
      createOscillator: vi.fn(() => makeNode()),
      createBuffer: vi.fn(() => ({ getChannelData: () => new Float32Array(1024) })),
      resume: vi.fn(async () => {}),
    };

    const orig = (globalThis as unknown as { AudioContext?: unknown }).AudioContext;
    (globalThis as unknown as { AudioContext?: unknown }).AudioContext = function () {
      return mockCtx;
    };
    try {
      const sfx = new SoundEngine();
      sfx.setAmbientEnabled(true);
      sfx.setAmbientVolume(2.5);
      expect(sfx.getAmbientVolume()).toBe(1);
      expect(sfx.isAmbientEnabled()).toBe(true);
      sfx.unlock();
      sfx.setAmbientMood('combat');
      sfx.setAmbientMood('boss');
      sfx.setAmbientMood('dimmed');
      sfx.setMuted(true);
      sfx.playBloomCollect();
      sfx.dispose();
    } finally {
      (globalThis as unknown as { AudioContext?: unknown }).AudioContext = orig;
    }
  });
});
