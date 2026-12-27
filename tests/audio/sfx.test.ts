import { afterEach, describe, expect, it, vi } from 'vitest';
import { SoundEngine } from '../../src/audio/sfx';

interface RecordedCall {
  node: string;
  method: string;
  args: unknown[];
}

function createFakeAudioContext(options?: {
  state?: AudioContextState;
  resumeImpl?: () => unknown;
  sampleRate?: number;
}) {
  const calls: RecordedCall[] = [];
  const oscillators: Array<{
    type: string;
    frequencyValues: number[];
    starts: number[];
    stops: number[];
  }> = [];
  const expRamps: Array<{ value: number; endTime: number }> = [];
  const setValues: Array<{ value: number; time: number }> = [];

  const makeParam = (initial: number, node: string, name: string, onSet?: (v: number) => void) => ({
    value: initial,
    setValueAtTime(v: number, t: number) {
      calls.push({ node, method: `${name}.setValueAtTime`, args: [v, t] });
      setValues.push({ value: v, time: t });
      onSet?.(v);
    },
    setTargetAtTime(v: number, t: number, tc: number) {
      calls.push({ node, method: `${name}.setTargetAtTime`, args: [v, t, tc] });
      setValues.push({ value: v, time: t });
      onSet?.(v);
    },
    exponentialRampToValueAtTime(v: number, endTime: number) {
      if (v <= 0 || !Number.isFinite(v)) {
        throw new RangeError(`Invalid exponentialRampToValueAtTime value: ${v}`);
      }
      calls.push({ node, method: `${name}.exponentialRampToValueAtTime`, args: [v, endTime] });
      expRamps.push({ value: v, endTime });
      onSet?.(v);
    },
  });

  const ctx = {
    state: options?.state ?? ('running' as AudioContextState),
    currentTime: 1.0,
    sampleRate: options?.sampleRate ?? 44100,
    destination: { kind: 'destination' },
    resume: vi.fn(() => {
      if (options?.resumeImpl) return options.resumeImpl();
      ctx.state = 'running';
      return Promise.resolve();
    }),
    createDynamicsCompressor: vi.fn(() => ({
      threshold: { value: 0 },
      ratio: { value: 1 },
      connect: vi.fn(),
    })),
    createGain: vi.fn(() => ({
      gain: makeParam(1, 'gain', 'gain'),
      connect: vi.fn(),
    })),
    createBiquadFilter: vi.fn(() => ({
      type: 'lowpass',
      Q: { value: 1 },
      frequency: makeParam(350, 'filter', 'frequency'),
      connect: vi.fn(),
    })),
    createBuffer: vi.fn((_channels: number, len: number) => ({
      getChannelData: () => new Float32Array(len),
    })),
    createBufferSource: vi.fn(() => ({
      buffer: null,
      connect: vi.fn(),
      start: vi.fn((t: number) => calls.push({ node: 'buffer', method: 'start', args: [t] })),
      stop: vi.fn((t: number) => calls.push({ node: 'buffer', method: 'stop', args: [t] })),
    })),
    createOscillator: vi.fn(() => {
      const rec = { type: 'sine', frequencyValues: [] as number[], starts: [] as number[], stops: [] as number[] };
      oscillators.push(rec);
      const osc = {
        get type() {
          return rec.type;
        },
        set type(v: string) {
          rec.type = v;
        },
        frequency: makeParam(440, 'osc', 'frequency', (v) => rec.frequencyValues.push(v)),
        connect: vi.fn(),
        start: vi.fn((t: number) => {
          rec.starts.push(t);
          calls.push({ node: 'osc', method: 'start', args: [t] });
        }),
        stop: vi.fn((t: number) => {
          rec.stops.push(t);
          calls.push({ node: 'osc', method: 'stop', args: [t] });
        }),
      };
      return osc;
    }),
  };

  return { ctx, calls, oscillators, expRamps, setValues };
}

