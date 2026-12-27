import { formatDuration, formatInt } from '../data/format';
import { MUTAGEN_MAP } from '../data/mutagens';
import type {
  CombatTelemetry,
  EquippedMutagenState,
  GameSettings,
  PerkId,
  RunSummary,
} from '../data/types';
import { CRISPR_RESPEC_PLASMID_COST } from '../data/upgrades';
import { renderAutopsyHtml } from './autopsy';
import { renderActivePerkChipsHtml } from './draft';

export class ToastManager {
  public readonly el: HTMLElement;

  constructor() {
    this.el = document.createElement('div');
    this.el.className = 'toast-container';
    this.el.setAttribute('aria-live', 'polite');
  }

  public show(
    message: string,
    variant: 'info' | 'warn' | 'dna' | 'plasmid' = 'info',
    duration = 2600,
  ): void {
    const item = document.createElement('div');
    item.className = `toast${variant !== 'info' ? ` ${variant}` : ''}`;
    item.textContent = message;
    this.el.appendChild(item);

    while (this.el.children.length > 3) {
      this.el.firstElementChild?.remove();
    }

    window.setTimeout(() => {
      item.classList.add('fade-out');
      window.setTimeout(() => item.remove(), 280);
    }, duration);
  }
}

export interface PauseModalCallbacks {
  onResume: () => void;
  onSettings: () => void;
  onOpenCodex?: () => void;
  onOpenDimmer?: () => void;
  onEndRun?: () => void;
  onReturnToLab?: () => void;
}

export interface PauseLoadoutInfo {
  equippedMutagens: EquippedMutagenState[];
  shield: number;
  maxShield: number;
  mitosisUsed: boolean;
  activePerks?: Partial<Record<PerkId, number>>;
  perkOrder?: PerkId[];
  telemetry?: CombatTelemetry;
}

export class PauseOverlay {
  public readonly el: HTMLElement;
  private readonly subtitleEl: HTMLElement;
  private readonly loadoutWrap: HTMLElement;
  private readonly loadoutChips: HTMLElement;
  private readonly perksWrap: HTMLElement;
  private readonly perkChips: HTMLElement;
  private readonly autopsyWrap: HTMLElement;
  private readonly codexBtn: HTMLButtonElement;
  private readonly dimmerBtn: HTMLButtonElement;
  private readonly endRunBtn: HTMLButtonElement;
  private readonly labBtn: HTMLButtonElement;

  constructor(callbacks: PauseModalCallbacks) {
    this.el = document.createElement('div');
    this.el.className = 'modal-backdrop hidden';
    this.el.id = 'pause-overlay';
    this.el.innerHTML = `
      <div class="modal-card pause-modal-card" role="dialog" aria-modal="true" aria-labelledby="pause-title">
        <div class="modal-header">
          <h2 class="modal-title" id="pause-title">Simulation Paused</h2>
        </div>
        <div class="modal-body">
          <p class="modal-subtitle" id="pause-subtitle">Culture stasis active. Tap Resume to continue defense.</p>
          <div class="pause-loadout hidden" id="pause-loadout">
            <div class="lab-section-label">Equipped Mutagens (Locked for Run)</div>
            <div class="pause-mutagen-chips" id="pause-mutagen-chips"></div>
          </div>
          <div class="pause-perks hidden" id="pause-perks-wrap">
            <div class="lab-section-label">Active Evolution Perks</div>
            <div class="perk-chips-row" id="pause-perk-chips"></div>
          </div>
          <div id="pause-autopsy-wrap" class="hidden"></div>
          <div class="pause-actions">
            <button type="button" class="btn-secondary hidden" id="pause-codex-btn">Specimen Codex &amp; Multipliers</button>
            <button type="button" class="btn-secondary hidden" id="pause-dimmer-btn">Microscope Dimmer (OLED)</button>
            <button type="button" class="btn-secondary" id="pause-settings-btn">Settings &amp; Saves</button>
            <button type="button" class="btn-secondary hidden" id="pause-lab-btn">Save &amp; Genome Lab</button>
            <button type="button" class="btn-danger hidden" id="pause-end-btn">End Run &amp; Bank DNA</button>
          </div>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn-primary" style="flex:1" id="pause-resume-btn">Resume Culture</button>
        </div>
      </div>
    `;

    this.subtitleEl = this.el.querySelector('#pause-subtitle')!;
    this.loadoutWrap = this.el.querySelector('#pause-loadout')!;
    this.loadoutChips = this.el.querySelector('#pause-mutagen-chips')!;
    this.perksWrap = this.el.querySelector('#pause-perks-wrap')!;
    this.perkChips = this.el.querySelector('#pause-perk-chips')!;
    this.autopsyWrap = this.el.querySelector('#pause-autopsy-wrap')!;
    this.codexBtn = this.el.querySelector('#pause-codex-btn')!;
    this.dimmerBtn = this.el.querySelector('#pause-dimmer-btn')!;
    this.labBtn = this.el.querySelector('#pause-lab-btn')!;
    this.endRunBtn = this.el.querySelector('#pause-end-btn')!;

    this.el.querySelector('#pause-resume-btn')!.addEventListener('click', callbacks.onResume);
    this.el.querySelector('#pause-settings-btn')!.addEventListener('click', callbacks.onSettings);
    if (callbacks.onOpenCodex) {
      this.codexBtn.classList.remove('hidden');
      this.codexBtn.addEventListener('click', callbacks.onOpenCodex);
    }
    if (callbacks.onOpenDimmer) {
      this.dimmerBtn.classList.remove('hidden');
      this.dimmerBtn.addEventListener('click', callbacks.onOpenDimmer);
    }
    if (callbacks.onReturnToLab) {
      this.labBtn.classList.remove('hidden');
      this.labBtn.addEventListener('click', callbacks.onReturnToLab);
    }
    if (callbacks.onEndRun) {
      this.endRunBtn.classList.remove('hidden');
      this.endRunBtn.addEventListener('click', callbacks.onEndRun);
    }
  }

