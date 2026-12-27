// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PATHOGEN_TYPES, createEmptyTelemetrySnapshot } from '../../src/data/strains';
import type { CombatTelemetry, ResponseId, StatId } from '../../src/data/types';
import { Simulation } from '../../src/engine/simulation';
import { createDefaultSave } from '../../src/storage/save';
import { renderAutopsyHtml } from '../../src/ui/autopsy';
import { CodexModal } from '../../src/ui/codex';
import { AdaptationDeck } from '../../src/ui/deck';
import { OledDimmer } from '../../src/ui/dimmer';
import { DraftModal, renderActivePerkChipsHtml } from '../../src/ui/draft';
import { HudView } from '../../src/ui/hud';
import { GenomeLabView } from '../../src/ui/lab';
import { CrisprConfirmModal, PauseOverlay, RunSummaryModal, SettingsModal } from '../../src/ui/modals';
import { MutagenBayModal } from '../../src/ui/mutagens';
import { PwaUpdateBanner } from '../../src/ui/pwaBanner';

function makeSampleTelemetry(): CombatTelemetry {
  const snap = createEmptyTelemetrySnapshot();
  snap.damageDealt.antibody = 1200;
  snap.damageDealt.crit = 600;
  snap.damageTakenByPathogen.amoeba = 180;
  return {
    ...snap,
    causeOfBreach: { pathogenType: 'amoeba', fatalDamage: 95, wave: 12 },
    realDuration: 120,
    simDuration: 240,
    atpEarned: 600,
    dnaPerMin: 12.5,
    atpPerMin: 300,
    plasmidsPerHour: 15,
  };
}

