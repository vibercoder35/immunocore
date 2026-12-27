import './styles/main.css';
import { SoundEngine } from './audio/sfx';
import {
  applyMutagenPreset,
  getEligibleSynthesisPool,
  getEquippedMutagenStates,
  getMutagenLevel,
  getMutagenProgress,
  getNextSlotUnlockCost,
  isMutagenBayUnlocked,
  MUTAGEN_MAX_COPIES,
  MUTAGEN_MAX_SLOTS,
  MUTAGEN_PRESET_NAMES,
  MUTAGEN_SYNTHESIS_COST,
  rollSynthesisMutagen,
} from './data/mutagens';
import { PERK_MAP } from './data/perks';
import {
  getResearchCost,
  getResponseCost,
  RESEARCH_DEFINITIONS,
  RESEARCH_MAP,
  RESPONSE_DEFINITIONS,
  RESPONSE_MAP,
} from './data/research';
import type {
  BuyMultiplier,
  MutagenId,
  ResearchId,
  ResponseId,
  SaveData,
  StatCategory,
  StatId,
  TargetingPriority,
  TraitId,
} from './data/types';
import {
  computeBulkPurchase,
  computeTotalGenomeSpentDna,
  CRISPR_RESPEC_PLASMID_COST,
  isCrisprUnlocked,
  STAT_MAP,
  TRAIT_MAP,
} from './data/upgrades';
import { Simulation } from './engine/simulation';
import { HapticsController, isHapticsSupported } from './platform/haptics';
import { initPwaUpdater } from './platform/pwa';
import { isWakeLockSupported, WakeLockController } from './platform/wakelock';
import { ArenaRenderer } from './render/canvas';
import {
  downloadSaveFile,
  exportSaveString,
  importSaveString,
  loadSave,
  persistSave,
  readSaveFile,
  resetSave,
  SAVE_SCHEMA_VERSION,
} from './storage/save';
import { CodexModal } from './ui/codex';
import { AdaptationDeck } from './ui/deck';
import { OledDimmer } from './ui/dimmer';
import { DraftModal } from './ui/draft';
import { HudView } from './ui/hud';
import { GenomeLabView } from './ui/lab';
import {
  CrisprConfirmModal,
  PauseOverlay,
  RunSummaryModal,
  SettingsModal,
  ToastManager,
} from './ui/modals';
import { MutagenBayModal, type SynthesisResult } from './ui/mutagens';
import { PwaUpdateBanner } from './ui/pwaBanner';

const TARGET_ORDER: readonly TargetingPriority[] = [
  'closest',
  'highestHp',
  'fastest',
  'bossFirst',
];

const BOSS_SONAR_INTERVAL_MS = 2600;
const DIMMER_UI_REFRESH_SEC = 0.4;

function isDevUrlFlag(): boolean {
  try {
    return new URLSearchParams(window.location.search).get('dev') === '1';
  } catch {
    return false;
  }
}

let save: SaveData = loadSave();
let mode: 'lab' | 'run' = 'lab';
let lastBossSonarMs = 0;
let dimmerUiTimer = 0;

const sfx = new SoundEngine();
sfx.setMuted(save.settings.muted);
sfx.setVolume(save.settings.volume);

const haptics = new HapticsController(save.settings.hapticsEnabled);
const wakeLock = new WakeLockController({ autoAttach: true });
void wakeLock.setEnabled(save.settings.wakeLockEnabled);

const unlockAudioOnce = (): void => {
  sfx.unlock();
};
window.addEventListener('pointerdown', unlockAudioOnce, { once: true, passive: true });
window.addEventListener('keydown', unlockAudioOnce, { once: true });

const appRoot = document.getElementById('app')!;
const frame = document.createElement('div');
frame.className = 'app-frame';
appRoot.appendChild(frame);

const toasts = new ToastManager();

const pwaBanner = new PwaUpdateBanner({
  onReload: async () => {
    if (mode === 'run' && sim.running && !sim.ended) {
      sim.flushCodexUpdates(save.codex);
      save.activeRun = sim.createSnapshot();
    }
    persistSave(save);
    await pwaUpdater.applyUpdate();
  },
});