  public show(reason?: string, loadout?: PauseLoadoutInfo): void {
    this.subtitleEl.textContent =
      reason ?? 'Culture stasis active. Tap Resume to continue defense.';

    if (loadout && loadout.equippedMutagens.length > 0) {
      this.loadoutWrap.classList.remove('hidden');
      this.loadoutChips.innerHTML = loadout.equippedMutagens
        .map((m) => {
          const def = MUTAGEN_MAP[m.id];
          const extra =
            m.id === 'cellularMitosis'
              ? loadout.mitosisUsed
                ? ' · USED'
                : ' · READY'
              : m.id === 'symbioticShield' && loadout.maxShield > 0
                ? ` · ${formatInt(loadout.shield)}`
                : '';
          return `<span class="pause-mutagen-chip rarity-${def.rarity}">
            <span class="pause-mutagen-icon">${def.iconSvg}</span>
            <span>${def.shortName} Lv.${m.level}${extra}</span>
          </span>`;
        })
        .join('');
    } else {
      this.loadoutWrap.classList.add('hidden');
    }

    const perksHtml = renderActivePerkChipsHtml(loadout?.activePerks, loadout?.perkOrder);
    if (perksHtml) {
      this.perkChips.innerHTML = perksHtml;
      this.perksWrap.classList.remove('hidden');
    } else {
      this.perkChips.innerHTML = '';
      this.perksWrap.classList.add('hidden');
    }

    if (loadout?.telemetry) {
      this.autopsyWrap.innerHTML = renderAutopsyHtml(loadout.telemetry);
      this.autopsyWrap.classList.remove('hidden');
    } else {
      this.autopsyWrap.innerHTML = '';
      this.autopsyWrap.classList.add('hidden');
    }

    this.el.classList.remove('hidden');
  }

  public hide(): void {
    this.el.classList.add('hidden');
  }

  public isVisible(): boolean {
    return !this.el.classList.contains('hidden');
  }
}

export interface RunSummaryCallbacks {
  onRetry: (strainId: number) => void;
  onLab: () => void;
}

export class RunSummaryModal {
  public readonly el: HTMLElement;
  private readonly bodyEl: HTMLElement;
  private lastStrainId = 1;

