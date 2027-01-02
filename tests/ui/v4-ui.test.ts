// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { createEmptyTelemetrySnapshot } from '../../src/data/strains';
import type { RunSummary } from '../../src/data/types';
import { Simulation } from '../../src/engine/simulation';
import { createDefaultSave } from '../../src/storage/save';
import { CodexModal } from '../../src/ui/codex';
import { AdaptationDeck } from '../../src/ui/deck';
import { HudView } from '../../src/ui/hud';
import { GenomeLabView } from '../../src/ui/lab';
import {
  IncubationModal,
  PauseOverlay,
  RunSummaryModal,
  SettingsModal,
  TargetMatrixModal,
  ToastManager,
} from '../../src/ui/modals';
import { MutagenBayModal } from '../../src/ui/mutagens';
import { OnboardingGuide } from '../../src/ui/onboarding';

function makeMockSim(overrides: Partial<Simulation> = {}): Simulation {
  return {
    wave: 10,
    waveProgress: 0.4,
    strain: { id: 1, name: 'Benign Flora', shortName: 'S1' },
    atp: 150,
    dnaEarned: 45,
    gameSpeed: 2,
    targetingPriority: 'closest',
    pendingDrafts: [],
    responseLevels: {},
    stats: {
      targetingUnlocked: true,
      targetMatrixUnlocked: true,
      unlockedResponses: [],
      responseLevels: {},
      maxHealth: 100,
    },
    getActiveBoss: () => null,
    getWaveProgress: () => 0.4,
    getBossIncomingCountdown: () => 0,
    getDpsToWaveHpRatio: () => 1.35,
    getResponseState: () => ({ cooldown: 0, maxCooldown: 10, ready: false, mode: 'auto', held: false }),
    isResponseHeldForBoss: () => false,
    ...overrides,
  } as unknown as Simulation;
}