const pwaUpdater = initPwaUpdater({
  onNeedRefresh: () => {
    pwaBanner.show();
  },
});

const labView = new GenomeLabView({
  onSelectStrain: (strainId) => {
    save.selectedStrain = strainId;
    persistSave(save);
    labView.render(save);
  },
  onStartRun: (strainId, resume) => {
    sfx.unlock();
    sfx.playWavePulse();
    startRun(strainId, resume);
  },
  onBuyGenomeStat: (id, mult) => {
    buyGenomeStat(id, mult);
  },
  onUnlockTrait: (id) => {
    unlockTrait(id);
  },
  onBuyResearch: (id) => {
    buyResearch(id);
  },
  onBuyResponse: (id) => {
    buyResponse(id);
  },
  onOpenSettings: () => {
    settingsModal.show();
  },
  onOpenMutagenBay: () => {
    if (!isMutagenBayUnlocked(save)) {
      toasts.show('Reach Wave 100 on Strain 1 (or Wave 50 on Strain 2) to unlock!', 'plasmid', 2800);
      return;
    }
    sfx.playUpgrade();
    mutagenModal.show(save);
  },
  onOpenCodex: () => {
    sfx.playUpgrade();
    codexModal.show('specimens');
  },
  onOpenCrispr: () => {
    if (!isCrisprUnlocked(save)) return;
    const refund = computeTotalGenomeSpentDna(save.genomeLevels);
    crisprModal.show(refund, save.activeRun !== null, save.plasmids);
  },
  getResearchDefs: () => RESEARCH_DEFINITIONS,
  getResponseDefs: () => RESPONSE_DEFINITIONS,
});
frame.appendChild(labView.el);

const runScreen = document.createElement('main');
runScreen.className = 'screen hidden';
frame.appendChild(runScreen);

const petriSection = document.createElement('section');
petriSection.className = 'petri-section';
petriSection.setAttribute('aria-label', 'Petri Arena');
const canvas = document.createElement('canvas');
canvas.className = 'arena-canvas';
petriSection.appendChild(canvas);
runScreen.appendChild(petriSection);

const renderer = new ArenaRenderer(canvas);

function getPauseLoadout() {
  return {
    equippedMutagens: sim.equippedMutagens,
    shield: sim.shield,
    maxShield: sim.maxShield,
    mitosisUsed: sim.mitosisUsed,
    activePerks: sim.activePerks,
    perkOrder: sim.perkOrder,
    telemetry: sim.getCombatTelemetry(),
  };
}

function shouldKeepPausedAfterSubModal(): boolean {
  return (
    pauseOverlay.isVisible() ||
    settingsModal.isVisible() ||
    draftModal.isVisible()
  );
}