  constructor(callbacks: RunSummaryCallbacks) {
    this.el = document.createElement('div');
    this.el.className = 'modal-backdrop hidden';
    this.el.id = 'run-summary-modal';
    this.el.innerHTML = `
      <div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="summary-title">
        <div class="modal-header">
          <h2 class="modal-title" id="summary-title">Membrane Breached</h2>
        </div>
        <div class="modal-body" id="summary-body"></div>
        <div class="modal-footer">
          <button type="button" class="btn-secondary" style="flex:1" id="summary-lab-btn">Genome Lab</button>
          <button type="button" class="btn-primary" style="flex:1.15" id="summary-retry-btn">Retry Strain</button>
        </div>
      </div>
    `;

    this.bodyEl = this.el.querySelector('#summary-body')!;
    this.el.querySelector('#summary-lab-btn')!.addEventListener('click', () => {
      this.hide();
      callbacks.onLab();
    });
    this.el.querySelector('#summary-retry-btn')!.addEventListener('click', () => {
      this.hide();
      callbacks.onRetry(this.lastStrainId);
    });
  }

  public show(summary: RunSummary): void {
    this.lastStrainId = summary.strainId;
    const badges: string[] = [`<span class="badge-pill">Strain ${summary.strainId}</span>`];
    if (summary.isNewRecord) badges.push(`<span class="badge-pill gold">New Record</span>`);
    if (summary.unlockedStrainId) {
      badges.push(`<span class="badge-pill dna">Strain ${summary.unlockedStrainId} Unlocked</span>`);
    }
    if (summary.unlockedMutagenBay) {
      badges.push(`<span class="badge-pill plasmid">🧪 Mutagen Bay Unlocked!</span>`);
    }

    const perksHtml = renderActivePerkChipsHtml(summary.activePerks, summary.perkOrder);
    const perksSection = perksHtml
      ? `<div class="pause-perks">
          <div class="lab-section-label">Active Evolution Perks</div>
          <div class="perk-chips-row">${perksHtml}</div>
        </div>`
      : '';
    const autopsySection = summary.telemetry ? renderAutopsyHtml(summary.telemetry) : '';

    this.bodyEl.innerHTML = `
      <div class="summary-badges">${badges.join('')}</div>
      <div class="stats-grid">
        <div class="stat-box">
          <span class="stat-box-label">Wave Reached</span>
          <span class="stat-box-value">${summary.waveReached}</span>
        </div>
        <div class="stat-box">
          <span class="stat-box-label">Duration</span>
          <span class="stat-box-value">${formatDuration(summary.duration)}</span>
        </div>
        <div class="stat-box">
          <span class="stat-box-label">Pathogens Lysed</span>
          <span class="stat-box-value">${formatInt(summary.kills)}</span>
        </div>
        <div class="stat-box">
          <span class="stat-box-label">Superbugs</span>
          <span class="stat-box-value">${formatInt(summary.bossKills)}</span>
        </div>
        <div class="stat-box">
          <span class="stat-box-label">Peak DPS</span>
          <span class="stat-box-value">${formatInt(summary.peakDps)}</span>
        </div>
        <div class="stat-box">
          <span class="stat-box-label">ATP Spent</span>
          <span class="stat-box-value atp">⚡ ${formatInt(summary.atpSpent)}</span>
        </div>
        <div class="stat-box">
          <span class="stat-box-label">DNA · Kills</span>
          <span class="stat-box-value dna">+${formatInt(summary.dnaFromKills)}</span>
        </div>
        <div class="stat-box">
          <span class="stat-box-label">DNA · Waves/Boss</span>
          <span class="stat-box-value dna">+${formatInt(summary.dnaFromWaves + summary.dnaFromBosses + (summary.dnaFromMilestones ?? 0))}</span>
        </div>
      </div>
      <div class="summary-currency-row">
        <div class="stat-box" style="text-align:center; padding:10px;">
          <span class="stat-box-label">DNA Banked</span>
          <span class="stat-box-value dna" style="font-size:18px;">🧬 +${formatInt(summary.totalDnaEarned)}</span>
        </div>
        <div class="stat-box" style="text-align:center; padding:10px;">
          <span class="stat-box-label">Plasmids</span>
          <span class="stat-box-value plasmid" style="font-size:18px;">🧪 +${formatInt(summary.totalPlasmidsEarned)}</span>
        </div>
      </div>
      ${perksSection}
      ${autopsySection}
    `;

    this.el.classList.remove('hidden');
  }

  public hide(): void {
    this.el.classList.add('hidden');
  }
}