describe('v4 UI Components', () => {
  it('MutagenBayModal decouples preset select vs load and renders overclock on Lv. 5 cards', () => {
    const onLoadPreset = vi.fn();
    const onOverclock = vi.fn();
    const modal = new MutagenBayModal({
      onClose: () => {},
      onUnlockSlot: () => {},
      onSynthesize: () => null,
      onToggleEquip: () => {},
      onLoadPreset,
      onSavePreset: () => {},
      onOverclock,
    });

    const save = createDefaultSave();
    save.mutagenBayUnlocked = true;
    save.plasmids = 500;
    // Max out cytotoxicSurge (15 copies = Lv 5)
    save.mutagenCopies.cytotoxicSurge = 15;
    save.mutagenPresets[0] = { name: 'Farm', mutagens: ['cytotoxicSurge'] };
    save.mutagenPresets[1] = { name: 'Push', mutagens: [] };
    modal.render(save);

    const presetBtns = Array.from(modal.el.querySelectorAll<HTMLButtonElement>('.mutagen-preset-btn'));
    const loadBtn = modal.el.querySelector<HTMLButtonElement>('#mutagen-preset-load')!;
    expect(presetBtns).toHaveLength(3);
    expect(loadBtn.disabled).toBe(false);

    // Tapping empty Push preset must NOT fire onLoadPreset and must disable Load
    presetBtns[1].click();
    expect(onLoadPreset).not.toHaveBeenCalled();
    expect(loadBtn.disabled).toBe(true);

    // Tapping populated Farm preset still does not auto-load; clicking Load fires it
    presetBtns[0].click();
    expect(onLoadPreset).not.toHaveBeenCalled();
    expect(loadBtn.disabled).toBe(false);
    loadBtn.click();
    expect(onLoadPreset).toHaveBeenCalledWith(0);

    // Lv. 5 card renders Overclock button
    const ocBtn = modal.el.querySelector<HTMLButtonElement>(
      '.mutagen-overclock-btn[data-mutagen-id="cytotoxicSurge"]',
    );
    expect(ocBtn).not.toBeNull();
    expect(ocBtn!.disabled).toBe(false);
    ocBtn!.click();
    expect(onOverclock).toHaveBeenCalledWith('cytotoxicSurge');
  });

  it('GenomeLabView renders 3 phenotypes, keeps 1 header button, and gates Strain 5 pressure strip', () => {
    const onSelectPhenotype = vi.fn();
    const onTogglePressure = vi.fn();
    const view = new GenomeLabView({
      onStartRun: () => {},
      onSelectStrain: () => {},
      onSelectPhenotype,
      onTogglePressure,
      onBuyGenomeStat: () => {},
      onUnlockTrait: () => {},
      onOpenSettings: () => {},
      onOpenMutagenBay: () => {},
    });

    const save = createDefaultSave();
    save.unlockedStrains = 4;
    save.selectedStrain = 4;
    view.render(save);

    expect(view.el.querySelectorAll('.lab-header-right button')).toHaveLength(1);
    const phenoBtns = view.el.querySelectorAll<HTMLButtonElement>('.phenotype-btn');
    expect(phenoBtns).toHaveLength(3);
    expect(view.el.querySelector('#pressure-strip')!.classList.contains('hidden')).toBe(true);

    phenoBtns[1].click();
    expect(onSelectPhenotype).toHaveBeenCalledWith('neutrophil');
    expect(view.el.querySelector('#phenotype-info')?.textContent).toContain('Neutrophil');
    expect(view.el.querySelector('#phenotype-info')?.textContent).toContain('+30% Rate');
    expect(view.el.querySelector('#phenotype-info')?.textContent).toContain('45% Slow NET / 7s');

    // Unlock Strain 5 and select it -> pressure strip appears
    save.unlockedStrains = 5;
    save.selectedStrain = 5;
    view.render(save);
    const pressureStrip = view.el.querySelector('#pressure-strip')!;
    expect(pressureStrip.classList.contains('hidden')).toBe(false);
    const chips = pressureStrip.querySelectorAll<HTMLButtonElement>('.pressure-chip');
    expect(chips.length).toBeGreaterThanOrEqual(4);
    chips[0].click();
    expect(onTogglePressure).toHaveBeenCalledTimes(1);
  });

  it('HudView keeps 3 buttons in .hud-row, toggles DPS ratio pill, and gates Target Matrix button', () => {
    const onOpenTargetMatrix = vi.fn();
    const hud = new HudView({
      onCycleSpeed: () => {},
      onPause: () => {},
      onSettings: () => {},
      onOpenTargetMatrix,
    });
    const bottom = hud.createBottomOverlay();
    expect(hud.el.querySelectorAll('.hud-row button')).toHaveLength(3);

    const dpsPill = hud.el.querySelector('#hud-dps-pill')!;
    const matrixBtn = bottom.querySelector<HTMLButtonElement>('#hud-matrix-btn')!;

    hud.update(makeMockSim({ stats: { targetingUnlocked: true, targetMatrixUnlocked: false, unlockedResponses: [], responseLevels: {}, maxHealth: 100 } as unknown as Simulation['stats'] }), 0);
    expect(matrixBtn.classList.contains('hidden')).toBe(true);

    hud.update(makeMockSim(), 0);
    expect(matrixBtn.classList.contains('hidden')).toBe(false);
    matrixBtn.click();
    expect(onOpenTargetMatrix).toHaveBeenCalledTimes(1);

    hud.setShowDpsRatio(false);
    expect(dpsPill.classList.contains('hidden')).toBe(true);
    hud.setShowDpsRatio(true);
    expect(dpsPill.classList.contains('hidden')).toBe(false);
  });

  it('CodexModal renders Immune Memory bars and Culture Log History tab with filter and SVG sparkline', () => {
    const save = createDefaultSave();
    save.codex.bacillus = { discovered: true, kills: 1200, firstSeenWave: 1 };
    save.runHistory = [
      {
        id: 2,
        timestamp: '2026-12-27T01:00:00Z',
        strainId: 1,
        phenotype: 'macrophage',
        pressureCount: 0,
        waveReached: 24,
        duration: 240,
        realDuration: 120,
        kills: 400,
        bossKills: 2,
        totalDnaEarned: 120,
        totalPlasmidsEarned: 4,
        dnaPerMin: 60,
        atpPerMin: 500,
        plasmidsPerHour: 120,
        causeOfBreach: null,
        equippedMutagens: [],
        activePerks: {},
      },
      {
        id: 1,
        timestamp: '2026-12-27T00:00:00Z',
        strainId: 2,
        phenotype: 'nkCell',
        pressureCount: 0,
        waveReached: 18,
        duration: 180,
        realDuration: 90,
        kills: 250,
        bossKills: 1,
        totalDnaEarned: 150,
        totalPlasmidsEarned: 6,
        dnaPerMin: 100,
        atpPerMin: 400,
        plasmidsPerHour: 240,
        causeOfBreach: null,
        equippedMutagens: [],
        activePerks: {},
      },
    ];

    const codex = new CodexModal({
      getSave: () => save,
      getActiveSim: () => null,
    });
    codex.show('specimens');
    expect(codex.el.querySelectorAll('.memory-bar-wrap').length).toBeGreaterThan(0);

    codex.el.querySelector<HTMLButtonElement>('#codex-tab-history')!.click();
    expect(codex.el.querySelector('#history-compare-panel')).not.toBeNull();
    expect(codex.el.querySelector('svg')).not.toBeNull();

    codex.el.querySelector<HTMLButtonElement>('.history-filter-btn[data-strain="1"]')!.click();
    expect(
      codex.el.querySelector<HTMLButtonElement>('.history-filter-btn[data-strain="1"]')!.classList.contains('active'),
    ).toBe(true);
    codex.hide();
  });

  it('IncubationModal, TargetMatrixModal, OnboardingGuide, RunSummaryModal, and SettingsModal wire v4 controls', () => {
    const onCollect = vi.fn();
    const inc = new IncubationModal({ onCollect });
    const report = { elapsedSec: 3600, cappedSec: 3600, capHours: 4, ratePct: 20, dnaEarned: 500, plasmidsEarned: 2 };
    inc.show(report);
    expect(inc.isVisible()).toBe(true);
    inc.el.querySelector<HTMLButtonElement>('#incubation-collect-btn')!.click();
    expect(onCollect).toHaveBeenCalledWith(report);
    expect(inc.isVisible()).toBe(false);

    const onSaveMatrix = vi.fn();
    const matrix = new TargetMatrixModal({ onSave: onSaveMatrix });
    matrix.show(['phage', 'closest']);
    matrix.el.querySelector<HTMLButtonElement>('.matrix-rule-btn[data-rule="boss"]')!.click();
    matrix.el.querySelector<HTMLButtonElement>('#matrix-save-btn')!.click();
    expect(onSaveMatrix).toHaveBeenCalledWith(['phage', 'closest', 'boss']);

    const onDismiss = vi.fn();
    const guide = new OnboardingGuide({ onDismiss });
    guide.showStep(0);
    expect(guide.isVisible()).toBe(true);
    guide.el.querySelector<HTMLButtonElement>('#onboarding-dismiss-btn')!.click();
    expect(guide.isVisible()).toBe(false);
    expect(onDismiss).toHaveBeenCalledTimes(1);

    const onShare = vi.fn();
    const onCancelAutoRetry = vi.fn();
    const summaryModal = new RunSummaryModal({
      onRetry: () => {},
      onLab: () => {},
      onShare,
      onCancelAutoRetry,
    });
    const fakeSummary: RunSummary = {
      strainId: 1,
      waveReached: 12,
      isNewRecord: true,
      unlockedStrainId: null,
      unlockedMutagenBay: false,
      duration: 120,
      kills: 200,
      bossKills: 1,
      atpSpent: 500,
      peakDps: 80,
      dnaFromKills: 40,
      dnaFromWaves: 20,
      dnaFromBosses: 15,
      totalDnaEarned: 75,
      plasmidsFromBosses: 3,
      plasmidsFromMilestones: 0,
      totalPlasmidsEarned: 3,
    };
    summaryModal.show(fakeSummary);
    expect(summaryModal.isVisible()).toBe(true);
    summaryModal.updateAutoRetry(4.2, 5);
    expect(summaryModal.el.querySelector('#summary-autoretry-bar')!.classList.contains('hidden')).toBe(false);
    summaryModal.el.querySelector<HTMLButtonElement>('#summary-share-btn')!.click();
    expect(onShare).toHaveBeenCalledWith(fakeSummary);
    summaryModal.el.querySelector<HTMLButtonElement>('#summary-autoretry-cancel')!.click();
    expect(onCancelAutoRetry).toHaveBeenCalledTimes(1);
    expect(summaryModal.el.querySelector('#summary-autoretry-bar')!.classList.contains('hidden')).toBe(true);

    const save = createDefaultSave();
    const onUpdateSettings = vi.fn((patch) => {
      save.settings = { ...save.settings, ...patch };
    });
    const settingsModal = new SettingsModal({
      getSettings: () => save.settings,
      onUpdateSettings,
      getSchemaVersion: () => 4,
      isAutoReInoculateUnlocked: () => true,
    });
    settingsModal.show();
    settingsModal.el.querySelector<HTMLButtonElement>('#opt-dpsratio')!.click();
    settingsModal.el.querySelector<HTMLButtonElement>('#opt-colorblind')!.click();
    settingsModal.el.querySelector<HTMLButtonElement>('#opt-ambient')!.click();
    const ambVol = settingsModal.el.querySelector<HTMLInputElement>('#opt-ambient-volume')!;
    ambVol.value = '0.6';
    ambVol.dispatchEvent(new Event('input'));
    settingsModal.el.querySelector<HTMLButtonElement>('#opt-autoreinoculate')!.click();

    expect(save.settings.showDpsRatio).toBe(false);
    expect(save.settings.colorblindMode).toBe(true);
    expect(save.settings.ambientEnabled).toBe(true);
    expect(save.settings.ambientVolume).toBeCloseTo(0.6);
    expect(save.settings.autoReInoculate).toBe(true);
  });

  it('resets RunSummaryModal scrollTop on show() and preserves modal scroll/flex CSS rules', () => {
    const summaryModal = new RunSummaryModal({
      onRetry: () => {},
      onLab: () => {},
    });
    const fakeSummary: RunSummary = {
      strainId: 1,
      waveReached: 20,
      isNewRecord: false,
      unlockedStrainId: null,
      unlockedMutagenBay: false,
      duration: 240,
      kills: 489,
      bossKills: 2,
      atpSpent: 7037,
      peakDps: 7455,
      dnaFromKills: 3829,
      dnaFromWaves: 800,
      dnaFromBosses: 387,
      totalDnaEarned: 5016,
      plasmidsFromBosses: 3,
      plasmidsFromMilestones: 0,
      totalPlasmidsEarned: 3,
    };

    summaryModal.show(fakeSummary);
    const bodyEl = summaryModal.el.querySelector<HTMLElement>('#summary-body')!;
    bodyEl.scrollTop = 260;
    expect(bodyEl.scrollTop).toBe(260);
    summaryModal.show(fakeSummary);
    expect(bodyEl.scrollTop).toBe(0);

    const css = readFileSync(resolve(process.cwd(), 'src/styles/main.css'), 'utf8');
    const ruleBody = (selector: string): string => {
      const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const match = css.match(new RegExp(`${escaped}\\s*\\{([^}]*)\\}`));
      expect(match, `Missing CSS block for ${selector}`).not.toBeNull();
      return match![1];
    };

    expect(ruleBody('.modal-header')).toMatch(/flex-shrink:\s*0/);
    expect(ruleBody('.modal-footer')).toMatch(/flex-shrink:\s*0/);
    expect(ruleBody('.summary-autoretry-bar')).toMatch(/flex-shrink:\s*0/);
    expect(ruleBody('.modal-body > *')).toMatch(/flex-shrink:\s*0/);

    const modalBody = ruleBody('.modal-body');
    expect(modalBody).toMatch(/flex:\s*1\s+1\s+auto/);
    expect(modalBody).toMatch(/overflow-y:\s*auto/);
    expect(modalBody).toMatch(/overscroll-behavior:\s*contain/);
    expect(modalBody).toMatch(/touch-action:\s*pan-y/);
  });

  it('implements all 7 UI polish improvements cleanly across Lab, Deck, RunSummary, Pause, Toasts, and CSS', () => {
    // 1 & 6 & 3: GenomeLab collapsible Culture Setup drawer, unified tab names, and affordable tab dots
    const save = createDefaultSave();
    save.unlockedStrains = 5;
    save.selectedStrain = 5;
    save.pressureModifiers = ['hypoxicMedium'];
    save.dna = 500;
    const lab = new GenomeLabView({
      onStartRun: () => {},
      onSelectStrain: () => {},
      onBuyGenomeStat: () => {},
      onUnlockTrait: () => {},
      onOpenSettings: () => {},
      onOpenMutagenBay: () => {},
    });
    lab.render(save);

    const drawer = lab.el.querySelector('#culture-setup-drawer')!;
    const toggleBtn = lab.el.querySelector<HTMLButtonElement>('#culture-setup-toggle')!;
    expect(drawer.classList.contains('collapsed')).toBe(true);
    expect(toggleBtn.getAttribute('aria-expanded')).toBe('false');
    expect(lab.el.querySelector('#culture-setup-summary')!.textContent).toContain('1P');

    toggleBtn.click();
    expect(drawer.classList.contains('collapsed')).toBe(false);
    expect(toggleBtn.getAttribute('aria-expanded')).toBe('true');

    // Unified tab labels matching Run Deck
    expect(lab.el.querySelector('#lab-tab-antibodies')?.textContent?.trim()).toBe('Antibodies');
    expect(lab.el.querySelector('#lab-tab-membrane')?.textContent?.trim()).toBe('Membrane');
    expect(lab.el.querySelector('#lab-tab-metabolism')?.textContent?.trim()).toBe('Metabolism');
    expect(
      lab.el.querySelector('#lab-tab-antibodies .tab-afford-dot')?.classList.contains('hidden'),
    ).toBe(false);

    // 2: RunSummaryModal Hero strip, Overview/Autopsy tabs, and ToastManager.clear()
    const toasts = new ToastManager();
    toasts.show('Wave 20 Boss: Carapace Hardened!', 'warn');
    expect(toasts.el.children.length).toBe(1);
    toasts.clear();
    expect(toasts.el.children.length).toBe(0);

    const summaryModal = new RunSummaryModal({ onRetry: () => {}, onLab: () => {} });
    const snap = createEmptyTelemetrySnapshot();
    snap.damageDealt.antibody = 500;
    summaryModal.show({
      strainId: 5,
      waveReached: 20,
      isNewRecord: true,
      unlockedStrainId: null,
      unlockedMutagenBay: false,
      duration: 240,
      kills: 489,
      bossKills: 2,
      atpSpent: 7037,
      peakDps: 7455,
      dnaFromKills: 3829,
      dnaFromWaves: 800,
      dnaFromBosses: 387,
      totalDnaEarned: 5016,
      plasmidsFromBosses: 3,
      plasmidsFromMilestones: 0,
      totalPlasmidsEarned: 3,
      telemetry: {
        ...snap,
        causeOfBreach: { pathogenType: 'superbug', fatalDamage: 367, wave: 20 },
        realDuration: 120,
        simDuration: 240,
        atpEarned: 8000,
        dnaPerMin: 2508,
        atpPerMin: 4000,
        plasmidsPerHour: 90,
      },
    });
    expect(summaryModal.el.querySelectorAll('#summary-hero-grid .summary-hero-box')).toHaveLength(3);
    expect(summaryModal.el.querySelector('#summary-panel-overview')!.classList.contains('hidden')).toBe(false);
    expect(summaryModal.el.querySelector('#summary-panel-autopsy')!.classList.contains('hidden')).toBe(true);
    summaryModal.el.querySelector<HTMLButtonElement>('#summary-tab-autopsy')!.click();
    expect(summaryModal.el.querySelector('#summary-panel-overview')!.classList.contains('hidden')).toBe(true);
    expect(summaryModal.el.querySelector('#summary-panel-autopsy')!.classList.contains('hidden')).toBe(false);

    // 4: PauseOverlay 2x2 action grid + collapsed Autopsy accordion
    const pause = new PauseOverlay({
      onResume: () => {},
      onSettings: () => {},
      onOpenCodex: () => {},
      onOpenDimmer: () => {},
      onReturnToLab: () => {},
      onEndRun: () => {},
    });
    pause.show('Paused', {
      equippedMutagens: [],
      shield: 0,
      maxShield: 0,
      mitosisUsed: false,
      telemetry: {
        ...snap,
        causeOfBreach: null,
        realDuration: 60,
        simDuration: 120,
        atpEarned: 500,
        dnaPerMin: 10,
        atpPerMin: 500,
        plasmidsPerHour: 0,
      },
    });
    expect(pause.el.querySelectorAll('.pause-actions-grid button')).toHaveLength(4);
    const details = pause.el.querySelector<HTMLDetailsElement>('#pause-autopsy-details')!;
    expect(details.open).toBe(false);
    expect(details.classList.contains('hidden')).toBe(false);

    // 5 & 3: AdaptationDeck single-line Integrity, collapsible Autonomic pill, and tab afford dots
    const sim = new Simulation();
    sim.startRun({
      strainId: 1,
      genomeLevels: {},
      unlockedTraits: {},
      researchLevels: { autonomicReflex: 3 },
    });
    sim.atp = 500;
    const deck = new AdaptationDeck({ onPurchase: () => {} });
    deck.update(sim);
    expect(deck.el.querySelector('.integrity-label')?.textContent?.trim()).toBe('Integrity');
    const autoDrawer = deck.el.querySelector('#autonomic-drawer')!;
    const autoExpandBtn = deck.el.querySelector<HTMLButtonElement>('#autonomic-expand-btn')!;
    expect(autoDrawer.classList.contains('collapsed')).toBe(true);
    autoExpandBtn.click();
    expect(autoDrawer.classList.contains('collapsed')).toBe(false);
    expect(deck.el.querySelector('#tab-antibodies .tab-afford-dot')?.classList.contains('hidden')).toBe(false);

    // 7: Raised muted text contrast token
    const css = readFileSync(resolve(process.cwd(), 'src/styles/main.css'), 'utf8');
    expect(css).toContain('--text-muted: #7b9bb0;');
  });

  it('AdaptationDeck renders Priority strategy, Buy x1/x10/MAX button, ranked pin badges, and priority reorder chips', () => {
    const sim = new Simulation();
    sim.startRun({
      strainId: 1,
      genomeLevels: {},
      unlockedTraits: {},
      researchLevels: { autonomicReflex: 3 },
      autonomicConfig: {
        enabled: true,
        mode: 'pinned',
        pinnedStats: ['cytotoxicity', 'secretionRate'],
        strategy: 'priority',
        atpReserve: 500,
        buyAmount: 10,
      },
    });
    const onCycleBuyAmount = vi.fn();
    const promoted: string[] = [];
    const deck = new AdaptationDeck({
      onPurchase: () => {},
      onCycleAutonomicBuyAmount: onCycleBuyAmount,
      onPromotePinnedStat: (id) => promoted.push(id),
    });
    deck.update(sim);

    expect(deck.el.querySelector('#autonomic-strategy-btn')?.textContent).toBe('Priority');
    const buyBtn = deck.el.querySelector<HTMLButtonElement>('#autonomic-buy-amount-btn')!;
    expect(buyBtn.textContent).toBe('Buy x10');
    expect(buyBtn.classList.contains('active')).toBe(true);
    buyBtn.click();
    expect(onCycleBuyAmount).toHaveBeenCalledTimes(1);

    expect(deck.el.querySelector('#autonomic-expand-btn')?.textContent).toContain('Prio · x10');
    expect(deck.el.querySelector('#upg-card-cytotoxicity .card-pin-btn')?.textContent).toBe('📌1');
    expect(deck.el.querySelector('#upg-card-secretionRate .card-pin-btn')?.textContent).toBe('📌2');

    const prioRow = deck.el.querySelector('#autonomic-priority-row')!;
    expect(prioRow.classList.contains('hidden')).toBe(false);
    const chips = prioRow.querySelectorAll<HTMLButtonElement>('.auto-priority-chip');
    expect(chips).toHaveLength(2);
    expect(chips[0].disabled).toBe(true);
    chips[1].click();
    expect(promoted).toEqual(['secretionRate']);
  });
});