const sim = new Simulation({
  onShoot: (isMultishot) => sfx.playShoot(isMultishot),
  onCrit: () => sfx.playCrit(),
  onKill: (_type, isBoss) => sfx.playLysis(isBoss),
  onTCellSlice: (isBoss) => sfx.playTCellSlice(isBoss),
  onCoreHit: () => sfx.playCoreHit(),
  onResponseTrigger: () => sfx.playResponse(),
  onChainBounce: (hopIndex) => sfx.playChainBounce(hopIndex),
  onLysisCascade: (targetsHit, killsInBurst) => sfx.playLysisCascade(targetsHit, killsInBurst),
  onBossPhase: (kind, wave) => {
    sfx.playBossPhase(kind);
    haptics.bossPhase();
    const label =
      kind === 'viralShed'
        ? 'Viral Shed!'
        : kind === 'carapaceHarden'
          ? 'Carapace Hardened!'
          : 'Apex Phase II!';
    toasts.show(`Wave ${wave} Boss: ${label}`, 'warn', 2600);
  },
  onPerkDraftQueued: (offer) => {
    sfx.playDraftQueued();
    haptics.draft();
    toasts.show(`Wave ${offer.wave}: Evolution Draft Ready!`, 'dna', 2800);
    hud.update(sim, save.dna);
  },
  onPerkSelected: (perkId, autoPicked) => {
    sfx.playPerkSelect();
    if (autoPicked) {
      const name = PERK_MAP[perkId]?.name ?? perkId;
      toasts.show(`Auto-Picked: ${name}`, 'dna', 2200);
    }
    hud.update(sim, save.dna);
    deck.update(sim);
  },
  onAutoBuy: (statId) => {
    deck.flashCard(statId);
  },
  onBossPlasmidDrop: (amount) => {
    toasts.show(`Superbug Dropped +${amount} 🧪`, 'plasmid', 2200);
  },
  onMitosisTrigger: () => {
    sfx.playMitosisSwell();
    haptics.mitosis();
    toasts.show('Cellular Mitosis Triggered!', 'info', 3000);
  },
  onWaveComplete: (wave, spontGains, milestonePlasmids, milestoneDna) => {
    sfx.playWavePulse();
    sim.flushCodexUpdates(save.codex);
    const key = String(sim.strain.id);
    if (wave > (save.highestWaveByStrain[key] ?? 0)) {
      save.highestWaveByStrain[key] = wave;
    }
    if (wave >= 100 && sim.strain.id === save.unlockedStrains && save.unlockedStrains < 5) {
      save.unlockedStrains++;
      toasts.show(`Strain ${save.unlockedStrains} Unlocked!`, 'dna', 3400);
    }

    // Auto-unlock Mutagen Bay at Strain 1 Wave 100 or Strain 2 Wave 50
    const meetsBayGate =
      (sim.strain.id === 1 && wave >= 100) || (sim.strain.id === 2 && wave >= 50);
    if (!save.mutagenBayUnlocked && meetsBayGate) {
      save.mutagenBayUnlocked = true;
      sim.mutagenBayAlreadyUnlocked = true;
      save.mutagenSlotsUnlocked = Math.max(1, save.mutagenSlotsUnlocked);
      toasts.show('🧪 Mutagen Bay Unlocked!', 'plasmid', 3800);
    }

    if (milestoneDna && milestoneDna > 0) {
      save.claimedMilestones = sim.getClaimedMilestones();
      toasts.show(`Wave ${wave} Cache: +${milestoneDna} 🧬!`, 'dna', 3000);
    }

    if (milestonePlasmids > 0) {
      save.claimedMilestones = sim.getClaimedMilestones();
      toasts.show(`Wave ${wave} Milestone: +${milestonePlasmids} 🧪!`, 'plasmid', 3200);
    }

    if (spontGains.length > 0) {
      const names = spontGains.map((id) => STAT_MAP[id].name).join(', ');
      toasts.show(`Spontaneous: +1 ${names}`, 'dna', 2800);
    }
    save.activeRun = sim.createSnapshot();
    persistSave(save);
  },
  onBossSpawn: (wave) => {
    sfx.playBossSonar();
    haptics.bossAlert();
    lastBossSonarMs = performance.now();
    toasts.show(`Wave ${wave}: Superbug Detected!`, 'warn', 3200);
  },
  onRunEnd: (summary) => {
    sim.flushCodexUpdates(save.codex);
    haptics.breach();
    oledDimmer.hide();
    draftModal.hide();
    codexModal.hide();
    void wakeLock.setActive(false);

    save.dna += summary.totalDnaEarned;
    save.plasmids += summary.totalPlasmidsEarned;
    save.claimedMilestones = sim.getClaimedMilestones();
    save.lifetimeStats.runsCompleted++;
    save.lifetimeStats.totalKills += summary.kills;
    save.lifetimeStats.totalBossKills += summary.bossKills;
    save.lifetimeStats.totalDnaEarned += summary.totalDnaEarned;
    save.lifetimeStats.totalPlasmidsEarned += summary.totalPlasmidsEarned;

    const key = String(summary.strainId);
    if (summary.waveReached > (save.highestWaveByStrain[key] ?? 0)) {
      save.highestWaveByStrain[key] = summary.waveReached;
    }
    if (summary.unlockedStrainId && summary.unlockedStrainId > save.unlockedStrains) {
      save.unlockedStrains = summary.unlockedStrainId;
    }
    if (summary.unlockedMutagenBay || isMutagenBayUnlocked(save)) {
      save.mutagenBayUnlocked = true;
    }
    save.activeRun = null;
    persistSave(save);

    pauseOverlay.hide();
    summaryModal.show(summary);
  },
});