export interface SettingsModalCallbacks {
  getSettings: () => GameSettings;
  onUpdateSettings: (patch: Partial<GameSettings>) => void;
  getSchemaVersion: () => number;
  isWakeLockSupported?: () => boolean;
  isHapticsSupported?: () => boolean;
  isAutoPickUnlocked?: () => boolean;
  isDevInitiallyUnlocked?: () => boolean;
  onExportString?: () => string;
  onImportString?: (raw: string) => { ok: boolean; message: string };
  onDownloadFile?: () => void;
  onUploadFile?: (file: File) => Promise<{ ok: boolean; message: string }>;
  onResetSave?: () => void;
  onDevUnlockMutagenBay?: () => void;
  onClose?: () => void;
}

const DEV_TAP_TARGET = 5;
const DEV_TAP_WINDOW_MS = 2500;

export class SettingsModal {
  public readonly el: HTMLElement;
  private readonly floatBtn: HTMLButtonElement;
  private readonly reducedBtn: HTMLButtonElement;
  private readonly muteBtn: HTMLButtonElement;
  private readonly wakeLockBtn: HTMLButtonElement;
  private readonly hapticsBtn: HTMLButtonElement;
  private readonly autoPickBtn: HTMLButtonElement;
  private readonly volSlider: HTMLInputElement;
  private readonly textarea: HTMLTextAreaElement;
  private readonly statusEl: HTMLElement;
  private readonly resetBtn: HTMLButtonElement;
  private readonly devBtn: HTMLButtonElement | null;
  private readonly callbacks: SettingsModalCallbacks;
  private resetArmed = false;
  private devUnlocked = false;
  private devTapTimestamps: number[] = [];

