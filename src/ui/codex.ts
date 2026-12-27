import { formatInt } from '../data/format';
import { getEquippedMutagenStates } from '../data/mutagens';
import { PATHOGEN_CODEX_META, PATHOGEN_TYPES } from '../data/strains';
import type { PathogenType, SaveData } from '../data/types';
import type { Simulation } from '../engine/simulation';
import { computeStatBreakdowns } from '../engine/stats';
import { drawPathogenPreview } from '../render/microbes';

export type CodexTab = 'specimens' | 'multipliers';

export interface CodexModalCallbacks {
  getSave: () => SaveData;
  getActiveSim: () => Simulation | null;
  onClose?: () => void;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

interface PreviewEntry {
  type: PathogenType;
  ctx: CanvasRenderingContext2D;
}

export class CodexModal {
  public readonly el: HTMLElement;
  private readonly tabSpecimensBtn: HTMLButtonElement;
  private readonly tabMultipliersBtn: HTMLButtonElement;
  private readonly bodyEl: HTMLElement;
  private readonly callbacks: CodexModalCallbacks;
  private activeTab: CodexTab = 'specimens';
  private rafId: number | null = null;
  private previews: PreviewEntry[] = [];
  private disposed = false;
  private readonly boundVisibility = (): void => {
    if (document.hidden) {
      this.stopRaf();
    } else if (this.isVisible() && this.activeTab === 'specimens') {
      this.startRaf();
    }
  };

  constructor(callbacks: CodexModalCallbacks) {
    this.callbacks = callbacks;
    this.el = document.createElement('div');
    this.el.className = 'modal-backdrop codex-backdrop hidden';
    this.el.id = 'codex-modal';
    this.el.innerHTML = `
      <div class="modal-card codex-modal-card" role="dialog" aria-modal="true" aria-labelledby="codex-title">
        <div class="modal-header">
          <div>
            <h2 class="modal-title" id="codex-title">Specimen Codex</h2>
            <div class="brand-subtitle">Microbe Intel &amp; Multiplier Inspector</div>
          </div>
          <button type="button" class="hud-btn" id="codex-close-btn" aria-label="Close Specimen Codex">✕</button>
        </div>
        <div class="codex-tabs" role="tablist">
          <button type="button" role="tab" class="codex-tab-btn active" id="codex-tab-specimens" aria-selected="true">Specimens</button>
          <button type="button" role="tab" class="codex-tab-btn" id="codex-tab-multipliers" aria-selected="false">Multipliers</button>
        </div>
        <div class="modal-body codex-body" id="codex-body"></div>
      </div>
    `;

    this.tabSpecimensBtn = this.el.querySelector('#codex-tab-specimens')!;
    this.tabMultipliersBtn = this.el.querySelector('#codex-tab-multipliers')!;
    this.bodyEl = this.el.querySelector('#codex-body')!;

    this.el.querySelector('#codex-close-btn')!.addEventListener('click', () => {
      this.hide();
      this.callbacks.onClose?.();
    });

    this.tabSpecimensBtn.addEventListener('click', () => this.switchTab('specimens'));
    this.tabMultipliersBtn.addEventListener('click', () => this.switchTab('multipliers'));

    if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
      document.addEventListener('visibilitychange', this.boundVisibility);
    }
  }

  public show(initialTab?: CodexTab): void {
    if (this.disposed) return;
    if (initialTab) this.activeTab = initialTab;
    this.syncTabButtons();
    this.el.classList.remove('hidden');
    this.renderCurrentTab();
  }

  public hide(): void {
    this.stopRaf();
    this.previews = [];
    this.el.classList.add('hidden');
  }

  public isVisible(): boolean {
    return !this.el.classList.contains('hidden');
  }

  public dispose(): void {
    this.disposed = true;
    this.stopRaf();
    this.previews = [];
    if (typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
      document.removeEventListener('visibilitychange', this.boundVisibility);
    }
  }

  private switchTab(tab: CodexTab): void {
    if (this.activeTab === tab && this.isVisible()) return;
    this.activeTab = tab;
    this.syncTabButtons();
    this.renderCurrentTab();
  }

  private syncTabButtons(): void {
    const isSpec = this.activeTab === 'specimens';
    this.tabSpecimensBtn.classList.toggle('active', isSpec);
    this.tabSpecimensBtn.setAttribute('aria-selected', String(isSpec));
    this.tabMultipliersBtn.classList.toggle('active', !isSpec);
    this.tabMultipliersBtn.setAttribute('aria-selected', String(!isSpec));
  }

  private renderCurrentTab(): void {
    this.stopRaf();
    this.previews = [];
    if (this.activeTab === 'specimens') {
      this.renderSpecimens();
    } else {
      this.renderMultipliers();
    }
  }