sim.showFloatingNumbers = save.settings.showFloatingNumbers;
sim.reducedParticles = save.settings.reducedParticles;

const hud = new HudView({
  onCycleSpeed: () => {
    const spd = sim.cycleGameSpeed();
    sfx.playUpgrade();
    haptics.tap();
    toasts.show(`Speed: ${spd}x`, 'info', 900);
    hud.update(sim, save.dna);
  },
  onPause: () => {
    if (mode !== 'run' || sim.ended) return;
    sim.paused = true;
    sim.flushCodexUpdates(save.codex);
    save.activeRun = sim.createSnapshot();
    persistSave(save);
    pauseOverlay.show(undefined, getPauseLoadout());
  },
  onSettings: () => {
    if (mode === 'run' && !sim.ended) {
      sim.paused = true;
      sim.flushCodexUpdates(save.codex);
      save.activeRun = sim.createSnapshot();
      persistSave(save);
    }
    settingsModal.show();
  },
  onCycleTargeting: () => {
    if (!sim.stats.targetingUnlocked) return;
    const idx = TARGET_ORDER.indexOf(sim.targetingPriority);
    const next = TARGET_ORDER[(idx + 1) % TARGET_ORDER.length];
    sim.targetingPriority = next;
    save.settings.targetingPriority = next;
    persistSave(save);
    sfx.playUpgrade();
    haptics.tap();
    hud.update(sim, save.dna);
  },
  onOpenDraft: () => {
    if (mode !== 'run' || sim.ended || sim.pendingDrafts.length === 0) return;
    sim.paused = true;
    haptics.tap();
    draftModal.show(sim.pendingDrafts[0], sim.activePerks, sim.pendingDrafts.length);
  },
  onOpenDimmer: () => {
    if (mode !== 'run' || sim.ended) return;
    sim.paused = false;
    dimmerUiTimer = 0;
    oledDimmer.show(sim, save.dna);
  },
  onResponseClick: (id: ResponseId) => {
    if (mode !== 'run' || sim.ended) return;
    if (sim.isResponseHeldForBoss(id)) {
      const fired = sim.triggerResponseManual(id);
      if (fired) haptics.tap();
    } else {
      const next = sim.toggleResponseMode(id);
      save.settings.responseModes[id] = next;
      persistSave(save);
      sfx.playUpgrade();
      haptics.tap();
      const label = next === 'bossSync' ? 'Boss-Sync' : 'Auto';
      toasts.show(`${RESPONSE_MAP[id].name}: ${label}`, 'info', 1400);
    }
    hud.update(sim, save.dna);
  },
});
petriSection.appendChild(hud.el);
petriSection.appendChild(hud.createBottomOverlay());

const deck = new AdaptationDeck({
  onPurchase: (id, mult) => {
    const bought = sim.purchaseRunUpgrade(id, mult);
    if (bought > 0) {
      sfx.playUpgrade();
      haptics.upgrade();
      deck.flashCard(id);
      deck.update(sim);
      hud.update(sim, save.dna);
    }
  },
  onMultiplierChange: () => deck.update(sim),
  onTabChange: () => deck.update(sim),
  onTogglePin: (id) => {
    const slots = sim.stats.autonomicSlots;
    if (slots <= 0) return;
    const pinned = [...save.autonomicConfig.pinnedStats];
    const idx = pinned.indexOf(id);
    if (idx >= 0) {
      pinned.splice(idx, 1);
    } else {
      if (pinned.length >= slots) {
        toasts.show(`Max ${slots} pin${slots > 1 ? 's' : ''} (upgrade Autonomic Reflex).`, 'warn', 1800);
        return;
      }
      pinned.push(id);
    }
    save.autonomicConfig = { ...save.autonomicConfig, pinnedStats: pinned };
    sim.setAutonomicConfig(save.autonomicConfig);
    persistSave(save);
    haptics.tap();
    deck.update(sim);
  },
  onSetAutonomicEnabled: (enabled) => {
    if (sim.stats.autonomicSlots <= 0) return;
    save.autonomicConfig = { ...save.autonomicConfig, enabled };
    sim.setAutonomicConfig(save.autonomicConfig);
    persistSave(save);
    haptics.tap();
    deck.update(sim);
  },
  onSetAutonomicMode: (nextMode: 'pinned' | StatCategory) => {
    if (!sim.stats.autonomicCategoryUnlocked) return;
    save.autonomicConfig = { ...save.autonomicConfig, mode: nextMode };
    sim.setAutonomicConfig(save.autonomicConfig);
    persistSave(save);
    haptics.tap();
    deck.update(sim);
  },
});
runScreen.appendChild(deck.el);