  constructor(callbacks: SettingsModalCallbacks) {
    this.callbacks = callbacks;
    this.devUnlocked = Boolean(callbacks.isDevInitiallyUnlocked?.());
    this.el = document.createElement('div');
    this.el.className = 'modal-backdrop hidden';
    this.el.id = 'settings-modal';

    const hasSaveTools = Boolean(callbacks.onExportString);
    const showDevBtn = Boolean(callbacks.onDevUnlockMutagenBay) && this.devUnlocked;
    this.el.innerHTML = `
      <div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="settings-title">
        <div class="modal-header">
          <h2 class="modal-title" id="settings-title">Settings</h2>
          <button type="button" class="hud-btn" id="settings-close-btn" aria-label="Close settings">✕</button>
        </div>
        <div class="modal-body">
          <div>
            <div class="setting-row">
              <div>
                <div class="setting-label">Floating Damage Numbers</div>
                <div class="setting-hint">Toggle hit &amp; crit callouts in arena</div>
              </div>
              <button type="button" class="toggle-btn" id="opt-floating">ON</button>
            </div>
            <div class="setting-row">
              <div>
                <div class="setting-label">Reduced Particles</div>
                <div class="setting-hint">Lighter lysis bursts for dense waves</div>
              </div>
              <button type="button" class="toggle-btn" id="opt-reduced">OFF</button>
            </div>
            <div class="setting-row">
              <div>
                <div class="setting-label">Synth Audio</div>
                <div class="setting-hint">Web Audio API procedural SFX</div>
              </div>
              <button type="button" class="toggle-btn" id="opt-mute">ON</button>
            </div>
            <div class="setting-row">
              <div>
                <div class="setting-label">SFX Volume</div>
              </div>
              <input type="range" class="volume-slider" id="opt-volume" min="0" max="1" step="0.05" value="0.5" aria-label="SFX volume" />
            </div>
            <div class="setting-row">
              <div>
                <div class="setting-label">Keep Screen Awake</div>
                <div class="setting-hint">Screen Wake Lock during active runs</div>
              </div>
              <button type="button" class="toggle-btn" id="opt-wakelock">OFF</button>
            </div>
            <div class="setting-row">
              <div>
                <div class="setting-label">Haptics</div>
                <div class="setting-hint">Subtle mobile vibration cues</div>
              </div>
              <button type="button" class="toggle-btn" id="opt-haptics">ON</button>
            </div>
            <div class="setting-row">
              <div>
                <div class="setting-label">Auto-Pick Evolution Perks</div>
                <div class="setting-hint">Requires Adaptive Autopilot Research</div>
              </div>
              <button type="button" class="toggle-btn" id="opt-autopick">LOCKED</button>
            </div>
          </div>

          <div class="save-box ${hasSaveTools ? '' : 'hidden'}">
            <div class="lab-section-label">Save Backup &amp; Transfer</div>
            <textarea class="save-textarea" id="save-json-area" placeholder="Exported JSON appears here, or paste a save JSON string to import..." spellcheck="false"></textarea>
            <div class="save-actions-grid">
              <button type="button" class="btn-secondary" id="save-export-btn">Export JSON</button>
              <button type="button" class="btn-secondary" id="save-import-btn">Import JSON</button>
              <button type="button" class="btn-secondary" id="save-dl-btn">Download .json</button>
              <button type="button" class="btn-secondary" id="save-ul-btn">Upload .json</button>
            </div>
            <input type="file" id="save-file-input" accept=".json,application/json" class="hidden" />
            <div class="save-status" id="save-status"></div>
            <button type="button" class="btn-dev${showDevBtn ? '' : ' hidden'}" id="dev-unlock-mutagen-btn">Dev: Unlock Mutagen Bay + 100 🧪</button>
            <button type="button" class="btn-danger" id="save-reset-btn">Reset All Progress</button>
          </div>

          <div class="schema-meta" id="settings-schema-badge">ImmunoCore v1.0 · Save Schema v${callbacks.getSchemaVersion()} · Offline PWA</div>
        </div>
      </div>
    `;

    this.floatBtn = this.el.querySelector('#opt-floating')!;
    this.reducedBtn = this.el.querySelector('#opt-reduced')!;
    this.muteBtn = this.el.querySelector('#opt-mute')!;
    this.wakeLockBtn = this.el.querySelector('#opt-wakelock')!;
    this.hapticsBtn = this.el.querySelector('#opt-haptics')!;
    this.autoPickBtn = this.el.querySelector('#opt-autopick')!;
    this.volSlider = this.el.querySelector('#opt-volume')!;
    this.textarea = this.el.querySelector('#save-json-area')!;
    this.statusEl = this.el.querySelector('#save-status')!;
    this.resetBtn = this.el.querySelector('#save-reset-btn')!;
    this.devBtn = this.el.querySelector('#dev-unlock-mutagen-btn');
    const fileInput = this.el.querySelector('#save-file-input') as HTMLInputElement;
    const schemaBadge = this.el.querySelector('#settings-schema-badge')!;

    this.el.querySelector('#settings-close-btn')!.addEventListener('click', () => {
      this.hide();
      callbacks.onClose?.();
    });

    this.floatBtn.addEventListener('click', () => {
      const next = !callbacks.getSettings().showFloatingNumbers;
      callbacks.onUpdateSettings({ showFloatingNumbers: next });
      this.syncControls();
    });

    this.reducedBtn.addEventListener('click', () => {
      const next = !callbacks.getSettings().reducedParticles;
      callbacks.onUpdateSettings({ reducedParticles: next });
      this.syncControls();
    });

    this.muteBtn.addEventListener('click', () => {
      const nextMuted = !callbacks.getSettings().muted;
      callbacks.onUpdateSettings({ muted: nextMuted });
      this.syncControls();
    });

    this.wakeLockBtn.addEventListener('click', () => {
      if (this.callbacks.isWakeLockSupported?.() === false) return;
      const next = !callbacks.getSettings().wakeLockEnabled;
      callbacks.onUpdateSettings({ wakeLockEnabled: next });
      this.syncControls();
    });

    this.hapticsBtn.addEventListener('click', () => {
      if (this.callbacks.isHapticsSupported?.() === false) return;
      const next = !callbacks.getSettings().hapticsEnabled;
      callbacks.onUpdateSettings({ hapticsEnabled: next });
      this.syncControls();
    });

    this.autoPickBtn.addEventListener('click', () => {
      if (this.callbacks.isAutoPickUnlocked?.() === false) return;
      const next = !callbacks.getSettings().autoPickPerks;
      callbacks.onUpdateSettings({ autoPickPerks: next });
      this.syncControls();
    });

    this.volSlider.addEventListener('input', () => {
      callbacks.onUpdateSettings({ volume: Number(this.volSlider.value) });
    });

    this.el.querySelector('#save-export-btn')!.addEventListener('click', async () => {
      if (!callbacks.onExportString) return;
      const json = callbacks.onExportString();
      this.textarea.value = json;
      this.textarea.select();
      try {
        await navigator.clipboard.writeText(json);
        this.setStatus('Exported JSON and copied to clipboard.');
      } catch {
        this.setStatus('Exported JSON below — copy manually.');
      }
    });

    this.el.querySelector('#save-import-btn')!.addEventListener('click', () => {
      if (!callbacks.onImportString) return;
      const res = callbacks.onImportString(this.textarea.value.trim());
      this.setStatus(res.message, !res.ok);
    });

    this.el.querySelector('#save-dl-btn')!.addEventListener('click', () => {
      callbacks.onDownloadFile?.();
      this.setStatus('Downloaded .json backup file.');
    });

    this.el.querySelector('#save-ul-btn')!.addEventListener('click', () => {
      fileInput.value = '';
      fileInput.click();
    });

    fileInput.addEventListener('change', async () => {
      const file = fileInput.files?.[0];
      if (!file || !callbacks.onUploadFile) return;
      const res = await callbacks.onUploadFile(file);
      this.setStatus(res.message, !res.ok);
    });

    if (this.devBtn && callbacks.onDevUnlockMutagenBay) {
      this.devBtn.addEventListener('click', () => {
        callbacks.onDevUnlockMutagenBay?.();
        this.setStatus('Mutagen Bay unlocked and +100 🧪 Plasmids added.');
      });
    }

    // Secret 5-tap within 2.5s on schema badge to reveal Dev button
    schemaBadge.addEventListener('click', () => {
      if (this.devUnlocked || !this.devBtn || !callbacks.onDevUnlockMutagenBay) return;
      const now = Date.now();
      this.devTapTimestamps = this.devTapTimestamps.filter((ts) => now - ts <= DEV_TAP_WINDOW_MS);
      this.devTapTimestamps.push(now);
      if (this.devTapTimestamps.length >= DEV_TAP_TARGET) {
        this.devTapTimestamps = [];
        this.revealDevButton();
        this.setStatus('Developer tools revealed.');
      }
    });

    this.resetBtn.addEventListener('click', () => {
      if (!callbacks.onResetSave) return;
      if (!this.resetArmed) {
        this.resetArmed = true;
        this.resetBtn.textContent = 'Tap Again to Wipe All Data';
        this.setStatus('Warning: this permanently deletes all DNA & records.', true);
        window.setTimeout(() => {
          this.resetArmed = false;
          this.resetBtn.textContent = 'Reset All Progress';
        }, 4500);
        return;
      }
      this.resetArmed = false;
      this.resetBtn.textContent = 'Reset All Progress';
      callbacks.onResetSave();
      this.setStatus('All progress reset to fresh culture.');
    });
  }

