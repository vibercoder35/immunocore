import { formatInt } from '../data/format';
import type { Simulation } from '../engine/simulation';

const BURN_IN_SHIFT_MS = 25000;
const SHOW_WAKE_GUARD_MS = 250;

const SHIFT_OFFSETS: ReadonlyArray<readonly [number, number]> = [
  [0, 0],
  [12, -16],
  [-14, 14],
  [16, 12],
  [-10, -14],
];

export interface OledDimmerCallbacks {
  onWake: () => void;
}

export class OledDimmer {
  public readonly el: HTMLElement;
  private readonly vitalsEl: HTMLElement;
  private readonly waveEl: HTMLElement;
  private readonly hpEl: HTMLElement;
  private readonly atpEl: HTMLElement;
  private readonly dnaEl: HTMLElement;
  private readonly draftEl: HTMLElement;
  private readonly callbacks: OledDimmerCallbacks;
  private active = false;
  private shownAtMs = 0;
  private lastShiftBucket = -1;

  constructor(callbacks: OledDimmerCallbacks) {
    this.callbacks = callbacks;
    this.el = document.createElement('div');
    this.el.className = 'oled-dimmer-overlay hidden';
    this.el.id = 'oled-dimmer-overlay';
    this.el.setAttribute('role', 'button');
    this.el.setAttribute('tabindex', '0');
    this.el.setAttribute('aria-label', 'OLED dimmer active. Tap anywhere to wake display.');
    this.el.innerHTML = `
      <div class="dimmer-vitals" id="dimmer-vitals">
        <div class="dimmer-title">MICROSCOPY STANDBY</div>
        <div class="dimmer-grid">
          <div class="dimmer-stat">
            <span class="dimmer-label">Wave</span>
            <span class="dimmer-val tabular" id="dimmer-wave">W1</span>
          </div>
          <div class="dimmer-stat">
            <span class="dimmer-label">Integrity</span>
            <span class="dimmer-val tabular" id="dimmer-hp">0 / 0</span>
          </div>
          <div class="dimmer-stat">
            <span class="dimmer-label">ATP</span>
            <span class="dimmer-val atp tabular" id="dimmer-atp">⚡ 0</span>
          </div>
          <div class="dimmer-stat">
            <span class="dimmer-label">DNA</span>
            <span class="dimmer-val dna tabular" id="dimmer-dna">🧬 0</span>
          </div>
        </div>
        <div class="dimmer-draft hidden" id="dimmer-draft"></div>
        <div class="dimmer-hint">Simulation running · Tap anywhere to wake</div>
      </div>
    `;

    this.vitalsEl = this.el.querySelector('#dimmer-vitals')!;
    this.waveEl = this.el.querySelector('#dimmer-wave')!;
    this.hpEl = this.el.querySelector('#dimmer-hp')!;
    this.atpEl = this.el.querySelector('#dimmer-atp')!;
    this.dnaEl = this.el.querySelector('#dimmer-dna')!;
    this.draftEl = this.el.querySelector('#dimmer-draft')!;

    this.el.addEventListener('click', (e) => {
      e.stopPropagation();
      e.preventDefault();
      if (!this.active) return;
      if (this.nowMs() - this.shownAtMs < SHOW_WAKE_GUARD_MS) return;
      this.hide();
      this.callbacks.onWake();
    });

    this.el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') {
        e.stopPropagation();
        e.preventDefault();
        if (!this.active) return;
        this.hide();
        this.callbacks.onWake();
      }
    });
  }

  private nowMs(): number {
    return typeof performance !== 'undefined' && typeof performance.now === 'function'
      ? performance.now()
      : Date.now();
  }

  public show(sim: Simulation, totalBankedDna: number, nowMs: number = this.nowMs()): void {
    this.active = true;
    this.shownAtMs = nowMs;
    this.lastShiftBucket = -1;
    this.update(sim, totalBankedDna, nowMs);
    this.el.classList.remove('hidden');
  }

  public hide(): void {
    this.active = false;
    this.el.classList.add('hidden');
  }

  public isActive(): boolean {
    return this.active;
  }

  public update(sim: Simulation, totalBankedDna: number, nowMs: number = this.nowMs()): void {
    this.waveEl.textContent = `S${sim.strain.id} · W${sim.wave}`;
    this.hpEl.textContent = `${formatInt(sim.integrity)} / ${formatInt(sim.stats.maxIntegrity)}`;
    this.atpEl.textContent = `⚡ ${formatInt(sim.atp)}`;
    this.dnaEl.textContent = `🧬 ${formatInt(totalBankedDna + sim.dnaEarned)}`;

    const pending = sim.pendingDrafts.length;
    if (pending > 0) {
      this.draftEl.textContent = `${pending} Evolution Draft${pending > 1 ? 's' : ''} Ready`;
      this.draftEl.classList.remove('hidden');
    } else {
      this.draftEl.classList.add('hidden');
    }

    const bucket = Math.floor(Math.max(0, nowMs) / BURN_IN_SHIFT_MS);
    if (bucket !== this.lastShiftBucket) {
      this.lastShiftBucket = bucket;
      const [dx, dy] = SHIFT_OFFSETS[bucket % SHIFT_OFFSETS.length];
      this.vitalsEl.style.transform = `translate(${dx}px, ${dy}px)`;
    }
  }
}