const draftModal = new DraftModal({
  onSelectPerk: (perkId, draftId) => {
    const ok = sim.selectPerk(perkId, draftId);
    if (!ok) return;
    save.activeRun = sim.createSnapshot();
    persistSave(save);
    if (sim.pendingDrafts.length > 0) {
      draftModal.show(sim.pendingDrafts[0], sim.activePerks, sim.pendingDrafts.length);
    } else {
      draftModal.hide();
      if (!pauseOverlay.isVisible() && !settingsModal.isVisible()) {
        sim.paused = false;
      }
    }
    hud.update(sim, save.dna);
    deck.update(sim);
  },
  onDefer: () => {
    if (!shouldKeepPausedAfterSubModal() && mode === 'run' && sim.running && !sim.ended) {
      sim.paused = false;
    }
  },
});

const oledDimmer = new OledDimmer({
  onWake: () => {
    if (mode === 'run') {
      renderer.render(sim, 0);
      hud.update(sim, save.dna);
      deck.update(sim);
    }
  },
});

const codexModal = new CodexModal({
  getSave: () => {
    if (mode === 'run' && sim.running && !sim.ended) {
      sim.flushCodexUpdates(save.codex);
    }
    return save;
  },
  getActiveSim: () => (mode === 'run' && !sim.ended ? sim : null),
});

const crisprModal = new CrisprConfirmModal({
  onConfirm: () => {
    if (save.activeRun !== null) {
      toasts.show('Finish or end your active run before re-sequencing.', 'warn', 2400);
      return;
    }
    if (!isCrisprUnlocked(save)) return;
    const spentDna = computeTotalGenomeSpentDna(save.genomeLevels);
    if (spentDna <= 0 || save.plasmids < CRISPR_RESPEC_PLASMID_COST) return;

    save.plasmids -= CRISPR_RESPEC_PLASMID_COST;
    save.dna += spentDna;
    save.genomeLevels = {};
    // Note: Intentionally do NOT increment save.lifetimeStats.totalDnaEarned on refund!
    persistSave(save);
    sfx.playResponse();
    haptics.upgrade();
    toasts.show(`CRISPR Respec: +${Math.round(spentDna)} 🧬 refunded`, 'dna', 2800);
    labView.render(save);
  },
});