  public revealDevButton(): void {
    this.devUnlocked = true;
    if (this.devBtn && this.callbacks.onDevUnlockMutagenBay) {
      this.devBtn.classList.remove('hidden');
    }
  }

  private setStatus(msg: string, isError = false): void {
    this.statusEl.textContent = msg;
    this.statusEl.classList.toggle('error', isError);
  }

  public syncControls(): void {
    const s = this.callbacks.getSettings();
    this.floatBtn.textContent = s.showFloatingNumbers ? 'ON' : 'OFF';
    this.floatBtn.classList.toggle('on', s.showFloatingNumbers);
    this.reducedBtn.textContent = s.reducedParticles ? 'ON' : 'OFF';
    this.reducedBtn.classList.toggle('on', s.reducedParticles);
    this.muteBtn.textContent = s.muted ? 'MUTED' : 'ON';
    this.muteBtn.classList.toggle('on', !s.muted);
    this.volSlider.value = String(s.volume);

    const wakeSupported = this.callbacks.isWakeLockSupported?.() ?? true;
    this.wakeLockBtn.disabled = !wakeSupported;
    this.wakeLockBtn.textContent = !wakeSupported ? 'N/A' : s.wakeLockEnabled ? 'ON' : 'OFF';
    this.wakeLockBtn.classList.toggle('on', wakeSupported && s.wakeLockEnabled);

    const hapticsSupported = this.callbacks.isHapticsSupported?.() ?? true;
    this.hapticsBtn.disabled = !hapticsSupported;
    this.hapticsBtn.textContent = !hapticsSupported ? 'N/A' : s.hapticsEnabled ? 'ON' : 'OFF';
    this.hapticsBtn.classList.toggle('on', hapticsSupported && s.hapticsEnabled);

    const autoPickUnlocked = this.callbacks.isAutoPickUnlocked?.() ?? false;
    this.autoPickBtn.disabled = !autoPickUnlocked;
    this.autoPickBtn.textContent = !autoPickUnlocked ? 'LOCKED' : s.autoPickPerks ? 'ON' : 'OFF';
    this.autoPickBtn.classList.toggle('on', autoPickUnlocked && s.autoPickPerks);
  }

