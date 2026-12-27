import type { BossPhaseKind } from '../data/types';

/**
 * Synthesized Web Audio API sound effects with lazy unlock, dynamic compression,
 * per-event rate limiting, pitch-stepping escalation, mute toggle, and master volume.
 * Zero external audio assets required.
 */

const CHAIN_BOUNCE_SEMITONES = [0, 2, 4, 7, 9, 12, 14, 16, 19] as const;

function clampInt(value: number, min: number, max: number, nanFallback = min): number {
  if (Number.isNaN(value)) return nanFallback;
  if (!Number.isFinite(value)) return value > 0 ? max : min;
  return Math.max(min, Math.min(max, Math.floor(value)));
}

function safeNow(): number {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

export type AmbientMood = 'lab' | 'combat' | 'boss' | 'dimmed';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private ambientGain: GainNode | null = null;
  private ambientFilter: BiquadFilterNode | null = null;
  private ambientOscA: OscillatorNode | null = null;
  private ambientOscB: OscillatorNode | null = null;
  private ambientLfo: OscillatorNode | null = null;
  private ambientLfoGain: GainNode | null = null;
  private ambientEnabled = false;
  private ambientVolume = 0.25;
  private ambientMood: AmbientMood = 'lab';
  private muted = false;
  private volume = 0.5;
  private readonly lastPlayed = new Map<string, number>();

  public isMuted(): boolean {
    return this.muted;
  }

  public getVolume(): number {
    return this.volume;
  }

  public isAmbientEnabled(): boolean {
    return this.ambientEnabled;
  }

  public getAmbientVolume(): number {
    return this.ambientVolume;
  }

  public setAmbientEnabled(enabled: boolean): void {
    this.ambientEnabled = Boolean(enabled);
    if (this.ambientEnabled && this.ctx && !this.ambientOscA) {
      this.ensureAmbientNodes();
    }
    this.syncAmbientParams();
  }

  public setAmbientVolume(vol: number): void {
    this.ambientVolume = Number.isNaN(vol) ? 0 : Math.max(0, Math.min(1, vol));
    this.syncAmbientParams();
  }

  public setAmbientMood(mood: AmbientMood): void {
    this.ambientMood = mood;
    this.syncAmbientParams();
  }

  public dispose(): void {
    for (const osc of [this.ambientOscA, this.ambientOscB, this.ambientLfo]) {
      if (osc) {
        try {
          osc.stop();
          osc.disconnect();
        } catch {
          // Ignore teardown errors on mock/closed contexts
        }
      }
    }
    for (const node of [this.ambientLfoGain, this.ambientFilter, this.ambientGain]) {
      if (node) {
        try {
          node.disconnect();
        } catch {
          // Ignore teardown errors
        }
      }
    }
    this.ambientOscA = null;
    this.ambientOscB = null;
    this.ambientLfo = null;
    this.ambientLfoGain = null;
    this.ambientFilter = null;
    this.ambientGain = null;
  }

  private ensureAmbientNodes(): void {
    if (!this.ctx || !this.masterGain || this.ambientOscA) return;
    try {
      const ctx = this.ctx;
      const t = Number.isFinite(ctx.currentTime) ? ctx.currentTime : 0;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 180;
      filter.Q.value = 1.4;

      const ambientGain = ctx.createGain();
      ambientGain.gain.value = 0;

      const oscA = ctx.createOscillator();
      oscA.type = 'sine';
      oscA.frequency.value = 55;

      const oscB = ctx.createOscillator();
      oscB.type = 'triangle';
      oscB.frequency.value = 82.5;

      const oscBGain = ctx.createGain();
      oscBGain.gain.value = 0.28;

      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 0.38; // synced to core breathing cadence
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 48;

      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      oscA.connect(filter);
      oscB.connect(oscBGain);
      oscBGain.connect(filter);
      filter.connect(ambientGain);
      ambientGain.connect(this.masterGain);

      oscA.start(t);
      oscB.start(t);
      lfo.start(t);

      this.ambientFilter = filter;
      this.ambientGain = ambientGain;
      this.ambientOscA = oscA;
      this.ambientOscB = oscB;
      this.ambientLfo = lfo;
      this.ambientLfoGain = lfoGain;
    } catch {
      this.dispose();
    }
  }

  private syncAmbientParams(): void {
    if (!this.ctx || !this.ambientGain || !this.ambientFilter) return;
    if (!Number.isFinite(this.ctx.currentTime)) return;
    try {
      const t = this.ctx.currentTime;
      const active =
        this.ambientEnabled && !this.muted && this.ambientMood !== 'dimmed' && this.ambientVolume > 0.005;
      const moodScale =
        this.ambientMood === 'boss' ? 1.0 : this.ambientMood === 'combat' ? 0.72 : 0.45;
      const targetGain = active ? Math.min(0.18, this.ambientVolume * 0.18 * moodScale) : 0;
      const targetCutoff =
        this.ambientMood === 'boss' ? 360 : this.ambientMood === 'combat' ? 250 : 165;
      this.ambientGain.gain.setTargetAtTime(targetGain, t, 0.22);
      this.ambientFilter.frequency.setTargetAtTime(targetCutoff, t, 0.35);
      if (this.ambientOscB) {
        const targetPitchB = this.ambientMood === 'boss' ? 87.31 : 82.5;
        this.ambientOscB.frequency.setTargetAtTime(targetPitchB, t, 0.4);
      }
    } catch {
      // Ignore mock/closed context errors
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = Boolean(muted);
    if (this.masterGain && this.ctx && Number.isFinite(this.ctx.currentTime)) {
      try {
        this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.02);
      } catch {
        // Ignore mock/closed context errors
      }
    }
    this.syncAmbientParams();
  }

  public setVolume(vol: number): void {
    this.volume = Number.isNaN(vol) ? 0 : Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx && !this.muted && Number.isFinite(this.ctx.currentTime)) {
      try {
        this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.02);
      } catch {
        // Ignore mock/closed context errors
      }
    }
    this.syncAmbientParams();
  }

  public unlock(): void {
    const scope = (typeof window !== 'undefined' ? window : globalThis) as unknown as {
      AudioContext?: typeof AudioContext;
      webkitAudioContext?: typeof AudioContext;
    };
    if (!this.ctx) {
      const AudioCtor = scope?.AudioContext || scope?.webkitAudioContext;
      if (!AudioCtor) return;
      try {
        const ctx = new AudioCtor();
        const compressor = ctx.createDynamicsCompressor();
        compressor.threshold.value = -16;
        compressor.ratio.value = 6;
        const masterGain = ctx.createGain();
        masterGain.gain.value = this.muted ? 0 : this.volume;
        compressor.connect(masterGain);
        masterGain.connect(ctx.destination);
        this.ctx = ctx;
        this.compressor = compressor;
        this.masterGain = masterGain;
        this.noiseBuffer = this.createNoiseBuffer(ctx);
        if (this.ambientEnabled) {
          this.ensureAmbientNodes();
        }
        this.syncAmbientParams();
      } catch {
        this.ctx = null;
        this.compressor = null;
        this.masterGain = null;
        this.noiseBuffer = null;
        return;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      try {
        const res = this.ctx.resume();
        if (res && typeof (res as Promise<void>).catch === 'function') {
          (res as Promise<void>).catch(() => {});
        }
      } catch {
        // Ignore synchronous resume errors
      }
    }
    if (this.ambientEnabled && this.ctx && !this.ambientOscA) {
      this.ensureAmbientNodes();
      this.syncAmbientParams();
    }
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer | null {
    try {
      if (!Number.isFinite(ctx.sampleRate) || ctx.sampleRate <= 0) return null;
      const len = Math.max(1, Math.floor(ctx.sampleRate * 0.25));
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      return buf;
    } catch {
      return null;
    }
  }

  private canPlay(key: string, minIntervalMs: number): boolean {
    if (this.muted || !Number.isFinite(this.volume) || this.volume <= 0.01) return false;
    if (!this.ctx || this.ctx.state !== 'running' || !this.compressor) return false;
    if (!Number.isFinite(this.ctx.currentTime)) return false;
    const now = safeNow();
    const prev = this.lastPlayed.get(key);
    if (prev !== undefined && now >= prev && now - prev < minIntervalMs) return false;
    this.lastPlayed.set(key, now);
    return true;
  }

  public playShoot(isMultishot = false): void {
    if (!this.canPlay('shoot', 70)) return;
    try {
      const ctx = this.ctx!;
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const base = isMultishot ? 640 : 520 + (Math.random() - 0.5) * 45;
      osc.frequency.setValueAtTime(base, t);
      osc.frequency.exponentialRampToValueAtTime(210, t + 0.065);
      gain.gain.setValueAtTime(0.06, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
      osc.connect(gain);
      gain.connect(this.compressor!);
      osc.start(t);
      osc.stop(t + 0.075);
    } catch {
      // Ignore audio errors
    }
  }

  public playCrit(): void {
    if (!this.canPlay('crit', 100)) return;
    try {
      const ctx = this.ctx!;
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(980, t);
      osc.frequency.exponentialRampToValueAtTime(1480, t + 0.09);
      gain.gain.setValueAtTime(0.085, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      osc.connect(gain);
      gain.connect(this.compressor!);
      osc.start(t);
      osc.stop(t + 0.145);
    } catch {
      // Ignore audio errors
    }
  }

  public playLysis(isBoss = false): void {
    if (!this.canPlay(isBoss ? 'bossLysis' : 'lysis', isBoss ? 120 : 65)) return;
    try {
      const ctx = this.ctx!;
      const t = ctx.currentTime;
      if (this.noiseBuffer) {
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(isBoss ? 260 : 680 + Math.random() * 260, t);
        filter.frequency.exponentialRampToValueAtTime(isBoss ? 75 : 220, t + (isBoss ? 0.24 : 0.08));
        filter.Q.value = isBoss ? 1.8 : 2.6;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(isBoss ? 0.2 : 0.07, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + (isBoss ? 0.25 : 0.09));
        src.connect(filter);
        filter.connect(gain);
        gain.connect(this.compressor!);
        src.start(t);
        src.stop(t + (isBoss ? 0.26 : 0.095));
      }
      if (isBoss) {
        const sub = ctx.createOscillator();
        const sGain = ctx.createGain();
        sub.type = 'sine';
        sub.frequency.setValueAtTime(140, t);
        sub.frequency.exponentialRampToValueAtTime(42, t + 0.35);
        sGain.gain.setValueAtTime(0.22, t);
        sGain.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
        sub.connect(sGain);
        sGain.connect(this.compressor!);
        sub.start(t);
        sub.stop(t + 0.4);

        // Resonant bass swell layer for boss kills
        const swell = ctx.createOscillator();
        const swellFilter = ctx.createBiquadFilter();
        const swellGain = ctx.createGain();
        swell.type = 'triangle';
        swell.frequency.setValueAtTime(92, t);
        swell.frequency.exponentialRampToValueAtTime(54, t + 0.46);
        swellFilter.type = 'lowpass';
        swellFilter.Q.value = 3.5;
        swellFilter.frequency.setValueAtTime(420, t);
        swellFilter.frequency.exponentialRampToValueAtTime(110, t + 0.46);
        swellGain.gain.setValueAtTime(0.001, t);
        swellGain.gain.exponentialRampToValueAtTime(0.14, t + 0.07);
        swellGain.gain.exponentialRampToValueAtTime(0.001, t + 0.48);
        swell.connect(swellFilter);
        swellFilter.connect(swellGain);
        swellGain.connect(this.compressor!);
        swell.start(t);
        swell.stop(t + 0.5);
      }
    } catch {
      // Ignore audio errors
    }
  }

  public playTCellSlice(isBoss = false): void {
    if (!this.canPlay('slice', 90)) return;
    try {
      const ctx = this.ctx!;
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      const filter = ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.value = 1200;
      osc.frequency.setValueAtTime(isBoss ? 820 : 1280, t);
      osc.frequency.exponentialRampToValueAtTime(420, t + 0.06);
      gain.gain.setValueAtTime(0.045, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.065);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.compressor!);
      osc.start(t);
      osc.stop(t + 0.07);
    } catch {
      // Ignore audio errors
    }
  }

  public playWavePulse(): void {
    if (!this.canPlay('wave', 400)) return;
    try {
      const ctx = this.ctx!;
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(220, t);
      osc.frequency.exponentialRampToValueAtTime(440, t + 0.28);
      gain.gain.setValueAtTime(0.08, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
      osc.connect(gain);
      gain.connect(this.compressor!);
      osc.start(t);
      osc.stop(t + 0.4);
    } catch {
      // Ignore audio errors
    }
  }

  public playUpgrade(): void {
    if (!this.canPlay('upgrade', 55)) return;
    try {
      const ctx = this.ctx!;
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(440, t);
      osc.frequency.setValueAtTime(660, t + 0.045);
      gain.gain.setValueAtTime(0.085, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      osc.connect(gain);
      gain.connect(this.compressor!);
      osc.start(t);
      osc.stop(t + 0.125);
    } catch {
      // Ignore audio errors
    }
  }

  public playResponse(): void {
    if (!this.canPlay('response', 250)) return;
    try {
      const ctx = this.ctx!;
      const t = ctx.currentTime;
      [330, 495, 660].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        const st = t + idx * 0.04;
        osc.frequency.setValueAtTime(freq, st);
        osc.frequency.exponentialRampToValueAtTime(freq * 1.15, st + 0.22);
        gain.gain.setValueAtTime(0.06, st);
        gain.gain.exponentialRampToValueAtTime(0.001, st + 0.26);
        osc.connect(gain);
        gain.connect(this.compressor!);
        osc.start(st);
        osc.stop(st + 0.27);
      });
    } catch {
      // Ignore audio errors
    }
  }

  public playCoreHit(): void {
    if (!this.canPlay('hit', 140)) return;
    try {
      const ctx = this.ctx!;
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(135, t);
      osc.frequency.exponentialRampToValueAtTime(52, t + 0.1);
      gain.gain.setValueAtTime(0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
      osc.connect(gain);
      gain.connect(this.compressor!);
      osc.start(t);
      osc.stop(t + 0.12);
    } catch {
      // Ignore audio errors
    }
  }

  public playChainBounce(hopIndex: number): void {
    if (!this.canPlay('chainBounce', 38)) return;
    try {
      const ctx = this.ctx!;
      const t = ctx.currentTime;
      const hop = clampInt(hopIndex, 0, 8, 0);
      const baseFreq = 587.33 * Math.pow(2, CHAIN_BOUNCE_SEMITONES[hop] / 12);

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq, t);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.04, t + 0.095);
      gain.gain.setValueAtTime(0.055 + hop * 0.003, t);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.12);
      osc.connect(gain);
      gain.connect(this.compressor!);
      osc.start(t);
      osc.stop(t + 0.13);

      const shimmer = ctx.createOscillator();
      const sGain = ctx.createGain();
      shimmer.type = 'triangle';
      shimmer.frequency.setValueAtTime(baseFreq * 1.5, t);
      sGain.gain.setValueAtTime(0.02, t);
      sGain.gain.exponentialRampToValueAtTime(0.0008, t + 0.085);
      shimmer.connect(sGain);
      sGain.connect(this.compressor!);
      shimmer.start(t);
      shimmer.stop(t + 0.09);
    } catch {
      // Ignore audio errors
    }
  }

  public playLysisCascade(targetsHit: number, killsInBurst: number): void {
    if (!this.canPlay('lysisCascade', 85)) return;
    try {
      const ctx = this.ctx!;
      const t = ctx.currentTime;
      const hits = clampInt(targetsHit, 0, 12, 0);
      const kills = clampInt(killsInBurst, 0, 12, 0);
      const steps = Math.max(1, Math.min(4, 1 + Math.floor(hits / 2) + Math.min(2, kills)));
      const baseFreq = 360 + hits * 24 + kills * 38;
      const peakGain = Math.min(0.09, 0.052 + kills * 0.005);

      for (let i = 0; i < steps; i++) {
        const st = t + i * 0.028;
        const freq = baseFreq * Math.pow(1.18, i);
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, st);
        filter.type = 'bandpass';
        filter.Q.value = 3.2;
        filter.frequency.setValueAtTime(freq, st);
        filter.frequency.exponentialRampToValueAtTime(freq * 1.15, st + 0.14);
        gain.gain.setValueAtTime(peakGain, st);
        gain.gain.exponentialRampToValueAtTime(0.0008, st + 0.14);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.compressor!);
        osc.start(st);
        osc.stop(st + 0.15);
      }

      if (kills >= 2) {
        const bloom = ctx.createOscillator();
        const bGain = ctx.createGain();
        bloom.type = 'sine';
        bloom.frequency.setValueAtTime(165, t);
        bloom.frequency.exponentialRampToValueAtTime(220, t + 0.18);
        bGain.gain.setValueAtTime(0.055, t);
        bGain.gain.exponentialRampToValueAtTime(0.0008, t + 0.18);
        bloom.connect(bGain);
        bGain.connect(this.compressor!);
        bloom.start(t);
        bloom.stop(t + 0.19);
      }
    } catch {
      // Ignore audio errors
    }
  }

  public playMitosisSwell(): void {
    if (!this.canPlay('mitosis', 400)) return;
    try {
      const ctx = this.ctx!;
      const t = ctx.currentTime;

      const sub = ctx.createOscillator();
      const sGain = ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(58, t);
      sub.frequency.exponentialRampToValueAtTime(116, t + 0.22);
      sub.frequency.exponentialRampToValueAtTime(72, t + 0.56);
      sGain.gain.setValueAtTime(0.001, t);
      sGain.gain.exponentialRampToValueAtTime(0.24, t + 0.16);
      sGain.gain.exponentialRampToValueAtTime(0.001, t + 0.6);
      sub.connect(sGain);
      sGain.connect(this.compressor!);
      sub.start(t);
      sub.stop(t + 0.62);

      const body = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const bGain = ctx.createGain();
      body.type = 'triangle';
      body.frequency.setValueAtTime(116, t);
      body.frequency.exponentialRampToValueAtTime(232, t + 0.52);
      filter.type = 'lowpass';
      filter.Q.value = 4.2;
      filter.frequency.setValueAtTime(180, t);
      filter.frequency.exponentialRampToValueAtTime(960, t + 0.22);
      filter.frequency.exponentialRampToValueAtTime(260, t + 0.54);
      bGain.gain.setValueAtTime(0.001, t);
      bGain.gain.exponentialRampToValueAtTime(0.13, t + 0.18);
      bGain.gain.exponentialRampToValueAtTime(0.001, t + 0.56);
      body.connect(filter);
      filter.connect(bGain);
      bGain.connect(this.compressor!);
      body.start(t);
      body.stop(t + 0.58);

      [
        { freq: 440, offset: 0.14 },
        { freq: 660, offset: 0.22 },
      ].forEach((n) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        const st = t + n.offset;
        osc.frequency.setValueAtTime(n.freq, st);
        gain.gain.setValueAtTime(0.055, st);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
        osc.connect(gain);
        gain.connect(this.compressor!);
        osc.start(st);
        osc.stop(t + 0.56);
      });
    } catch {
      // Ignore audio errors
    }
  }

  public playBossSonar(): void {
    if (!this.canPlay('bossSonar', 900)) return;
    try {
      const ctx = this.ctx!;
      const t = ctx.currentTime;

      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(196, t);
      osc.frequency.exponentialRampToValueAtTime(184, t + 0.38);
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      filter.Q.value = 2.5;
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.exponentialRampToValueAtTime(0.042, t + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.44);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.compressor!);
      osc.start(t);
      osc.stop(t + 0.46);

      const echo = ctx.createOscillator();
      const eGain = ctx.createGain();
      echo.type = 'sine';
      echo.frequency.setValueAtTime(392, t + 0.14);
      eGain.gain.setValueAtTime(0.001, t + 0.14);
      eGain.gain.exponentialRampToValueAtTime(0.016, t + 0.17);
      eGain.gain.exponentialRampToValueAtTime(0.0008, t + 0.46);
      echo.connect(eGain);
      eGain.connect(this.compressor!);
      echo.start(t + 0.14);
      echo.stop(t + 0.48);
    } catch {
      // Ignore audio errors
    }
  }

  public playBossPhase(kind: BossPhaseKind): void {
    if (kind !== 'viralShed' && kind !== 'carapaceHarden' && kind !== 'apexCombo') {
      return;
    }
    if (!this.canPlay('bossPhase', 250)) return;
    try {
      const ctx = this.ctx!;
      const t = ctx.currentTime;

      if (kind === 'viralShed') {
        [340, 480, 680].forEach((freq, idx) => {
          const st = t + idx * 0.055;
          const osc = ctx.createOscillator();
          const filter = ctx.createBiquadFilter();
          const gain = ctx.createGain();
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(freq, st);
          osc.frequency.exponentialRampToValueAtTime(freq * 1.25, st + 0.11);
          filter.type = 'bandpass';
          filter.Q.value = 3.0;
          filter.frequency.value = freq * 1.2;
          gain.gain.setValueAtTime(0.065, st);
          gain.gain.exponentialRampToValueAtTime(0.0008, st + 0.11);
          osc.connect(filter);
          filter.connect(gain);
          gain.connect(this.compressor!);
          osc.start(st);
          osc.stop(st + 0.12);
        });
      } else if (kind === 'carapaceHarden') {
        const drop = ctx.createOscillator();
        const dGain = ctx.createGain();
        drop.type = 'triangle';
        drop.frequency.setValueAtTime(210, t);
        drop.frequency.exponentialRampToValueAtTime(96, t + 0.26);
        dGain.gain.setValueAtTime(0.13, t);
        dGain.gain.exponentialRampToValueAtTime(0.0008, t + 0.26);
        drop.connect(dGain);
        dGain.connect(this.compressor!);
        drop.start(t);
        drop.stop(t + 0.27);

        const clang = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const cGain = ctx.createGain();
        clang.type = 'square';
        clang.frequency.setValueAtTime(420, t);
        clang.frequency.exponentialRampToValueAtTime(315, t + 0.24);
        filter.type = 'lowpass';
        filter.frequency.value = 750;
        filter.Q.value = 5.0;
        cGain.gain.setValueAtTime(0.065, t);
        cGain.gain.exponentialRampToValueAtTime(0.0008, t + 0.24);
        clang.connect(filter);
        filter.connect(cGain);
        cGain.connect(this.compressor!);
        clang.start(t);
        clang.stop(t + 0.25);
      } else {
        const sub = ctx.createOscillator();
        const sGain = ctx.createGain();
        sub.type = 'sine';
        sub.frequency.setValueAtTime(120, t);
        sub.frequency.exponentialRampToValueAtTime(64, t + 0.36);
        sGain.gain.setValueAtTime(0.001, t);
        sGain.gain.exponentialRampToValueAtTime(0.15, t + 0.06);
        sGain.gain.exponentialRampToValueAtTime(0.0008, t + 0.38);
        sub.connect(sGain);
        sGain.connect(this.compressor!);
        sub.start(t);
        sub.stop(t + 0.4);

        [
          { start: 380, end: 570, offset: 0 },
          { start: 570, end: 855, offset: 0.06 },
        ].forEach((n) => {
          const st = t + n.offset;
          const osc = ctx.createOscillator();
          const filter = ctx.createBiquadFilter();
          const gain = ctx.createGain();
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(n.start, st);
          osc.frequency.exponentialRampToValueAtTime(n.end, st + 0.22);
          filter.type = 'bandpass';
          filter.frequency.value = n.end;
          filter.Q.value = 2.8;
          gain.gain.setValueAtTime(0.06, st);
          gain.gain.exponentialRampToValueAtTime(0.0008, st + 0.22);
          osc.connect(filter);
          filter.connect(gain);
          gain.connect(this.compressor!);
          osc.start(st);
          osc.stop(st + 0.23);
        });
      }
    } catch {
      // Ignore audio errors
    }
  }

  public playDraftQueued(): void {
    if (!this.canPlay('draftQueued', 300)) return;
    try {
      const ctx = this.ctx!;
      const t = ctx.currentTime;
      [
        { freq: 523.25, offset: 0 },
        { freq: 783.99, offset: 0.075 },
      ].forEach((n) => {
        const st = t + n.offset;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(n.freq, st);
        gain.gain.setValueAtTime(0.001, st);
        gain.gain.exponentialRampToValueAtTime(0.048, st + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.0008, st + 0.32);
        osc.connect(gain);
        gain.connect(this.compressor!);
        osc.start(st);
        osc.stop(st + 0.33);
      });
    } catch {
      // Ignore audio errors
    }
  }

  public playPerkSelect(): void {
    if (!this.canPlay('perkSelect', 120)) return;
    try {
      const ctx = this.ctx!;
      const t = ctx.currentTime;
      [523.25, 659.25, 1046.5].forEach((freq, idx) => {
        const st = t + idx * 0.045;
        const dur = idx === 2 ? 0.26 : 0.18;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, st);
        gain.gain.setValueAtTime(0.075, st);
        gain.gain.exponentialRampToValueAtTime(0.0008, st + dur);
        osc.connect(gain);
        gain.connect(this.compressor!);
        osc.start(st);
        osc.stop(st + dur + 0.01);
      });

      const shimmer = ctx.createOscillator();
      const sGain = ctx.createGain();
      shimmer.type = 'sine';
      shimmer.frequency.setValueAtTime(2093, t + 0.09);
      sGain.gain.setValueAtTime(0.03, t + 0.09);
      sGain.gain.exponentialRampToValueAtTime(0.0008, t + 0.3);
      shimmer.connect(sGain);
      sGain.connect(this.compressor!);
      shimmer.start(t + 0.09);
      shimmer.stop(t + 0.31);
    } catch {
      // Ignore audio errors
    }
  }

  public playBloomCollect(): void {
    if (!this.canPlay('bloomCollect', 90)) return;
    try {
      const ctx = this.ctx!;
      const t = ctx.currentTime;
      [659.25, 987.77, 1318.5].forEach((freq, idx) => {
        const st = t + idx * 0.035;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, st);
        osc.frequency.exponentialRampToValueAtTime(freq * 1.06, st + 0.14);
        gain.gain.setValueAtTime(0.06, st);
        gain.gain.exponentialRampToValueAtTime(0.0008, st + 0.18);
        osc.connect(gain);
        gain.connect(this.compressor!);
        osc.start(st);
        osc.stop(st + 0.19);
      });
    } catch {
      // Ignore audio errors
    }
  }
}