const mutagenModal = new MutagenBayModal({
  onClose: () => {
    labView.render(save);
  },
  onUnlockSlot: () => {
    const cost = getNextSlotUnlockCost(save.mutagenSlotsUnlocked);
    if (cost === null || save.plasmids < cost || save.mutagenSlotsUnlocked >= MUTAGEN_MAX_SLOTS) {
      return;
    }
    save.plasmids -= cost;
    save.mutagenSlotsUnlocked++;
    persistSave(save);
    sfx.playResponse();
    toasts.show(`Mutagen Slot ${save.mutagenSlotsUnlocked} Unlocked!`, 'plasmid', 2200);
    mutagenModal.render(save);
    labView.render(save);
  },
  onSynthesize: (): SynthesisResult | null => {
    if (save.plasmids < MUTAGEN_SYNTHESIS_COST) return null;
    if (getEligibleSynthesisPool(save.mutagenCopies).length === 0) return null;
    const rolled = rollSynthesisMutagen(save.mutagenCopies);
    if (!rolled) return null;

    save.plasmids -= MUTAGEN_SYNTHESIS_COST;
    const prevCopies = save.mutagenCopies[rolled.id] ?? 0;
    const prevLevel = getMutagenLevel(prevCopies);
    const nextCopies = Math.min(MUTAGEN_MAX_COPIES, prevCopies + 1);
    save.mutagenCopies[rolled.id] = nextCopies;
    const prog = getMutagenProgress(nextCopies);
    persistSave(save);

    sfx.playResponse();
    labView.render(save);
    return {
      mutagen: rolled,
      prevLevel,
      newLevel: prog.level,
      copies: prog.copies,
      nextThreshold: prog.nextThreshold,
      isNew: prevLevel === 0,
      isLevelUp: prevLevel >= 1 && prog.level > prevLevel,
      isMaxed: prog.isMaxed,
    };
  },
  onToggleEquip: (id: MutagenId) => {
    const idx = save.equippedMutagens.indexOf(id);
    if (idx >= 0) {
      save.equippedMutagens.splice(idx, 1);
      persistSave(save);
      sfx.playUpgrade();
    } else {
      if (getMutagenLevel(save.mutagenCopies[id] ?? 0) < 1) return;
      if (save.equippedMutagens.length >= save.mutagenSlotsUnlocked) {
        toasts.show('All unlocked Mutagen slots are full.', 'warn', 1800);
        return;
      }
      save.equippedMutagens.push(id);
      persistSave(save);
      sfx.playUpgrade();
    }
    mutagenModal.render(save);
    labView.render(save);
  },
  onLoadPreset: (presetIndex: number) => {
    const applied = applyMutagenPreset(save, presetIndex);
    persistSave(save);
    sfx.playUpgrade();
    haptics.tap();
    const label = save.mutagenPresets[presetIndex]?.name ?? MUTAGEN_PRESET_NAMES[presetIndex];
    toasts.show(`Loaded ${label} preset (${applied.length} equipped)`, 'plasmid', 1600);
    mutagenModal.render(save);
    labView.render(save);
  },
  onSavePreset: (presetIndex: number) => {
    const label = save.mutagenPresets[presetIndex]?.name ?? MUTAGEN_PRESET_NAMES[presetIndex];
    save.mutagenPresets[presetIndex] = {
      name: label,
      mutagens: [...save.equippedMutagens],
    };
    persistSave(save);
    sfx.playResponse();
    haptics.upgrade();
    toasts.show(`Saved ${save.equippedMutagens.length} to ${label} preset`, 'plasmid', 1800);
    mutagenModal.render(save);
  },
});
frame.appendChild(mutagenModal.el);

const pauseOverlay = new PauseOverlay({
  onResume: () => {
    pauseOverlay.hide();
    if (!shouldKeepPausedAfterSubModal()) {
      sim.paused = false;
    }
  },
  onSettings: () => {
    pauseOverlay.hide();
    settingsModal.show();
  },
  onOpenCodex: () => {
    sfx.playUpgrade();
    codexModal.show('specimens');
  },
  onOpenDimmer: () => {
    pauseOverlay.hide();
    sim.paused = false;
    dimmerUiTimer = 0;
    oledDimmer.show(sim, save.dna);
  },
  onReturnToLab: () => {
    sim.flushCodexUpdates(save.codex);
    save.activeRun = sim.createSnapshot();
    persistSave(save);
    pauseOverlay.hide();
    switchToLab();
  },
  onEndRun: () => {
    pauseOverlay.hide();
    sim.endRun();
  },
});
frame.appendChild(pauseOverlay.el);

const summaryModal = new RunSummaryModal({
  onRetry: (strainId) => {
    startRun(strainId, false);
  },
  onLab: () => {
    switchToLab();
  },
});
frame.appendChild(summaryModal.el);