  public show(): void {
    this.syncControls();
    this.statusEl.textContent = '';
    this.resetArmed = false;
    this.resetBtn.textContent = 'Reset All Progress';
    this.el.classList.remove('hidden');
  }

  public hide(): void {
    this.el.classList.add('hidden');
  }

  public isVisible(): boolean {
    return !this.el.classList.contains('hidden');
  }
}

export interface CrisprConfirmCallbacks {
  onConfirm: () => void;
  onCancel?: () => void;
}

export class CrisprConfirmModal {
  public readonly el: HTMLElement;
  private readonly bodyEl: HTMLElement;
  private readonly confirmBtn: HTMLButtonElement;
  private readonly callbacks: CrisprConfirmCallbacks;

  constructor(callbacks: CrisprConfirmCallbacks) {
    this.callbacks = callbacks;
    this.el = document.createElement('div');
    this.el.className = 'modal-backdrop hidden';
    this.el.id = 'crispr-confirm-modal';
    this.el.innerHTML = `
      <div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="crispr-title">
        <div class="modal-header">
          <h2 class="modal-title" id="crispr-title">CRISPR Re-Sequencing</h2>
        </div>
        <div class="modal-body" id="crispr-confirm-body"></div>
        <div class="modal-footer">
          <button type="button" class="btn-secondary" style="flex:1" id="crispr-cancel-btn">Cancel</button>
          <button type="button" class="btn-primary" style="flex:1.15" id="crispr-confirm-btn">Respec · 🧪 ${CRISPR_RESPEC_PLASMID_COST}</button>
        </div>
      </div>
    `;

    this.bodyEl = this.el.querySelector('#crispr-confirm-body')!;
    this.confirmBtn = this.el.querySelector('#crispr-confirm-btn')!;

    this.el.querySelector('#crispr-cancel-btn')!.addEventListener('click', () => {
      this.hide();
      this.callbacks.onCancel?.();
    });
    this.confirmBtn.addEventListener('click', () => {
      if (this.confirmBtn.disabled) return;
      this.hide();
      this.callbacks.onConfirm();
    });
  }

  public show(refundDna: number, hasActiveRun: boolean, plasmids: number): void {
    const canConfirm = !hasActiveRun && refundDna > 0 && plasmids >= CRISPR_RESPEC_PLASMID_COST;
    this.confirmBtn.disabled = !canConfirm;
    this.bodyEl.innerHTML = `
      <p class="modal-subtitle">
        Reset all Genome Lab base stat levels back to <strong>0</strong> and refund <strong>100%</strong> of spent DNA for <strong>🧪 ${CRISPR_RESPEC_PLASMID_COST}</strong>.
      </p>
      <div class="stats-grid">
        <div class="stat-box">
          <span class="stat-box-label">DNA Refund</span>
          <span class="stat-box-value dna tabular">🧬 +${formatInt(refundDna)}</span>
        </div>
        <div class="stat-box">
          <span class="stat-box-label">Fee</span>
          <span class="stat-box-value plasmid tabular">🧪 ${CRISPR_RESPEC_PLASMID_COST}</span>
        </div>
      </div>
      <p class="setting-hint">
        Keeps unlocked Traits, Bio-Research, Immune Responses, Mutagens, Presets, Strains, and Codex records.
      </p>
      ${hasActiveRun ? '<div class="draft-tradeoff">⚠ Finish or end your active run before re-sequencing.</div>' : ''}
    `;
    this.el.classList.remove('hidden');
  }

  public hide(): void {
    this.el.classList.add('hidden');
  }

  public isVisible(): boolean {
    return !this.el.classList.contains('hidden');
  }
}