  private renderSpecimens(): void {
    const save = this.callbacks.getSave();
    const list = document.createElement('div');
    list.className = 'codex-specimen-list';

    for (const type of PATHOGEN_TYPES) {
      const meta = PATHOGEN_CODEX_META[type];
      const entry = save.codex[type];
      const discovered = Boolean(entry?.discovered);
      const kills = entry?.kills ?? 0;
      const seenWave = entry?.firstSeenWave ?? 0;

      const card = document.createElement('article');
      card.className = `codex-specimen-card${discovered ? ' discovered' : ' undiscovered'}`;
      card.dataset.pathogen = type;

      const rulesHtml = meta.specialRules
        .map((rule) => `<li>${escapeHtml(rule)}</li>`)
        .join('');

      card.innerHTML = `
        <div class="codex-preview-wrap" style="border-color:${meta.accentHex}55">
          <canvas class="codex-preview-canvas" width="64" height="64"></canvas>
        </div>
        <div class="codex-specimen-info">
          <div class="codex-specimen-head">
            <span class="codex-specimen-name" style="color:${meta.accentHex}">${escapeHtml(meta.name)}</span>
            <span class="codex-role-tag">${escapeHtml(meta.role)}</span>
          </div>
          <div class="codex-specimen-meta tabular">
            ${discovered ? `Kills: ${formatInt(kills)} · First Seen: W${seenWave}` : `Unseen · First Wave W${meta.minWave}+`}
          </div>
          <p class="codex-specimen-desc">${escapeHtml(meta.summary)}</p>
          <ul class="codex-rules-list">${rulesHtml}</ul>
          <div class="codex-counterplay"><strong>Counter:</strong> ${escapeHtml(meta.counterplay)}</div>
        </div>
      `;

      const canvas = card.querySelector('.codex-preview-canvas') as HTMLCanvasElement | null;
      if (canvas) {
        let ctx: CanvasRenderingContext2D | null = null;
        try {
          ctx = canvas.getContext('2d');
        } catch {
          ctx = null;
        }
        if (ctx) {
          this.previews.push({ type, ctx });
        }
      }

      list.appendChild(card);
    }

    this.bodyEl.innerHTML = '';
    this.bodyEl.appendChild(list);
    this.drawPreviewFrame(0);
    if (!document.hidden && this.isVisible()) {
      this.startRaf();
    }
  }

  private renderMultipliers(): void {
    const save = this.callbacks.getSave();
    const sim = this.callbacks.getActiveSim();

    const breakdowns = sim
      ? computeStatBreakdowns(
          {
            genomeLevels: sim.genomeLevels,
            runLevels: sim.runLevels,
            unlockedTraits: sim.unlockedTraits,
            researchLevels: sim.researchLevels,
            equippedMutagens: sim.equippedMutagens,
            activePerks: sim.activePerks,
            adrenalineActive: sim.adrenalineTimer > 0,
          },
          { latchedPhageCount: sim.getLatchedPhageCount() },
        )
      : computeStatBreakdowns({
          genomeLevels: save.genomeLevels,
          runLevels: {},
          unlockedTraits: save.unlockedTraits,
          researchLevels: save.researchLevels,
          equippedMutagens: getEquippedMutagenStates(save),
          activePerks: {},
          adrenalineActive: false,
        });

    const contextNote = sim
      ? `Live Run Telemetry · S${sim.strain.id} W${sim.wave}`
      : 'Genome Lab Base + Equipped Mutagens';

    const rowsHtml = breakdowns
      .map((row) => {
        const factorsHtml = row.factors
          .map(
            (f) =>
              `<span class="mult-factor-chip"><strong>${escapeHtml(f.source)}:</strong> ${escapeHtml(f.detail)}</span>`,
          )
          .join('');
        return `
          <div class="multiplier-row" data-stat="${row.statId}">
            <div class="multiplier-row-head">
              <span class="multiplier-row-label">${escapeHtml(row.label)}</span>
              <span class="multiplier-row-val tabular">${escapeHtml(row.formattedValue)}</span>
            </div>
            <div class="multiplier-factors">${factorsHtml}</div>
          </div>
        `;
      })
      .join('');

    this.bodyEl.innerHTML = `
      <div class="codex-mult-context">${contextNote}</div>
      <div class="multiplier-list">${rowsHtml}</div>
    `;
  }

  private drawPreviewFrame(timeSec: number): void {
    for (let i = 0; i < this.previews.length; i++) {
      const entry = this.previews[i];
      entry.ctx.clearRect(0, 0, 64, 64);
      drawPathogenPreview(entry.ctx, entry.type, timeSec, 32, 32, 56);
    }
  }

  private startRaf(): void {
    if (this.rafId !== null || this.previews.length === 0 || this.disposed) return;
    if (typeof requestAnimationFrame !== 'function') return;

    const tick = (nowMs: number): void => {
      if (!this.isVisible() || this.activeTab !== 'specimens' || document.hidden || this.disposed) {
        this.rafId = null;
        return;
      }
      this.drawPreviewFrame(nowMs * 0.001);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private stopRaf(): void {
    if (this.rafId !== null) {
      if (typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(this.rafId);
      }
      this.rafId = null;
    }
  }
}