const settingsModal = new SettingsModal({
  getSettings: () => save.settings,
  onUpdateSettings: (patch) => {
    save.settings = { ...save.settings, ...patch };
    sim.showFloatingNumbers = save.settings.showFloatingNumbers;
    sim.reducedParticles = save.settings.reducedParticles;
    sim.setAutoPickPerks(save.settings.autoPickPerks);
    sfx.setMuted(save.settings.muted);
    sfx.setVolume(save.settings.volume);
    haptics.setEnabled(save.settings.hapticsEnabled);
    void wakeLock.setEnabled(save.settings.wakeLockEnabled);
    persistSave(save);
  },
  getSchemaVersion: () => SAVE_SCHEMA_VERSION,
  isWakeLockSupported,
  isHapticsSupported,
  isAutoPickUnlocked: () => (save.researchLevels.evolutionAutopick ?? 0) >= 1,
  isDevInitiallyUnlocked: isDevUrlFlag,
  onExportString: () => exportSaveString(save),
  onImportString: (raw) => {
    const res = importSaveString(raw);
    if (res.ok && res.data) {
      applyLoadedSave(res.data);
    }
    return { ok: res.ok, message: res.message };
  },
  onDownloadFile: () => downloadSaveFile(save),
  onUploadFile: async (file) => {
    const res = await readSaveFile(file);
    if (res.ok && res.data) {
      applyLoadedSave(res.data);
    }
    return { ok: res.ok, message: res.message };
  },
  onResetSave: () => {
    const fresh = resetSave();
    applyLoadedSave(fresh);
  },
  onDevUnlockMutagenBay: () => {
    save.mutagenBayUnlocked = true;
    save.mutagenSlotsUnlocked = Math.max(1, save.mutagenSlotsUnlocked);
    save.plasmids += 100;
    persistSave(save);
    sfx.playResponse();
    toasts.show('Dev: Mutagen Bay Unlocked (+100 🧪)', 'plasmid', 2600);
    labView.render(save);
    if (mutagenModal.isVisible()) {
      mutagenModal.render(save);
    }
  },
  onClose: () => {
    if (mode === 'run' && sim.running && !sim.ended && !shouldKeepPausedAfterSubModal()) {
      sim.paused = false;
    }
  },
});
frame.appendChild(settingsModal.el);
frame.appendChild(draftModal.el);
frame.appendChild(codexModal.el);
frame.appendChild(crisprModal.el);
frame.appendChild(pwaBanner.el);
frame.appendChild(oledDimmer.el);
frame.appendChild(toasts.el);

function applyLoadedSave(next: SaveData): void {
  save = next;
  sim.showFloatingNumbers = save.settings.showFloatingNumbers;
  sim.reducedParticles = save.settings.reducedParticles;
  sim.setAutoPickPerks(save.settings.autoPickPerks);
  sfx.setMuted(save.settings.muted);
  sfx.setVolume(save.settings.volume);
  haptics.setEnabled(save.settings.hapticsEnabled);
  void wakeLock.setEnabled(save.settings.wakeLockEnabled);
  settingsModal.syncControls();
  mutagenModal.hide();
  draftModal.hide();
  codexModal.hide();
  crisprModal.hide();
  oledDimmer.hide();
  if (mode === 'run') {
    sim.ended = true;
    sim.running = false;
    pauseOverlay.hide();
    summaryModal.hide();
    switchToLab();
  } else {
    labView.render(save);
  }
}

function buyGenomeStat(id: StatId, mult: BuyMultiplier): void {
  const def = STAT_MAP[id];
  const level = save.genomeLevels[id] ?? 0;
  const info = computeBulkPurchase(def, level, level, save.dna, mult, 'dna');
  if (info.isMaxed || !info.canAfford || info.count <= 0) return;

  save.dna -= info.totalCost;
  save.genomeLevels[id] = level + info.count;
  persistSave(save);
  sfx.playUpgrade();
  labView.render(save);
}

function unlockTrait(id: TraitId): void {
  const trait = TRAIT_MAP[id];
  if (save.unlockedTraits[id] || save.dna < trait.unlockCostDna) return;
  save.dna -= trait.unlockCostDna;
  save.unlockedTraits[id] = true;
  persistSave(save);
  sfx.playResponse();
  toasts.show(`Unlocked: ${trait.name}!`, 'dna', 2400);
  labView.render(save);
}

function buyResearch(id: ResearchId): void {
  const def = RESEARCH_MAP[id];
  const lvl = save.researchLevels[id] ?? 0;
  if (lvl >= def.maxLevel) return;
  const cost = getResearchCost(def, lvl);
  if (save.dna < cost) return;

  save.dna -= cost;
  save.researchLevels[id] = lvl + 1;
  persistSave(save);
  sfx.playUpgrade();
  toasts.show(`${def.name} Lv ${lvl + 1}`, 'dna', 1800);
  labView.render(save);
}