describe('M5 UI Components & Views', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('DraftModal renders 3 choices with trade-off warning and emits perk selection', () => {
    const picked: Array<{ id: string; draftId: number }> = [];
    let deferred = 0;
    const modal = new DraftModal({
      onSelectPerk: (id, draftId) => picked.push({ id, draftId }),
      onDefer: () => {
        deferred++;
      },
    });
    document.body.appendChild(modal.el);

    modal.show(
      { id: 7, wave: 15, choices: ['hyperAntibodies', 'cytokineOverload', 'genomicSiphon'] },
      { hyperAntibodies: 1 },
      2,
    );
    expect(modal.isVisible()).toBe(true);
    expect(modal.el.querySelector('#draft-queue-meta')?.textContent).toBe('2 Pending');
    const cards = modal.el.querySelectorAll('.draft-card');
    expect(cards.length).toBe(3);
    expect(modal.el.querySelector('.draft-card[data-perk-id="cytokineOverload"] .draft-tradeoff')?.textContent).toContain('-25%');

    (cards[1] as HTMLButtonElement).click();
    expect(picked).toEqual([{ id: 'cytokineOverload', draftId: 7 }]);

    (modal.el.querySelector('#draft-defer-btn') as HTMLButtonElement).click();
    expect(deferred).toBe(1);
    expect(modal.isVisible()).toBe(false);

    const chipsHtml = renderActivePerkChipsHtml({ hyperAntibodies: 2, genomicSiphon: 1 }, [
      'hyperAntibodies',
      'genomicSiphon',
    ]);
    expect(chipsHtml).toContain('data-perk-id="hyperAntibodies"');
    expect(chipsHtml).toContain('×2');
  });

  it('renderAutopsyHtml renders breach banner, rates, and sorted bars', () => {
    const html = renderAutopsyHtml(makeSampleTelemetry());
    const wrap = document.createElement('div');
    wrap.innerHTML = html;
    expect(wrap.querySelector('.autopsy-section')).not.toBeNull();
    expect(wrap.querySelector('.autopsy-breach-banner')?.classList.contains('hidden')).toBe(false);
    expect(wrap.querySelector('.autopsy-breach-banner')?.textContent).toContain('Toxin Amoeba');
    expect(wrap.querySelector('.efficiency-grid')?.textContent).toContain('DNA/min');
    expect(wrap.querySelector('.efficiency-grid')?.textContent).toContain('ATP/min');
    expect(wrap.querySelector('.efficiency-grid')?.textContent).toContain('Plasmids/hr');
    expect(wrap.querySelectorAll('.autopsy-dealt-list .autopsy-bar-row').length).toBe(2);
    expect(wrap.querySelectorAll('.autopsy-taken-list .autopsy-bar-row').length).toBe(1);
  });

  it('OledDimmer shifts vitals for burn-in protection and stops propagation on wake', () => {
    const sim = new Simulation();
    sim.startRun({ strainId: 1, genomeLevels: {}, unlockedTraits: {} });
    let woke = 0;
    const dimmer = new OledDimmer({ onWake: () => woke++ });
    const parent = document.createElement('div');
    let parentClicks = 0;
    parent.addEventListener('click', () => parentClicks++);
    parent.appendChild(dimmer.el);
    document.body.appendChild(parent);

    dimmer.show(sim, 40, 1000);
    expect(dimmer.isActive()).toBe(true);
    const vitals = dimmer.el.querySelector('#dimmer-vitals') as HTMLElement;
    const t0 = vitals.style.transform;
    dimmer.update(sim, 40, 30000);
    expect(vitals.style.transform).not.toBe(t0);

    // Click immediately after show() is guarded (250ms), click later wakes & stops propagation
    vi.spyOn(performance, 'now').mockReturnValue(1100);
    dimmer.el.click();
    expect(woke).toBe(0);
    expect(parentClicks).toBe(0);

    vi.spyOn(performance, 'now').mockReturnValue(2000);
    dimmer.el.click();
    expect(woke).toBe(1);
    expect(parentClicks).toBe(0);
    expect(dimmer.isActive()).toBe(false);
  });

  it('CodexModal renders 8 specimen cards, cancels single RAF on tab-switch/hide/hidden, and renders multipliers', () => {
    const rafCallbacks: FrameRequestCallback[] = [];
    const cancelled: number[] = [];
    let nextId = 1;
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      rafCallbacks.push(cb);
      return nextId++;
    });
    vi.stubGlobal('cancelAnimationFrame', (id: number) => {
      cancelled.push(id);
    });

    const save = createDefaultSave();
    save.codex.bacillus = { discovered: true, kills: 12, firstSeenWave: 1 };
    const codex = new CodexModal({
      getSave: () => save,
      getActiveSim: () => null,
    });
    document.body.appendChild(codex.el);

    codex.show('specimens');
    expect(codex.el.querySelectorAll('.codex-specimen-card').length).toBe(PATHOGEN_TYPES.length);
    for (const type of PATHOGEN_TYPES) {
      expect(codex.el.querySelector(`.codex-specimen-card[data-pathogen="${type}"] canvas.codex-preview-canvas`)).not.toBeNull();
    }

    // happy-dom lacks 2D canvas context so test RAF cancellation cleanly with a mock context
    const fakeCtx = new Proxy(
      { clearRect: vi.fn(), save: vi.fn(), restore: vi.fn(), createRadialGradient: () => ({ addColorStop: vi.fn() }), createLinearGradient: () => ({ addColorStop: vi.fn() }) },
      { get: (t, p) => (p in t ? (t as Record<PropertyKey, unknown>)[p] : vi.fn()) },
    );
    const origGetCtx = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = (() => fakeCtx) as unknown as typeof HTMLCanvasElement.prototype.getContext;
    try {
      codex.hide();
      codex.show('specimens');
      expect(rafCallbacks.length).toBe(1);

      // Switching to Multipliers cancels active RAF and displays rows
      (codex.el.querySelector('#codex-tab-multipliers') as HTMLButtonElement).click();
      expect(cancelled.length).toBeGreaterThanOrEqual(1);
      expect(codex.el.querySelectorAll('.multiplier-row').length).toBeGreaterThan(5);
      expect(codex.el.querySelector('.multiplier-row[data-stat="globalDnaMult"]')).not.toBeNull();

      // Re-open specimens and trigger document.hidden
      (codex.el.querySelector('#codex-tab-specimens') as HTMLButtonElement).click();
      const cancelBefore = cancelled.length;
      Object.defineProperty(document, 'hidden', { value: true, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
      expect(cancelled.length).toBe(cancelBefore + 1);
      Object.defineProperty(document, 'hidden', { value: false, configurable: true });

      // Hide cancels cleanly
      codex.show('specimens');
      const cancelBeforeHide = cancelled.length;
      codex.hide();
      expect(cancelled.length).toBe(cancelBeforeHide + 1);
    } finally {
      HTMLCanvasElement.prototype.getContext = origGetCtx;
      codex.dispose();
    }
  });

  it('PwaUpdateBanner shows prompt text, deduplicates reload clicks, and supports dismiss', async () => {
    let resolveReload!: () => void;
    const onReload = vi.fn(
      () =>
        new Promise<void>((res) => {
          resolveReload = res;
        }),
    );
    const banner = new PwaUpdateBanner({ onReload });
    document.body.appendChild(banner.el);
    expect(banner.isVisible()).toBe(false);

    banner.show();
    expect(banner.isVisible()).toBe(true);
    const reloadBtn = banner.el.querySelector('#pwa-reload-btn') as HTMLButtonElement;
    expect(reloadBtn.textContent?.trim()).toBe('Update Ready — Tap to Reload');

    reloadBtn.click();
    reloadBtn.click();
    expect(onReload).toHaveBeenCalledTimes(1);
    resolveReload();
    await Promise.resolve();

    (banner.el.querySelector('#pwa-dismiss-btn') as HTMLButtonElement).click();
    expect(banner.isVisible()).toBe(false);
  });

  it('HudView updates draft pill, boss phase tag + notch, dimmer btn, and interactive response buttons', () => {
    const sim = new Simulation();
    sim.startRun({
      strainId: 1,
      genomeLevels: {},
      unlockedTraits: {},
      responseLevels: { feverPulse: 1 },
    });
    const clicked: string[] = [];
    let draftOpened = 0;
    let dimmerOpened = 0;
    const hud = new HudView({
      onCycleSpeed: () => {},
      onPause: () => {},
      onSettings: () => {},
      onOpenDraft: () => draftOpened++,
      onOpenDimmer: () => dimmerOpened++,
      onResponseClick: (id: ResponseId) => clicked.push(id),
    });
    document.body.appendChild(hud.el);
    document.body.appendChild(hud.createBottomOverlay());

    sim.pendingDrafts.push({ id: 1, wave: 15, choices: ['hyperAntibodies', 'atpCatalyst', 'genomicSiphon'] });
    const boss = sim.pathogens.acquire()!;
    Object.assign(boss, { id: 99, type: 'superbug', hp: 400, maxHp: 1000, bossArmorTimer: 3, bossPhaseTriggered: true });
    hud.update(sim, 0);

    expect(hud.el.querySelector('#hud-draft-btn')?.classList.contains('hidden')).toBe(false);
    expect(hud.el.querySelector('#hud-draft-count')?.textContent).toBe('1');
    expect(hud.el.querySelector('#hud-boss-phase-tag')?.textContent).toBe('ARMORED');
    expect(hud.el.querySelector('.boss-bar-notch')).not.toBeNull();
    // .hud-row must NOT gain extra buttons
    expect(hud.el.querySelectorAll('.hud-row button').length).toBe(3);

    (hud.el.querySelector('#hud-draft-btn') as HTMLButtonElement).click();
    expect(draftOpened).toBe(1);
    (document.querySelector('#hud-dimmer-btn') as HTMLButtonElement).click();
    expect(dimmerOpened).toBe(1);

    const respBtn = document.querySelector('#hud-resp-feverPulse') as HTMLButtonElement;
    expect(respBtn.tagName).toBe('BUTTON');
    expect(respBtn.dataset.mode).toBe('auto');
    respBtn.click();
    expect(clicked).toEqual(['feverPulse']);
  });

  it('AdaptationDeck uses div role="button", sibling pin button with stopPropagation, classList.toggle preserving just-upgraded, and autonomic bar', () => {
    const sim = new Simulation();
    sim.startRun({
      strainId: 1,
      genomeLevels: {},
      unlockedTraits: {},
      researchLevels: { autonomicReflex: 3 },
    });
    sim.atp = 500;
    const purchases: StatId[] = [];
    const pins: StatId[] = [];
    const deck = new AdaptationDeck({
      onPurchase: (id) => purchases.push(id),
      onTogglePin: (id) => pins.push(id),
    });
    document.body.appendChild(deck.el);
    deck.update(sim);

    expect(deck.el.querySelector('#deck-autonomic-bar')?.classList.contains('hidden')).toBe(false);
    expect(deck.el.querySelector('#autonomic-mode-group')?.classList.contains('hidden')).toBe(false);

    const card = deck.el.querySelector('#upg-card-cytotoxicity') as HTMLElement;
    expect(card.tagName).toBe('DIV');
    expect(card.getAttribute('role')).toBe('button');

    const pinBtn = card.querySelector('.card-pin-btn') as HTMLButtonElement;
    expect(pinBtn.classList.contains('hidden')).toBe(false);
    pinBtn.click();
    expect(pins).toEqual(['cytotoxicity']);
    expect(purchases).toEqual([]);

    card.click();
    expect(purchases).toEqual(['cytotoxicity']);

    deck.flashCard('cytotoxicity');
    expect(card.classList.contains('just-upgraded')).toBe(true);
    deck.update(sim);
    expect(card.classList.contains('just-upgraded')).toBe(true);
  });

  it('SettingsModal supports Wake Lock N/A fallback, Haptics, locked Auto-Pick, and 5-tap hidden Dev reveal', () => {
    const save = createDefaultSave();
    const modal = new SettingsModal({
      getSettings: () => save.settings,
      onUpdateSettings: (patch) => {
        save.settings = { ...save.settings, ...patch };
      },
      getSchemaVersion: () => 3,
      isWakeLockSupported: () => false,
      isHapticsSupported: () => true,
      isAutoPickUnlocked: () => false,
      isDevInitiallyUnlocked: () => false,
      onExportString: () => '{}',
      onDevUnlockMutagenBay: () => {},
    });
    document.body.appendChild(modal.el);
    modal.show();

    const wakeBtn = modal.el.querySelector('#opt-wakelock') as HTMLButtonElement;
    expect(wakeBtn.disabled).toBe(true);
    expect(wakeBtn.textContent).toBe('N/A');
    const autoBtn = modal.el.querySelector('#opt-autopick') as HTMLButtonElement;
    expect(autoBtn.disabled).toBe(true);
    expect(autoBtn.textContent).toBe('LOCKED');

    const devBtn = modal.el.querySelector('#dev-unlock-mutagen-btn') as HTMLButtonElement;
    expect(devBtn.classList.contains('hidden')).toBe(true);
    const badge = modal.el.querySelector('#settings-schema-badge') as HTMLElement;
    for (let i = 0; i < 4; i++) badge.click();
    expect(devBtn.classList.contains('hidden')).toBe(true);
    badge.click();
    expect(devBtn.classList.contains('hidden')).toBe(false);
  });

  it('GenomeLabView, MutagenBayModal, PauseOverlay, RunSummaryModal, and CrisprConfirmModal expose all contracts', () => {
    const save = createDefaultSave();
    save.unlockedStrains = 2;
    save.selectedStrain = 2;
    save.highestWaveByStrain['1'] = 100;
    save.mutagenBayUnlocked = true;
    save.plasmids = 30;
    save.genomeLevels.cytotoxicity = 3;
    save.claimedMilestones = ['2:25'];

    const lab = new GenomeLabView({
      onStartRun: () => {},
      onSelectStrain: () => {},
      onBuyGenomeStat: () => {},
      onUnlockTrait: () => {},
      onOpenSettings: () => {},
      onOpenMutagenBay: () => {},
    });
    lab.render(save);
    expect(lab.el.querySelector('.strain-env-badge')?.textContent).toBe('Calcified Agar');
    expect(lab.el.querySelectorAll('.milestone-node').length).toBe(4);
    expect(lab.el.querySelector('.milestone-node[data-wave="25"]')?.classList.contains('claimed')).toBe(true);
    expect(lab.el.querySelector('#lab-codex-btn')).not.toBeNull();
    expect(lab.el.querySelector('#lab-crispr-card')).not.toBeNull();
    expect((lab.el.querySelector('#lab-crispr-btn') as HTMLButtonElement).disabled).toBe(false);
    // .lab-header-right must not gain extra buttons
    expect(lab.el.querySelectorAll('.lab-header-right button').length).toBe(1);

    const mutagen = new MutagenBayModal({
      onClose: () => {},
      onUnlockSlot: () => {},
      onSynthesize: () => null,
      onToggleEquip: () => {},
    });
    mutagen.render(save);
    expect(mutagen.el.querySelectorAll('.mutagen-preset-btn').length).toBe(3);
    expect(mutagen.el.querySelector('#mutagen-preset-save')).not.toBeNull();

    const pause = new PauseOverlay({
      onResume: () => {},
      onSettings: () => {},
      onOpenCodex: () => {},
      onOpenDimmer: () => {},
    });
    pause.show('Paused', {
      equippedMutagens: [],
      shield: 0,
      maxShield: 0,
      mitosisUsed: false,
      activePerks: { hyperAntibodies: 1 },
      perkOrder: ['hyperAntibodies'],
      telemetry: makeSampleTelemetry(),
    });
    expect(pause.el.querySelector('.modal-footer #pause-resume-btn')).not.toBeNull();
    expect(pause.el.querySelector('#pause-codex-btn')?.classList.contains('hidden')).toBe(false);
    expect(pause.el.querySelector('#pause-dimmer-btn')?.classList.contains('hidden')).toBe(false);
    expect(pause.el.querySelector('.autopsy-section')).not.toBeNull();
    expect(pause.el.querySelector('.perk-chip[data-perk-id="hyperAntibodies"]')).not.toBeNull();

    const summary = new RunSummaryModal({ onRetry: () => {}, onLab: () => {} });
    summary.show({
      strainId: 1,
      waveReached: 12,
      isNewRecord: true,
      unlockedStrainId: null,
      unlockedMutagenBay: false,
      duration: 240,
      kills: 100,
      bossKills: 1,
      atpSpent: 400,
      peakDps: 80,
      dnaFromKills: 30,
      dnaFromWaves: 20,
      dnaFromBosses: 10,
      totalDnaEarned: 60,
      plasmidsFromBosses: 2,
      plasmidsFromMilestones: 0,
      totalPlasmidsEarned: 2,
      activePerks: { genomicSiphon: 1 },
      perkOrder: ['genomicSiphon'],
      telemetry: makeSampleTelemetry(),
    });
    expect(summary.el.querySelector('#summary-body .autopsy-section')).not.toBeNull();
    expect(summary.el.querySelector('.perk-chip[data-perk-id="genomicSiphon"]')).not.toBeNull();

    const crispr = new CrisprConfirmModal({ onConfirm: () => {} });
    crispr.show(50, true, 20);
    expect((crispr.el.querySelector('#crispr-confirm-btn') as HTMLButtonElement).disabled).toBe(true);
    crispr.show(50, false, 20);
    expect((crispr.el.querySelector('#crispr-confirm-btn') as HTMLButtonElement).disabled).toBe(false);
  });
});
