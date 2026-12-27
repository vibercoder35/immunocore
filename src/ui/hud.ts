import { formatInt } from '../data/format';
import { getResponseCooldown, RESPONSE_DEFINITIONS } from '../data/research';
import type { ResponseId, TargetingPriority } from '../data/types';
import type { Simulation } from '../engine/simulation';

export interface HudCallbacks {
  onCycleSpeed: () => void;
  onPause: () => void;
  onSettings: () => void;
  onCycleTargeting?: () => void;
  onOpenTargetMatrix?: () => void;
  onOpenDraft?: () => void;
  onOpenDimmer?: () => void;
  onResponseClick?: (id: ResponseId) => void;
}

const TARGET_LABELS: Record<TargetingPriority, string> = {
  closest: 'Closest',
  highestHp: 'Tough',
  fastest: 'Fast',
  bossFirst: 'Boss',
};

export class HudView {
  public readonly el: HTMLElement;
  private readonly waveNumEl: HTMLElement;
  private readonly strainBadgeEl: HTMLElement;
  private readonly waveFillEl: HTMLElement;
  private readonly atpEl: HTMLElement;
  private readonly dnaEl: HTMLElement;
  private readonly speedBtn: HTMLButtonElement;
  private readonly draftBtn: HTMLButtonElement;
  private readonly draftCountEl: HTMLElement;
  private readonly dpsPillEl: HTMLElement;
  private readonly bossBarWrap: HTMLElement;
  private readonly bossPhaseTagEl: HTMLElement;
  private readonly bossHpText: HTMLElement;
  private readonly bossFillEl: HTMLElement;
  private readonly dimmerBtn: HTMLButtonElement;
  private readonly targetingBtn: HTMLButtonElement;
  private readonly targetingLabel: HTMLElement;
  private readonly matrixBtn: HTMLButtonElement;
  private readonly responseDock: HTMLElement;
  private readonly onResponseClick?: (id: ResponseId) => void;
  private showDpsRatio = true;
  private readonly responseChips = new Map<
    ResponseId,
    { root: HTMLButtonElement; fg: SVGCircleElement; label: HTMLElement; pip: HTMLElement }
  >();