describe('SoundEngine (#8 Audio Escalation)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('degrades cleanly in headless Node when AudioContext is missing', () => {
    const sfx = new SoundEngine();
    expect(() => {
      sfx.unlock();
      sfx.setMuted(false);
      sfx.setVolume(0.7);
      sfx.playShoot(false);
      sfx.playCrit();
      sfx.playLysis(true);
      sfx.playTCellSlice(false);
      sfx.playWavePulse();
      sfx.playUpgrade();
      sfx.playResponse();
      sfx.playCoreHit();
      sfx.playChainBounce(2);
      sfx.playLysisCascade(4, 2);
      sfx.playMitosisSwell();
      sfx.playBossSonar();
      sfx.playBossPhase('apexCombo');
      sfx.playDraftQueued();
      sfx.playPerkSelect();
    }).not.toThrow();
  });

  it('falls back to webkitAudioContext and handles throwing constructors & rejected resume()', async () => {
    vi.stubGlobal('AudioContext', class {
      constructor() {
        throw new Error('boom');
      }
    });
    const bad = new SoundEngine();
    expect(() => bad.unlock()).not.toThrow();
    expect(() => bad.playShoot()).not.toThrow();

    vi.unstubAllGlobals();
    const fake = createFakeAudioContext({
      state: 'suspended',
      resumeImpl: () => Promise.reject(new Error('blocked')),
    });
    vi.stubGlobal('webkitAudioContext', function MockCtor() {
      return fake.ctx;
    });
    const sfx = new SoundEngine();
    expect(() => sfx.unlock()).not.toThrow();
    expect(fake.ctx.resume).toHaveBeenCalledTimes(1);
    sfx.playShoot();
    expect(fake.oscillators.length).toBe(0);
    await Promise.resolve();
  });

  it('guards NaN volume, mute gating, and allows first call when performance.now() === 0', () => {
    const fake = createFakeAudioContext();
    vi.stubGlobal('AudioContext', function MockCtor() {
      return fake.ctx;
    });
    vi.spyOn(performance, 'now').mockReturnValue(0);

    const sfx = new SoundEngine();
    sfx.unlock();
    sfx.setVolume(Number.NaN);
    expect(sfx.getVolume()).toBe(0);
    sfx.playShoot();
    expect(fake.oscillators.length).toBe(0);

    sfx.setVolume(0.6);
    sfx.setMuted(true);
    expect(sfx.isMuted()).toBe(true);
    sfx.playShoot();
    expect(fake.oscillators.length).toBe(0);

    sfx.setMuted(false);
    sfx.playShoot();
    expect(fake.oscillators.length).toBe(1);
    sfx.playShoot(); // throttled at same t=0
    expect(fake.oscillators.length).toBe(1);
  });

  it('steps playChainBounce pitch strictly upward across hops 0..8 and clamps hostile inputs', () => {
    const fake = createFakeAudioContext();
    vi.stubGlobal('AudioContext', function MockCtor() {
      return fake.ctx;
    });
    let now = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => {
      now += 100;
      return now;
    });

    const sfx = new SoundEngine();
    sfx.unlock();
    const baseFreqs: number[] = [];
    for (let hop = 0; hop <= 8; hop++) {
      const before = fake.oscillators.length;
      sfx.playChainBounce(hop);
      expect(fake.oscillators.length).toBeGreaterThan(before);
      baseFreqs.push(fake.oscillators[before].frequencyValues[0]);
    }
    for (let i = 1; i < baseFreqs.length; i++) {
      expect(baseFreqs[i]).toBeGreaterThan(baseFreqs[i - 1]);
    }

    const bNeg = fake.oscillators.length;
    sfx.playChainBounce(-99);
    expect(fake.oscillators[bNeg].frequencyValues[0]).toBeCloseTo(baseFreqs[0], 2);

    const bInf = fake.oscillators.length;
    sfx.playChainBounce(Infinity);
    expect(fake.oscillators[bInf].frequencyValues[0]).toBeCloseTo(baseFreqs[8], 2);

    const bNan = fake.oscillators.length;
    sfx.playChainBounce(Number.NaN);
    expect(fake.oscillators[bNan].frequencyValues[0]).toBeCloseTo(baseFreqs[0], 2);
  });

  it('caps playLysisCascade voices, plays distinct boss phase/swell/sonar/draft cues, and keeps AudioParams valid', () => {
    const fake = createFakeAudioContext();
    vi.stubGlobal('AudioContext', function MockCtor() {
      return fake.ctx;
    });
    let now = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => {
      now += 1000;
      return now;
    });

    const sfx = new SoundEngine();
    sfx.unlock();

    // Boss lysis includes resonant swell layer (sub + swell = 2 oscillators)
    const beforeBoss = fake.oscillators.length;
    sfx.playLysis(true);
    expect(fake.oscillators.length - beforeBoss).toBe(2);

    const beforeReg = fake.oscillators.length;
    sfx.playLysis(false);
    expect(fake.oscillators.length - beforeReg).toBe(0);

    // Lysis Cascade voice count bounded even on Infinity
    const beforeCascade = fake.oscillators.length;
    sfx.playLysisCascade(Infinity, Infinity);
    expect(fake.oscillators.length - beforeCascade).toBeLessThanOrEqual(5);

    // Invalid / 'none' boss phase is a no-op
    const beforeNone = fake.oscillators.length;
    sfx.playBossPhase('none');
    expect(fake.oscillators.length).toBe(beforeNone);

    // Distinct cues fire cleanly
    sfx.playBossPhase('viralShed');
    sfx.playBossPhase('carapaceHarden');
    sfx.playBossPhase('apexCombo');
    sfx.playMitosisSwell();
    sfx.playBossSonar();
    sfx.playDraftQueued();
    sfx.playPerkSelect();

    for (const osc of fake.oscillators) {
      expect(osc.starts.length).toBe(1);
      expect(osc.stops.length).toBe(1);
      expect(osc.stops[0]).toBeGreaterThan(osc.starts[0]);
      for (const f of osc.frequencyValues) {
        expect(Number.isFinite(f)).toBe(true);
        expect(f).toBeGreaterThan(0);
      }
    }
    for (const r of fake.expRamps) {
      expect(Number.isFinite(r.value)).toBe(true);
      expect(r.value).toBeGreaterThan(0);
    }
    for (const s of fake.setValues) {
      expect(Number.isFinite(s.value)).toBe(true);
    }
  });
});