function buyResponse(id: ResponseId): void {
  const def = RESPONSE_MAP[id];
  const lvl = save.responseLevels[id] ?? 0;
  if (lvl >= def.maxLevel) return;
  const cost = getResponseCost(def, lvl);
  if (save.dna < cost) return;

  save.dna -= cost;
  save.responseLevels[id] = lvl + 1;
  persistSave(save);
  sfx.playResponse();
  toasts.show(lvl === 0 ? `Unlocked: ${def.name}!` : `${def.name} Lv ${lvl + 1}`, 'dna', 2200);
  labView.render(save);
}

function switchToLab(): void {
  mode = 'lab';
  sim.running = false;
  sim.paused = false;
  oledDimmer.hide();
  draftModal.hide();
  codexModal.hide();
  void wakeLock.setActive(false);
  runScreen.classList.add('hidden');
  labView.show();
  labView.render(save);
}

function startRun(strainId: number, resume: boolean): void {
  mode = 'run';
  save.selectedStrain = strainId;
  lastBossSonarMs = 0;
  dimmerUiTimer = 0;
  oledDimmer.hide();
  draftModal.hide();
  codexModal.hide();
  mutagenModal.hide();
  labView.hide();
  runScreen.classList.remove('hidden');
  renderer.resize();
  sim.setSpawnRadius(renderer.getWorldRadiusBounds());

  const snapshot = resume ? save.activeRun : null;
  if (!resume) {
    save.activeRun = null;
  }
  persistSave(save);

  sim.startRun({
    strainId,
    genomeLevels: save.genomeLevels,
    unlockedTraits: save.unlockedTraits,
    researchLevels: save.researchLevels,
    responseLevels: save.responseLevels,
    equippedMutagens: resume ? snapshot?.equippedMutagens : getEquippedMutagenStates(save),
    claimedMilestones: save.claimedMilestones,
    mutagenBayAlreadyUnlocked: isMutagenBayUnlocked(save),
    targetingPriority: save.settings.targetingPriority,
    previousHighestWave: save.highestWaveByStrain[String(strainId)] ?? 0,
    unlockedStrainsCount: save.unlockedStrains,
    autoPickPerks: save.settings.autoPickPerks,
    autonomicConfig: save.autonomicConfig,
    responseModes: save.settings.responseModes,
    snapshot,
  });

  void wakeLock.setActive(true);
  hud.update(sim, save.dna);
  deck.update(sim);
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden && mode === 'run' && sim.running && !sim.ended) {
    oledDimmer.hide();
    sim.flushCodexUpdates(save.codex);
    save.activeRun = sim.createSnapshot();
    persistSave(save);
    if (!sim.paused) {
      sim.paused = true;
      pauseOverlay.show('Auto-paused while app was in the background.', getPauseLoadout());
    }
  }
});

// Initialize on Genome Lab screen
switchToLab();

let lastTime = performance.now();
let uiTimer = 0;

function loop(now: number): void {
  requestAnimationFrame(loop);

  const frameDt = Math.min(0.1, Math.max(0, (now - lastTime) / 1000));
  lastTime = now;

  if (mode === 'run') {
    sim.setSpawnRadius(renderer.getWorldRadiusBounds());
    sim.advanceFrame(frameDt);

    // Wall-clock Boss Sonar pulse (immune to 6x game speed)
    if (!sim.paused && !sim.ended && sim.getActiveBoss()) {
      if (now - lastBossSonarMs >= BOSS_SONAR_INTERVAL_MS) {
        lastBossSonarMs = now;
        sfx.playBossSonar();
      }
    }

    if (oledDimmer.isActive()) {
      dimmerUiTimer += frameDt;
      if (dimmerUiTimer >= DIMMER_UI_REFRESH_SEC) {
        dimmerUiTimer = 0;
        oledDimmer.update(sim, save.dna, now);
      }
      return;
    }

    renderer.render(sim, sim.paused ? 0 : frameDt);

    uiTimer += frameDt;
    if (uiTimer >= 0.085) {
      uiTimer = 0;
      hud.update(sim, save.dna);
      deck.update(sim);
    }
  }
}

requestAnimationFrame(loop);