  constructor(callbacks: HudCallbacks) {
    this.onResponseClick = callbacks.onResponseClick;
    this.el = document.createElement('div');
    this.el.className = 'hud-overlay';

    this.el.innerHTML = `
      <div class="hud-row">
        <div class="hud-wave-card">
          <div class="hud-wave-top">
            <span class="hud-wave-num" id="hud-wave-num">Wave 1</span>
            <span class="hud-strain-badge" id="hud-strain-badge">S1</span>
          </div>
          <div class="wave-progress-track">
            <div class="wave-progress-fill" id="hud-wave-fill"></div>
          </div>
        </div>

        <div class="hud-cluster">
          <div class="hud-pill currency-pill atp" title="ATP (run currency)">
            <span class="currency-icon">⚡</span>
            <span id="hud-atp">0</span>
          </div>
          <div class="hud-pill currency-pill dna" title="DNA (permanent currency)">
            <span class="currency-icon">🧬</span>
            <span id="hud-dna">0</span>
          </div>
        </div>

        <div class="hud-cluster">
          <button type="button" class="hud-btn speed-btn" id="hud-speed-btn" aria-label="Game speed">1x</button>
          <button type="button" class="hud-btn" id="hud-pause-btn" aria-label="Pause game">
            <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <rect x="6" y="5" width="4" height="14" rx="1"/>
              <rect x="14" y="5" width="4" height="14" rx="1"/>
            </svg>
          </button>
          <button type="button" class="hud-btn" id="hud-settings-btn" aria-label="Settings">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="3"/>
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.08a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.08a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>
            </svg>
          </button>
        </div>
      </div>

      <div class="hud-secondary-row">
        <button type="button" class="hud-draft-btn hidden" id="hud-draft-btn" aria-label="Open Adaptive Evolution Draft">
          <span>🧬 Draft Ready</span>
          <span class="hud-draft-count tabular" id="hud-draft-count">1</span>
        </button>
        <span class="hud-dps-pill tabular" id="hud-dps-pill" title="Estimated DPS to current Wave HP ratio">DPS/HP 1.0×</span>
      </div>

      <div class="boss-bar-wrap hidden" id="hud-boss-bar">
        <div class="boss-bar-head">
          <span class="boss-bar-title">
            <span>Superbug Boss</span>
            <span class="boss-phase-tag hidden" id="hud-boss-phase-tag"></span>
          </span>
          <span class="tabular" id="hud-boss-hp">0 / 0</span>
        </div>
        <div class="boss-bar-track">
          <div class="boss-bar-fill" id="hud-boss-fill"></div>
          <div class="boss-bar-notch" aria-hidden="true"></div>
        </div>
      </div>
    `;

    this.waveNumEl = this.el.querySelector('#hud-wave-num')!;
    this.strainBadgeEl = this.el.querySelector('#hud-strain-badge')!;
    this.waveFillEl = this.el.querySelector('#hud-wave-fill')!;
    this.atpEl = this.el.querySelector('#hud-atp')!;
    this.dnaEl = this.el.querySelector('#hud-dna')!;
    this.speedBtn = this.el.querySelector('#hud-speed-btn')!;
    this.draftBtn = this.el.querySelector('#hud-draft-btn')!;
    this.draftCountEl = this.el.querySelector('#hud-draft-count')!;
    this.dpsPillEl = this.el.querySelector('#hud-dps-pill')!;
    this.bossBarWrap = this.el.querySelector('#hud-boss-bar')!;
    this.bossPhaseTagEl = this.el.querySelector('#hud-boss-phase-tag')!;
    this.bossHpText = this.el.querySelector('#hud-boss-hp')!;
    this.bossFillEl = this.el.querySelector('#hud-boss-fill')!;

    this.speedBtn.addEventListener('click', callbacks.onCycleSpeed);
    this.el.querySelector('#hud-pause-btn')!.addEventListener('click', callbacks.onPause);
    this.el.querySelector('#hud-settings-btn')!.addEventListener('click', callbacks.onSettings);
    this.draftBtn.addEventListener('click', () => callbacks.onOpenDraft?.());

    // Bottom overlay slot appended separately inside petri-section
    this.dimmerBtn = document.createElement('button');
    this.dimmerBtn.type = 'button';
    this.dimmerBtn.className = 'hud-dimmer-btn';
    this.dimmerBtn.id = 'hud-dimmer-btn';
    this.dimmerBtn.setAttribute('aria-label', 'Microscope OLED dimmer');
    this.dimmerBtn.title = 'OLED Dimmer';
    this.dimmerBtn.textContent = '☾';
    this.dimmerBtn.addEventListener('click', () => callbacks.onOpenDimmer?.());

    this.targetingBtn = document.createElement('button');
    this.targetingBtn.type = 'button';
    this.targetingBtn.className = 'targeting-btn hidden';
    this.targetingBtn.id = 'hud-targeting-btn';
    this.targetingBtn.innerHTML = `<span>Aim:</span> <strong id="hud-target-label">Closest</strong>`;
    this.targetingLabel = this.targetingBtn.querySelector('#hud-target-label')!;
    this.targetingBtn.addEventListener('click', () => callbacks.onCycleTargeting?.());

    this.matrixBtn = document.createElement('button');
    this.matrixBtn.type = 'button';
    this.matrixBtn.className = 'targeting-btn matrix-btn hidden';
    this.matrixBtn.id = 'hud-matrix-btn';
    this.matrixBtn.setAttribute('aria-label', 'Open Target Priority Matrix');
    this.matrixBtn.textContent = 'Matrix';
    this.matrixBtn.addEventListener('click', () => callbacks.onOpenTargetMatrix?.());

    this.responseDock = document.createElement('div');
    this.responseDock.className = 'response-dock';
  }

