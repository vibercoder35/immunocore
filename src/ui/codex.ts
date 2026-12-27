import { formatDuration, formatInt } from '../data/format';
import { getMemoryProgress, MEMORY_LABELS } from '../data/memory';
import { getEquippedMutagenStates, MUTAGEN_MAP } from '../data/mutagens';
import { CORE_PHENOTYPE_MAP } from '../data/phenotypes';
import { PATHOGEN_CODEX_META, PATHOGEN_TYPES } from '../data/strains';
import type { PathogenType, RunHistoryEntry, SaveData } from '../data/types';
import type { Simulation } from '../engine/simulation';
import { computeStatBreakdowns } from '../engine/stats';
import { drawPathogenPreview } from '../render/microbes';

export type CodexTab = 'specimens' | 'multipliers' | 'history';

const ROMAN_RANKS = ['0', 'I', 'II', 'III', 'IV', 'V'] as const;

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

function renderSparklineSvg(entries: RunHistoryEntry[]): string {
  if (entries.length === 0) return '';
  const chronological = [...entries].reverse();
  const vals = chronological.map((e) => (Number.isFinite(e.dnaPerMin) ? e.dnaPerMin : 0));
  const maxVal = Math.max(1, ...vals);
  const w = 280;
  const h = 44;
  const pad = 4;
  const pts = vals
    .map((v, i) => {
      const x =
        vals.length === 1
          ? w / 2
          : pad + (i / (vals.length - 1)) * (w - pad * 2);
      const y = h - pad - (v / maxVal) * (h - pad * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return `
    <div class="history-sparkline-wrap">
      <div class="history-sparkline-head">
        <span>DNA/min Trend (${chronological.length} runs)</span>
        <span class="tabular">Peak ${maxVal.toFixed(1)}</span>
      </div>
      <svg class="history-sparkline" viewBox="0 0 ${w} ${h}" role="img" aria-label="DNA per minute sparkline">
        <polyline fill="none" stroke="#38e8d6" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" points="${pts}" />
      </svg>
    </div>
  `;
}

interface PreviewEntry {
  type: PathogenType;
  ctx: CanvasRenderingContext2D;
}

export class CodexModal {
  public readonly el: HTMLElement;
  private readonly tabSpecimensBtn: HTMLButtonElement;
  private readonly tabMultipliersBtn: HTMLButtonElement;
  private readonly tabHistoryBtn: HTMLButtonElement;
  private readonly bodyEl: HTMLElement;
  private readonly callbacks: CodexModalCallbacks;
  private activeTab: CodexTab = 'specimens';
  private historyStrainFilter: number = 0; // 0 = All
  private selectedHistoryId: number | null = null;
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
            <div class="brand-subtitle">Intel · Multipliers · Culture Log</div>
          </div>
          <button type="button" class="hud-btn" id="codex-close-btn" aria-label="Close Specimen Codex">✕</button>
        </div>
        <div class="codex-tabs" role="tablist">
          <button type="button" role="tab" class="codex-tab-btn active" id="codex-tab-specimens" aria-selected="true">Specimens</button>
          <button type="button" role="tab" class="codex-tab-btn" id="codex-tab-multipliers" aria-selected="false">Multipliers</button>
          <button type="button" role="tab" class="codex-tab-btn" id="codex-tab-history" aria-selected="false">History</button>
        </div>
        <div class="modal-body codex-body" id="codex-body"></div>
      </div>
    `;

    this.tabSpecimensBtn = this.el.querySelector('#codex-tab-specimens')!;
    this.tabMultipliersBtn = this.el.querySelector('#codex-tab-multipliers')!;
    this.tabHistoryBtn = this.el.querySelector('#codex-tab-history')!;
    this.bodyEl = this.el.querySelector('#codex-body')!;

    this.el.querySelector('#codex-close-btn')!.addEventListener('click', () => {
      this.hide();
      this.callbacks.onClose?.();
    });

    this.tabSpecimensBtn.addEventListener('click', () => this.switchTab('specimens'));
    this.tabMultipliersBtn.addEventListener('click', () => this.switchTab('multipliers'));
    this.tabHistoryBtn.addEventListener('click', () => this.switchTab('history'));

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
    const isMult = this.activeTab === 'multipliers';
    const isHist = this.activeTab === 'history';
    this.tabSpecimensBtn.classList.toggle('active', isSpec);
    this.tabSpecimensBtn.setAttribute('aria-selected', String(isSpec));
    this.tabMultipliersBtn.classList.toggle('active', isMult);
    this.tabMultipliersBtn.setAttribute('aria-selected', String(isMult));
    this.tabHistoryBtn.classList.toggle('active', isHist);
    this.tabHistoryBtn.setAttribute('aria-selected', String(isHist));
  }

  private renderCurrentTab(): void {
    this.stopRaf();
    this.previews = [];
    if (this.activeTab === 'specimens') {
      this.renderSpecimens();
    } else if (this.activeTab === 'multipliers') {
      this.renderMultipliers();
    } else {
      this.renderHistory();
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
      const mem = getMemoryProgress(kills);
      const memPct = (mem.progressRatio * 100).toFixed(1);
      const memBonus = MEMORY_LABELS[type](mem.rank);
      const memRankLabel = mem.rank > 0 ? `Rank ${ROMAN_RANKS[mem.rank]}` : 'Unranked';
      const memCountLabel = mem.isMaxed ? 'MAX' : `${formatInt(mem.kills)} / ${formatInt(mem.nextThreshold)}`;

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
          <div class="memory-bar-wrap">
            <div class="memory-bar-head">
              <span class="memory-rank">${memRankLabel}</span>
              <span class="tabular">${memCountLabel}</span>
            </div>
            <div class="memory-bar-track">
              <div class="memory-bar-fill" style="width:${memPct}%; background:${meta.accentHex}"></div>
            </div>
            <div class="memory-bonus">${escapeHtml(memBonus)}</div>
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
            codex: sim.codexSnapshot,
            phenotype: sim.phenotype,
            pressureModifiers: sim.pressureIds,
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
          codex: save.codex,
          phenotype: save.selectedPhenotype,
          pressureModifiers: save.selectedStrain === 5 ? save.pressureModifiers : [],
          adrenalineActive: false,
        });

    const contextNote = sim
      ? `Live Run Telemetry · S${sim.strain.id} W${sim.wave}`
      : `Genome Lab Base · ${CORE_PHENOTYPE_MAP[save.selectedPhenotype].shortName}`;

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

  private renderHistory(): void {
    const save = this.callbacks.getSave();
    const allRuns = save.runHistory ?? [];
    const filtered =
      this.historyStrainFilter === 0
        ? allRuns
        : allRuns.filter((r) => r.strainId === this.historyStrainFilter);

    const filterBtns = [0, 1, 2, 3, 4, 5]
      .map((s) => {
        const label = s === 0 ? 'All' : `S${s}`;
        return `<button type="button" class="history-filter-btn${this.historyStrainFilter === s ? ' active' : ''}" data-strain="${s}">${label}</button>`;
      })
      .join('');

    if (filtered.length === 0) {
      this.bodyEl.innerHTML = `
        <div class="history-filter-row">${filterBtns}</div>
        <div class="history-empty">No completed runs logged${this.historyStrainFilter > 0 ? ` for Strain ${this.historyStrainFilter}` : ''} yet. Finish a run to record build history and compare DNA/min!</div>
      `;
      this.bindHistoryFilters();
      return;
    }

    const selected =
      filtered.find((r) => r.id === this.selectedHistoryId) ?? filtered[0];
    this.selectedHistoryId = selected.id;

    const bestForStrain = filtered.reduce((best, r) =>
      r.dnaPerMin > best.dnaPerMin ? r : best,
    );

    const fmtMutagens = (r: RunHistoryEntry): string =>
      r.equippedMutagens.length === 0
        ? 'None'
        : r.equippedMutagens
            .map((m) => `${MUTAGEN_MAP[m.id]?.shortName ?? m.id} L${m.level}${m.overclock ? `+${m.overclock}` : ''}`)
            .join(', ');

    const rowsHtml = filtered
      .map((r) => {
        const pheno = CORE_PHENOTYPE_MAP[r.phenotype]?.shortName ?? r.phenotype;
        const active = r.id === selected.id;
        return `<button type="button" class="history-run-row${active ? ' active' : ''}" data-run-id="${r.id}">
          <div class="history-row-top">
            <span class="history-row-title">S${r.strainId} · W${r.waveReached} · ${escapeHtml(pheno)}</span>
            <span class="history-row-rate tabular dna">${r.dnaPerMin.toFixed(1)} 🧬/m</span>
          </div>
          <div class="history-row-sub tabular">
            ${formatDuration(r.duration)} · 🧬 ${formatInt(r.totalDnaEarned)} · 🧪 ${formatInt(r.totalPlasmidsEarned)} · ${formatInt(r.kills)} kills
          </div>
        </button>`;
      })
      .join('');

    const deltaRate = selected.dnaPerMin - bestForStrain.dnaPerMin;
    const compareHtml = `
      <div class="history-compare-panel" id="history-compare-panel">
        <div class="history-compare-head">
          <span>Side-by-Side vs Best DNA/min</span>
          <span class="tabular ${deltaRate >= 0 ? 'dna' : ''}">${deltaRate >= 0 ? 'BEST' : `${deltaRate.toFixed(1)}/m`}</span>
        </div>
        <div class="history-compare-grid">
          <div class="history-compare-col">
            <div class="history-col-label">Selected (S${selected.strainId} · W${selected.waveReached})</div>
            <div class="tabular"><strong>${selected.dnaPerMin.toFixed(1)}</strong> 🧬/min</div>
            <div class="tabular">${formatInt(selected.totalDnaEarned)} 🧬 · ${formatInt(selected.totalPlasmidsEarned)} 🧪</div>
            <div>Core: ${escapeHtml(CORE_PHENOTYPE_MAP[selected.phenotype]?.shortName ?? selected.phenotype)}</div>
            <div class="history-col-mut">${escapeHtml(fmtMutagens(selected))}</div>
          </div>
          <div class="history-compare-col best">
            <div class="history-col-label">Best (S${bestForStrain.strainId} · W${bestForStrain.waveReached})</div>
            <div class="tabular"><strong>${bestForStrain.dnaPerMin.toFixed(1)}</strong> 🧬/min</div>
            <div class="tabular">${formatInt(bestForStrain.totalDnaEarned)} 🧬 · ${formatInt(bestForStrain.totalPlasmidsEarned)} 🧪</div>
            <div>Core: ${escapeHtml(CORE_PHENOTYPE_MAP[bestForStrain.phenotype]?.shortName ?? bestForStrain.phenotype)}</div>
            <div class="history-col-mut">${escapeHtml(fmtMutagens(bestForStrain))}</div>
          </div>
        </div>
      </div>
    `;

    this.bodyEl.innerHTML = `
      <div class="history-filter-row">${filterBtns}</div>
      ${renderSparklineSvg(filtered)}
      ${compareHtml}
      <div class="history-list">${rowsHtml}</div>
    `;
    this.bindHistoryFilters();
    this.bodyEl.querySelectorAll<HTMLButtonElement>('.history-run-row').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectedHistoryId = Number(btn.dataset.runId);
        this.renderHistory();
      });
    });
  }

  private bindHistoryFilters(): void {
    this.bodyEl.querySelectorAll<HTMLButtonElement>('.history-filter-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.historyStrainFilter = Number(btn.dataset.strain ?? 0);
        this.selectedHistoryId = null;
        this.renderHistory();
      });
    });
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