  public setShowDpsRatio(show: boolean): void {
    this.showDpsRatio = Boolean(show);
    this.dpsPillEl.classList.toggle('hidden', !this.showDpsRatio);
  }

  public createBottomOverlay(): HTMLElement {
    const wrap = document.createElement('div');
    wrap.className = 'arena-bottom-overlay';
    const left = document.createElement('div');
    left.className = 'arena-bottom-left';
    left.appendChild(this.dimmerBtn);
    left.appendChild(this.targetingBtn);
    left.appendChild(this.matrixBtn);
    wrap.appendChild(left);
    wrap.appendChild(this.responseDock);
    return wrap;
  }

  public update(sim: Simulation, totalBankedDna: number): void {
    this.waveNumEl.textContent = `Wave ${sim.wave}`;
    const isBossWave = sim.wave % 10 === 0;
    const bossIncoming =
      typeof sim.getBossIncomingCountdown === 'function' ? sim.getBossIncomingCountdown() : 0;
    this.strainBadgeEl.textContent = isBossWave
      ? `S${sim.strain.id} · BOSS`
      : bossIncoming > 0
        ? `S${sim.strain.id} · !${Math.ceil(bossIncoming)}s`
        : `S${sim.strain.id}`;
    this.strainBadgeEl.classList.toggle('boss-warning', isBossWave || bossIncoming > 0);
    this.waveFillEl.style.width = `${(sim.getWaveProgress() * 100).toFixed(1)}%`;

    this.atpEl.textContent = formatInt(sim.atp);
    this.dnaEl.textContent = formatInt(totalBankedDna + sim.dnaEarned);
    this.speedBtn.textContent = `${sim.gameSpeed}x`;

    const pendingCount = sim.pendingDrafts.length;
    if (pendingCount > 0) {
      this.draftBtn.classList.remove('hidden');
      this.draftCountEl.textContent = String(pendingCount);
    } else {
      this.draftBtn.classList.add('hidden');
    }

    if (this.showDpsRatio) {
      const ratio = typeof sim.getDpsToWaveHpRatio === 'function' ? sim.getDpsToWaveHpRatio() : 1;
      const ratioText = ratio >= 10 ? `${Math.round(ratio)}×` : `${ratio.toFixed(1)}×`;
      this.dpsPillEl.textContent = `DPS/HP ${ratioText}`;
      this.dpsPillEl.classList.remove('hidden', 'ok', 'warn', 'danger');
      this.dpsPillEl.classList.add(ratio >= 1.5 ? 'ok' : ratio >= 0.75 ? 'warn' : 'danger');
    } else {
      this.dpsPillEl.classList.add('hidden');
    }

    const boss = sim.getActiveBoss();
    if (boss) {
      this.bossBarWrap.classList.remove('hidden');
      this.bossHpText.textContent = `${formatInt(Math.max(0, boss.hp))} / ${formatInt(boss.maxHp)}`;
      this.bossFillEl.style.width = `${Math.max(0, Math.min(100, (boss.hp / boss.maxHp) * 100)).toFixed(1)}%`;
      const isArmored = (boss.bossArmorTimer ?? 0) > 0;
      const isPhaseTwo = (boss.bossTelegraphTimer ?? 0) > 0 || Boolean(boss.bossPhaseTriggered);
      if (isArmored) {
        this.bossPhaseTagEl.textContent = 'ARMORED';
        this.bossPhaseTagEl.classList.remove('hidden', 'phase-two');
        this.bossPhaseTagEl.classList.add('armored');
      } else if (isPhaseTwo) {
        this.bossPhaseTagEl.textContent = 'PHASE II';
        this.bossPhaseTagEl.classList.remove('hidden', 'armored');
        this.bossPhaseTagEl.classList.add('phase-two');
      } else {
        this.bossPhaseTagEl.textContent = '';
        this.bossPhaseTagEl.classList.add('hidden');
        this.bossPhaseTagEl.classList.remove('armored', 'phase-two');
      }
    } else {
      this.bossBarWrap.classList.add('hidden');
      this.bossPhaseTagEl.textContent = '';
      this.bossPhaseTagEl.classList.add('hidden');
      this.bossPhaseTagEl.classList.remove('armored', 'phase-two');
    }

    if (sim.stats.targetingUnlocked) {
      this.targetingBtn.classList.remove('hidden');
      this.targetingLabel.textContent = TARGET_LABELS[sim.targetingPriority];
    } else {
      this.targetingBtn.classList.add('hidden');
    }

    this.matrixBtn.classList.toggle('hidden', !sim.stats.targetMatrixUnlocked);

    this.updateResponseChips(sim);
  }

  private updateResponseChips(sim: Simulation): void {
    const classMap: Record<ResponseId, string> = {
      feverPulse: 'fever',
      cytokineStorm: 'cytokine',
      adrenalineSurge: 'adrenaline',
    };
    const circumference = 2 * Math.PI * 19;

    for (const def of RESPONSE_DEFINITIONS) {
      const lvl = sim.responseLevels[def.id] ?? 0;
      const existing = this.responseChips.get(def.id);
      if (lvl <= 0) {
        if (existing) {
          existing.root.remove();
          this.responseChips.delete(def.id);
        }
        continue;
      }

      let chip = existing;
      if (!chip) {
        const root = document.createElement('button');
        root.type = 'button';
        root.id = `hud-resp-${def.id}`;
        root.className = `response-chip ${classMap[def.id]}`;
        root.dataset.mode = 'auto';
        root.title = `${def.name} (tap to toggle Auto/Boss-Sync, or fire when held)`;
        root.innerHTML = `
          <svg viewBox="0 0 44 44" aria-hidden="true">
            <circle class="ring-bg" cx="22" cy="22" r="19"/>
            <circle class="ring-fg" cx="22" cy="22" r="19" stroke-dasharray="${circumference.toFixed(1)}" stroke-dashoffset="0"/>
          </svg>
          <span class="response-chip-label">${def.shortLabel}</span>
          <span class="response-mode-pip" aria-hidden="true">A</span>
        `;
        root.addEventListener('click', () => {
          this.onResponseClick?.(def.id);
        });
        const fg = root.querySelector('.ring-fg') as SVGCircleElement;
        const label = root.querySelector('.response-chip-label') as HTMLElement;
        const pip = root.querySelector('.response-mode-pip') as HTMLElement;
        this.responseDock.appendChild(root);
        chip = { root, fg, label, pip };
        this.responseChips.set(def.id, chip);
      }

      const maxCd = getResponseCooldown(def, lvl);
      const rem = Math.max(0, sim.responseCooldowns[def.id] ?? 0);
      const readyRatio = Math.max(0, Math.min(1, 1 - rem / maxCd));
      chip.fg.style.strokeDashoffset = (circumference * (1 - readyRatio)).toFixed(2);
      const isActive = def.id === 'adrenalineSurge' && sim.adrenalineTimer > 0;
      const mode = sim.responseModes[def.id] ?? 'auto';
      const isHeldReady = sim.isResponseHeldForBoss(def.id);

      chip.root.dataset.mode = mode;
      chip.root.classList.toggle('active', isActive);
      chip.root.classList.toggle('held-ready', isHeldReady);
      chip.pip.textContent = mode === 'bossSync' ? 'B' : 'A';
      chip.label.textContent = isActive
        ? 'ON'
        : isHeldReady
          ? 'HOLD'
          : rem > 0.5
            ? `${Math.ceil(rem)}`
            : def.shortLabel;
      chip.root.setAttribute(
        'aria-label',
        `${def.name}: ${mode === 'bossSync' ? 'Boss-Sync' : 'Auto'}${isHeldReady ? ', ready to fire manually' : ''}`,
      );
    }
  }
}
