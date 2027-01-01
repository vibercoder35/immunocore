import { formatInt, formatNumber, formatStatValue } from '../data/format';
import { getStrainMilestones, isMutagenBayUnlocked } from '../data/mutagens';
import { CORE_PHENOTYPE_DEFINITIONS, CORE_PHENOTYPE_MAP } from '../data/phenotypes';
import {
  BIOHAZARD_PRESSURE_DEFS,
  computePressureModifiers,
  getStrain,
  STRAIN_UNLOCK_WAVE,
  STRAINS,
} from '../data/strains';
import type {
  BiohazardPressureId,
  BuyMultiplier,
  CorePhenotypeId,
  ResearchDefinition,
  ResearchId,
  ResponseDefinition,
  ResponseId,
  SaveData,
  StatCategory,
  StatId,
  TraitId,
} from '../data/types';
import {
  computeBulkPurchase,
  computeTotalGenomeSpentDna,
  CRISPR_RESPEC_PLASMID_COST,
  CRISPR_UNLOCK_WAVE,
  evaluateStatValue,
  isCrisprUnlocked,
  isStatUnlocked,
  STATS_BY_CATEGORY,
  TRAIT_DEFINITIONS,
} from '../data/upgrades';

export type LabTab = StatCategory | 'research' | 'responses';

export interface LabCallbacks {
  onStartRun: (strainId: number, resume: boolean) => void;
  onSelectStrain: (strainId: number) => void;
  onSelectPhenotype?: (id: CorePhenotypeId) => void;
  onTogglePressure?: (id: BiohazardPressureId) => void;
  onBuyGenomeStat: (id: StatId, mult: BuyMultiplier) => void;
  onUnlockTrait: (id: TraitId) => void;
  onBuyResearch?: (id: ResearchId) => void;
  onBuyResponse?: (id: ResponseId) => void;
  onOpenSettings: () => void;
  onOpenMutagenBay: () => void;
  onOpenCodex?: () => void;
  onOpenCrispr?: () => void;
  getResearchDefs?: () => readonly ResearchDefinition[];
  getResponseDefs?: () => readonly ResponseDefinition[];
}

const MULTIPLIERS: readonly BuyMultiplier[] = [1, 5, 10, 'MAX'];

export class GenomeLabView {
  public readonly el: HTMLElement;
  private readonly dnaEl: HTMLElement;
  private readonly plasmidsEl: HTMLElement;
  private readonly strainTitleEl: HTMLElement;
  private readonly setupSummaryEl: HTMLElement;
  private readonly setupToggleBtn: HTMLButtonElement;
  private readonly setupChevronEl: HTMLElement;
  private readonly setupDrawerEl: HTMLElement;
  private readonly strainEnvBadgeEl: HTMLElement;
  private readonly strainStatsEl: HTMLElement;
  private readonly strainRecordEl: HTMLElement;
  private readonly milestoneTrackEl: HTMLElement;
  private readonly phenotypeStripEl: HTMLElement;
  private readonly phenotypeInfoEl: HTMLElement;
  private readonly pressureStripEl: HTMLElement;
  private readonly prevBtn: HTMLButtonElement;
  private readonly nextBtn: HTMLButtonElement;
  private readonly startBtn: HTMLButtonElement;
  private readonly resumeBtn: HTMLButtonElement;
  private readonly mutagenBtn: HTMLButtonElement;
  private readonly codexBtn: HTMLButtonElement;
  private readonly sectionTitleEl: HTMLElement;
  private readonly multGroupEl: HTMLElement;
  private readonly scrollEl: HTMLElement;
  private readonly multButtons = new Map<BuyMultiplier, HTMLButtonElement>();
  private readonly tabButtons = new Map<LabTab, HTMLButtonElement>();
  private readonly tabDots = new Map<LabTab, HTMLElement>();
  private currentTab: LabTab = 'antibodies';
  private multiplier: BuyMultiplier = 1;
  private setupExpanded = false;
  private inspectedPhenotype: CorePhenotypeId | null = null;
  private readonly callbacks: LabCallbacks;

  constructor(callbacks: LabCallbacks) {
    this.callbacks = callbacks;
    this.el = document.createElement('main');
    this.el.className = 'screen lab-screen';
    this.el.innerHTML = `
      <header class="lab-header">
        <div class="brand-group">
          <div class="brand-emblem">
            <img src="./favicon.svg" alt="ImmunoCore emblem" />
          </div>
          <div>
            <h1 class="brand-title">ImmunoCore</h1>
            <div class="brand-subtitle">Genome Lab</div>
          </div>
        </div>
        <div class="lab-header-right">
          <div class="lab-dna-pill" title="Banked DNA">
            <span>🧬</span>
            <span id="lab-dna-total">0</span>
          </div>
          <div class="lab-plasmid-pill" title="Banked Plasmids">
            <span>🧪</span>
            <span id="lab-plasmids-total">0</span>
          </div>
          <button type="button" class="hud-btn" id="lab-settings-btn" aria-label="Settings">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="3"/>
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.08a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.08a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>
            </svg>
          </button>
        </div>
      </header>

      <section class="strain-section" aria-label="Culture setup and strain selector">
        <div class="culture-setup-bar" id="culture-setup-bar">
          <button type="button" class="strain-nav-btn" id="strain-prev" aria-label="Previous strain">‹</button>
          <button type="button" class="culture-setup-toggle" id="culture-setup-toggle" aria-expanded="false" aria-controls="culture-setup-drawer">
            <span class="culture-setup-main">
              <span class="strain-title" id="strain-title">Strain I · Mild Flora</span>
              <span class="culture-setup-summary tabular" id="culture-setup-summary">Best W0 · Macro</span>
            </span>
            <span class="culture-setup-chevron" id="culture-setup-chevron">Setup ▾</span>
          </button>
          <button type="button" class="strain-nav-btn" id="strain-next" aria-label="Next strain">›</button>
        </div>

        <div class="culture-setup-drawer collapsed" id="culture-setup-drawer">
          <div class="strain-details-card">
            <div class="strain-title-row">
              <span class="strain-env-badge" id="strain-env-badge">Neutral Culture</span>
              <div class="strain-stats" id="strain-stats"></div>
            </div>
            <div class="strain-record" id="strain-record">Best Wave: 0</div>
            <div class="strain-milestone-track" id="strain-milestone-track" aria-label="Strain milestones"></div>
          </div>
          <div class="phenotype-strip" id="phenotype-strip" aria-label="Immune Core Phenotypes"></div>
          <div class="phenotype-info" id="phenotype-info" aria-live="polite"></div>
          <div class="pressure-strip hidden" id="pressure-strip" aria-label="Strain 5 Biohazard Pressure modifiers"></div>
        </div>

        <div class="strain-cta-row">
          <button type="button" class="btn-resume hidden" id="lab-resume-btn">Resume Wave 1</button>
          <button type="button" class="btn-primary" id="lab-start-btn">Begin Run</button>
        </div>
        <div class="lab-utility-row">
          <button type="button" class="mutagen-entry-btn locked" id="lab-mutagen-btn">
            <span>🔒 Mutagen Bay — Unlock at Strain 2</span>
          </button>
          <button type="button" class="lab-codex-btn" id="lab-codex-btn" aria-label="Open Specimen Codex">
            <span>🔬 Codex</span>
          </button>
        </div>
      </section>

      <div class="lab-deck-head">
        <span class="lab-section-label" id="lab-section-label">Antibodies · Base Genome</span>
        <div class="mult-group" id="lab-mult-group" role="group" aria-label="Genome buy multiplier">
          ${MULTIPLIERS.map(
            (m) =>
              `<button type="button" class="mult-btn${m === 1 ? ' active' : ''}" data-mult="${m}">${m === 'MAX' ? 'MAX' : `x${m}`}</button>`,
          ).join('')}
        </div>
      </div>

      <div class="deck-scroll" id="lab-scroll"></div>

      <nav class="lab-tabs" aria-label="Genome Lab tabs">
        <button type="button" class="lab-tab-btn active" data-tab="antibodies" id="lab-tab-antibodies">
          <span class="tab-afford-dot hidden" aria-hidden="true"></span>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M12 20v-9M12 11L6 5M12 11l6-6"/>
          </svg>
          <span>Antibodies</span>
        </button>
        <button type="button" class="lab-tab-btn" data-tab="membrane" id="lab-tab-membrane">
          <span class="tab-afford-dot hidden" aria-hidden="true"></span>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
          </svg>
          <span>Membrane</span>
        </button>
        <button type="button" class="lab-tab-btn" data-tab="metabolism" id="lab-tab-metabolism">
          <span class="tab-afford-dot hidden" aria-hidden="true"></span>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>
          </svg>
          <span>Metabolism</span>
        </button>
        <button type="button" class="lab-tab-btn" data-tab="research" id="lab-tab-research">
          <span class="tab-afford-dot hidden" aria-hidden="true"></span>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.8 3h10.4a2 2 0 0 0 1.8-3l-5-9V3"/>
          </svg>
          <span>Research</span>
        </button>
        <button type="button" class="lab-tab-btn" data-tab="responses" id="lab-tab-responses">
          <span class="tab-afford-dot hidden" aria-hidden="true"></span>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="9"/>
            <path d="M12 7v5l3 2"/>
          </svg>
          <span>Responses</span>
        </button>
      </nav>
    `;

    this.dnaEl = this.el.querySelector('#lab-dna-total')!;
    this.plasmidsEl = this.el.querySelector('#lab-plasmids-total')!;
    this.strainTitleEl = this.el.querySelector('#strain-title')!;
    this.setupSummaryEl = this.el.querySelector('#culture-setup-summary')!;
    this.setupToggleBtn = this.el.querySelector('#culture-setup-toggle')!;
    this.setupChevronEl = this.el.querySelector('#culture-setup-chevron')!;
    this.setupDrawerEl = this.el.querySelector('#culture-setup-drawer')!;
    this.strainEnvBadgeEl = this.el.querySelector('#strain-env-badge')!;
    this.strainStatsEl = this.el.querySelector('#strain-stats')!;
    this.strainRecordEl = this.el.querySelector('#strain-record')!;
    this.milestoneTrackEl = this.el.querySelector('#strain-milestone-track')!;
    this.phenotypeStripEl = this.el.querySelector('#phenotype-strip')!;
    this.phenotypeInfoEl = this.el.querySelector('#phenotype-info')!;
    this.pressureStripEl = this.el.querySelector('#pressure-strip')!;
    this.prevBtn = this.el.querySelector('#strain-prev')!;
    this.nextBtn = this.el.querySelector('#strain-next')!;
    this.startBtn = this.el.querySelector('#lab-start-btn')!;
    this.resumeBtn = this.el.querySelector('#lab-resume-btn')!;
    this.mutagenBtn = this.el.querySelector('#lab-mutagen-btn')!;
    this.codexBtn = this.el.querySelector('#lab-codex-btn')!;
    this.sectionTitleEl = this.el.querySelector('#lab-section-label')!;
    this.multGroupEl = this.el.querySelector('#lab-mult-group')!;
    this.scrollEl = this.el.querySelector('#lab-scroll')!;

    this.el.querySelector('#lab-settings-btn')!.addEventListener('click', callbacks.onOpenSettings);
    this.mutagenBtn.addEventListener('click', callbacks.onOpenMutagenBay);
    this.codexBtn.addEventListener('click', () => callbacks.onOpenCodex?.());

    this.setupToggleBtn.addEventListener('click', () => {
      this.setupExpanded = !this.setupExpanded;
      this.syncSetupDrawer();
    });

    this.el.querySelectorAll<HTMLButtonElement>('#lab-mult-group .mult-btn').forEach((btn) => {
      const raw = btn.dataset.mult!;
      const mult: BuyMultiplier = raw === 'MAX' ? 'MAX' : (Number(raw) as 1 | 5 | 10);
      this.multButtons.set(mult, btn);
      btn.addEventListener('click', () => {
        this.multiplier = mult;
        this.multButtons.forEach((b, k) => b.classList.toggle('active', k === mult));
        this.renderPending();
      });
    });

    this.el.querySelectorAll<HTMLButtonElement>('.lab-tab-btn').forEach((btn) => {
      const tab = btn.dataset.tab as LabTab;
      this.tabButtons.set(tab, btn);
      const dot = btn.querySelector<HTMLElement>('.tab-afford-dot');
      if (dot) this.tabDots.set(tab, dot);
      btn.addEventListener('click', () => {
        this.currentTab = tab;
        this.tabButtons.forEach((b, k) => b.classList.toggle('active', k === tab));
        this.renderPending();
      });
    });

    this.prevBtn.addEventListener('click', () => {
      if (!this.lastSave) return;
      const next = Math.max(1, this.lastSave.selectedStrain - 1);
      if (next !== this.lastSave.selectedStrain) callbacks.onSelectStrain(next);
    });

    this.nextBtn.addEventListener('click', () => {
      if (!this.lastSave) return;
      const next = Math.min(STRAINS.length, this.lastSave.selectedStrain + 1);
      if (next !== this.lastSave.selectedStrain) callbacks.onSelectStrain(next);
    });

    this.startBtn.addEventListener('click', () => {
      if (!this.lastSave) return;
      if (this.lastSave.selectedStrain > this.lastSave.unlockedStrains) return;
      callbacks.onStartRun(this.lastSave.selectedStrain, false);
    });

    this.resumeBtn.addEventListener('click', () => {
      if (!this.lastSave?.activeRun) return;
      callbacks.onStartRun(this.lastSave.activeRun.strainId, true);
    });
  }

  private lastSave: SaveData | null = null;

  private syncSetupDrawer(): void {
    this.setupDrawerEl.classList.toggle('collapsed', !this.setupExpanded);
    this.setupToggleBtn.setAttribute('aria-expanded', String(this.setupExpanded));
    this.setupChevronEl.textContent = this.setupExpanded ? 'Hide ▴' : 'Setup ▾';
  }

  private renderPending(): void {
    if (this.lastSave) this.render(this.lastSave);
  }

  public show(): void {
    this.el.classList.remove('hidden');
  }

  public hide(): void {
    this.el.classList.add('hidden');
  }

  public render(save: SaveData): void {
    this.lastSave = save;
    this.dnaEl.textContent = formatInt(save.dna);
    this.plasmidsEl.textContent = formatInt(save.plasmids);

    const bayUnlocked = isMutagenBayUnlocked(save);
    if (bayUnlocked) {
      this.mutagenBtn.className = 'mutagen-entry-btn unlocked';
      this.mutagenBtn.innerHTML = `<span>🧪 Mutagen Bay</span><span class="mutagen-entry-count tabular">${save.equippedMutagens.length}/${save.mutagenSlotsUnlocked}</span>`;
    } else {
      this.mutagenBtn.className = 'mutagen-entry-btn locked';
      this.mutagenBtn.innerHTML = `<span>🔒 Mutagen Bay · S2</span>`;
    }

    const strain = getStrain(save.selectedStrain);
    const unlocked = strain.id <= save.unlockedStrains;
    const bestWave = save.highestWaveByStrain[String(strain.id)] ?? 0;
    const phenoDef = CORE_PHENOTYPE_MAP[save.selectedPhenotype] ?? CORE_PHENOTYPE_MAP.macrophage;

    this.strainTitleEl.textContent = strain.name;
    this.strainTitleEl.style.color = unlocked ? strain.tintHex : '#8aa9bc';
    const pressureTag =
      strain.id === 5 && unlocked && save.pressureModifiers.length > 0
        ? ` · ${save.pressureModifiers.length}P`
        : '';
    this.setupSummaryEl.textContent = unlocked
      ? `W${bestWave} · DNA ×${formatNumber(strain.dnaMult, 1)} · ${phenoDef.shortName}${pressureTag}`
      : `Locked · W${STRAIN_UNLOCK_WAVE} on S${strain.id - 1}`;
    this.syncSetupDrawer();

    this.strainEnvBadgeEl.textContent = strain.environment.name;
    this.strainEnvBadgeEl.title = strain.environment.description;
    this.strainEnvBadgeEl.style.borderColor = unlocked ? `${strain.tintHex}55` : '';
    this.strainEnvBadgeEl.style.color = unlocked ? strain.tintHex : '';

    this.strainStatsEl.innerHTML = `
      <span>HP ×${formatNumber(strain.hpMult, 1)}</span>
      <span>DMG ×${formatNumber(strain.dmgMult, 1)}</span>
      <span class="dna-mult">DNA ×${formatNumber(strain.dnaMult, 1)}</span>
    `;
    this.strainRecordEl.textContent = unlocked
      ? `Best Wave: ${bestWave}${strain.id < 5 && save.unlockedStrains === strain.id ? ` · W${STRAIN_UNLOCK_WAVE} → S${strain.id + 1}` : ''}`
      : `Locked · Reach W${STRAIN_UNLOCK_WAVE} on S${strain.id - 1}`;

    const milestones = getStrainMilestones(strain.id);
    const claimedSet = new Set(save.claimedMilestones);
    this.milestoneTrackEl.innerHTML = milestones
      .map((m) => {
        const key = `${strain.id}:${m.wave}`;
        const claimed = claimedSet.has(key);
        const icon = m.rewardType === 'dna' ? '🧬' : '🧪';
        return `<span class="milestone-node${claimed ? ' claimed' : ''}" data-wave="${m.wave}" title="Wave ${m.wave}: +${m.amount} ${m.rewardType === 'dna' ? 'DNA' : 'Plasmids'}${m.unlocksStrain ? ` & Strain ${m.unlocksStrain}` : ''}">
          <span class="milestone-wave">W${m.wave}</span>
          <span class="milestone-reward">${claimed ? '✓' : `${icon}${m.amount}`}</span>
        </span>`;
      })
      .join('');

    // Core Phenotypes strip + visible details card
    this.phenotypeStripEl.innerHTML = CORE_PHENOTYPE_DEFINITIONS.map((p) => {
      const isOwned = p.id === 'macrophage' || Boolean(save.unlockedPhenotypes[p.id]);
      const isActive = save.selectedPhenotype === p.id;
      const canBuy = !isOwned && save.dna >= p.unlockCostDna;
      const tag = isActive
        ? 'Active'
        : isOwned
          ? 'Equip'
          : `🧬 ${p.unlockCostDna}`;
      return `<button type="button" class="phenotype-btn${isActive ? ' active' : ''}${isOwned ? ' owned' : canBuy ? ' affordable' : ' locked'}" data-phenotype="${p.id}" title="${p.shortDesc}">
        <span class="phenotype-name" style="color:${isOwned ? p.accentHex : ''}">${p.shortName}</span>
        <span class="phenotype-role">${p.role}</span>
        <span class="phenotype-meta">${tag}</span>
      </button>`;
    }).join('');
    this.phenotypeStripEl.querySelectorAll<HTMLButtonElement>('.phenotype-btn').forEach((btn) => {
      const id = btn.dataset.phenotype as CorePhenotypeId;
      btn.addEventListener('click', () => {
        this.inspectedPhenotype = id;
        this.renderPhenotypeInfo(id);
        this.callbacks.onSelectPhenotype?.(id);
      });
    });
    this.renderPhenotypeInfo(this.inspectedPhenotype ?? save.selectedPhenotype);

    // Strain 5 Biohazard Pressure toggles (only on unlocked Strain 5)
    if (strain.id === 5 && unlocked) {
      const activeSet = new Set(save.pressureModifiers);
      const mods = computePressureModifiers(save.pressureModifiers);
      const dnaBonus = Math.round((mods.dnaMult - 1) * 100);
      const plBonus = Math.round((mods.plasmidMult - 1) * 100);
      this.pressureStripEl.classList.remove('hidden');
      this.pressureStripEl.innerHTML = `
        <div class="pressure-head">
          <span>Biohazard Pressure</span>
          <span class="tabular">+${dnaBonus}% 🧬 · +${plBonus}% 🧪</span>
        </div>
        <div class="pressure-chips">
          ${BIOHAZARD_PRESSURE_DEFS.map(
            (pr) =>
              `<button type="button" class="pressure-chip${activeSet.has(pr.id) ? ' active' : ''}" data-pressure="${pr.id}" title="${pr.shortDesc}">${pr.shortName}</button>`,
          ).join('')}
        </div>
      `;
      this.pressureStripEl.querySelectorAll<HTMLButtonElement>('.pressure-chip').forEach((btn) => {
        const id = btn.dataset.pressure as BiohazardPressureId;
        btn.addEventListener('click', () => this.callbacks.onTogglePressure?.(id));
      });
    } else {
      this.pressureStripEl.classList.add('hidden');
      this.pressureStripEl.innerHTML = '';
    }

    this.prevBtn.disabled = strain.id <= 1;
    this.nextBtn.disabled = strain.id >= STRAINS.length;
    this.startBtn.disabled = !unlocked;
    this.startBtn.textContent = unlocked
      ? save.activeRun
        ? `New S${strain.id}`
        : `Begin Run · S${strain.id}`
      : `Strain ${strain.id} Locked`;

    if (save.activeRun) {
      this.resumeBtn.classList.remove('hidden');
      this.resumeBtn.textContent = `Resume S${save.activeRun.strainId} · W${save.activeRun.wave}`;
    } else {
      this.resumeBtn.classList.add('hidden');
    }

    const isStatTab =
      this.currentTab === 'antibodies' ||
      this.currentTab === 'membrane' ||
      this.currentTab === 'metabolism';
    this.multGroupEl.classList.toggle('hidden', !isStatTab);

    if (isStatTab) {
      const labels: Record<StatCategory, string> = {
        antibodies: 'Antibodies · Base Genome',
        membrane: 'Membrane · Base Genome',
        metabolism: 'Metabolism · Base Genome',
      };
      this.sectionTitleEl.textContent = labels[this.currentTab as StatCategory];
      this.renderStatTab(save, this.currentTab as StatCategory);
    } else if (this.currentTab === 'research') {
      this.sectionTitleEl.textContent = 'Bio-Research · Permanent Lab';
      this.renderResearchTab(save);
    } else {
      this.sectionTitleEl.textContent = 'Immune Responses · Auto Cooldown';
      this.renderResponsesTab(save);
    }

    this.updateTabAffordDots(save);
    this.appendCrisprCard(save);
  }

  private updateTabAffordDots(save: SaveData): void {
    const statCategories: readonly StatCategory[] = ['antibodies', 'membrane', 'metabolism'];
    for (const cat of statCategories) {
      let hasAfford = TRAIT_DEFINITIONS.some(
        (t) => t.category === cat && !save.unlockedTraits[t.id] && save.dna >= t.unlockCostDna,
      );
      if (!hasAfford) {
        for (const def of STATS_BY_CATEGORY[cat]) {
          if (!isStatUnlocked(def, save.unlockedTraits)) continue;
          const level = save.genomeLevels[def.id] ?? 0;
          const info = computeBulkPurchase(def, level, level, save.dna, 1, 'dna');
          if (!info.isMaxed && info.canAfford) {
            hasAfford = true;
            break;
          }
        }
      }
      this.tabDots.get(cat)?.classList.toggle('hidden', !hasAfford);
    }

    const researchDefs = this.callbacks.getResearchDefs?.() ?? [];
    const hasResearchAfford = researchDefs.some((r) => {
      const lvl = save.researchLevels[r.id] ?? 0;
      if (lvl >= r.maxLevel) return false;
      const cost = Math.round(r.baseCostDna * Math.pow(r.growth, lvl));
      return save.dna >= cost;
    });
    this.tabDots.get('research')?.classList.toggle('hidden', !hasResearchAfford);

    const responseDefs = this.callbacks.getResponseDefs?.() ?? [];
    const hasResponseAfford = responseDefs.some((resp) => {
      const lvl = save.responseLevels[resp.id] ?? 0;
      if (lvl >= resp.maxLevel) return false;
      const cost =
        lvl === 0
          ? resp.unlockCostDna
          : Math.round(resp.upgradeBaseCostDna * Math.pow(resp.upgradeGrowth, lvl - 1));
      return save.dna >= cost;
    });
    this.tabDots.get('responses')?.classList.toggle('hidden', !hasResponseAfford);
  }

  private renderPhenotypeInfo(id: CorePhenotypeId): void {
    const p = CORE_PHENOTYPE_MAP[id] ?? CORE_PHENOTYPE_MAP.macrophage;
    const pills: string[] = [];
    if (p.damageMult !== 1) {
      const pct = Math.round((p.damageMult - 1) * 100);
      pills.push(`${pct > 0 ? '+' : ''}${pct}% DMG`);
    }
    if (p.secretionMult !== 1) {
      const pct = Math.round((p.secretionMult - 1) * 100);
      pills.push(`${pct > 0 ? '+' : ''}${pct}% Rate`);
    }
    if (p.critMultAdd > 0) {
      pills.push(`+${p.critMultAdd.toFixed(2)}× Crit`);
    }
    if (p.rangeMult !== 1) {
      const pct = Math.round((p.rangeMult - 1) * 100);
      pills.push(`${pct > 0 ? '+' : ''}${pct}% Range`);
    }
    if (p.netCooldown > 0) {
      pills.push(`45% Slow NET / ${p.netCooldown}s`);
    }
    if (p.pierce > 0) {
      pills.push(`+${p.pierce} Pierce`);
    }
    if (p.armorBypass > 0) {
      pills.push(`${Math.round(p.armorBypass * 100)}% DR Bypass`);
    }
    if (pills.length === 0) {
      pills.push('1.0× All Stats');
    }

    this.phenotypeInfoEl.innerHTML = `
      <div class="phenotype-info-head">
        <span class="phenotype-info-title" style="color:${p.accentHex}">${p.name}</span>
        <span class="phenotype-info-role">${p.role}</span>
      </div>
      <div class="phenotype-info-pills tabular">${pills.map((t) => `<span class="phenotype-stat-pill">${t}</span>`).join('')}</div>
      <div class="phenotype-info-desc">${p.shortDesc}</div>
    `;
  }

  private appendCrisprCard(save: SaveData): void {
    const unlocked = isCrisprUnlocked(save);
    const spentDna = computeTotalGenomeSpentDna(save.genomeLevels);
    const hasActiveRun = save.activeRun !== null;
    const canAfford = save.plasmids >= CRISPR_RESPEC_PLASMID_COST;
    const canUse = unlocked && !hasActiveRun && spentDna > 0 && canAfford;

    const card = document.createElement('div');
    card.id = 'lab-crispr-card';
    card.className = `feature-card crispr-card${canUse ? ' affordable' : ''}`;
    const reason = !unlocked
      ? `Unlock at Wave ${CRISPR_UNLOCK_WAVE}+ or Mutagen Bay`
      : hasActiveRun
        ? 'Finish or end your active run first'
        : spentDna <= 0
          ? 'No Genome stat DNA spent yet'
          : !canAfford
            ? `Requires 🧪 ${CRISPR_RESPEC_PLASMID_COST} Plasmids`
            : `100% refund of 🧬 ${formatInt(spentDna)} spent on base stats`;

    card.innerHTML = `
      <div class="feature-card-head">
        <span class="feature-card-title">CRISPR Re-Sequencing</span>
        <span class="feature-card-badge">${unlocked ? `🧬 +${formatInt(spentDna)}` : `W${CRISPR_UNLOCK_WAVE}+`}</span>
      </div>
      <div class="feature-card-desc">Reset Genome Lab base stats to 0 for a full DNA refund. Keeps Traits, Research, Responses &amp; Mutagens.</div>
      <div class="feature-card-foot">
        <span class="feature-card-effect">${reason}</span>
        <button type="button" class="trait-unlock-btn" id="lab-crispr-btn"${canUse ? '' : ' disabled'}>
          Respec · 🧪 ${CRISPR_RESPEC_PLASMID_COST}
        </button>
      </div>
    `;

    card.querySelector('#lab-crispr-btn')!.addEventListener('click', () => {
      if (!canUse) return;
      this.callbacks.onOpenCrispr?.();
    });

    this.scrollEl.appendChild(card);
  }

  private renderStatTab(save: SaveData, category: StatCategory): void {
    const lockedTraits = TRAIT_DEFINITIONS.filter(
      (t) => t.category === category && !save.unlockedTraits[t.id],
    );

    const frag = document.createDocumentFragment();

    if (lockedTraits.length > 0) {
      const wrap = document.createElement('div');
      wrap.className = 'trait-unlock-row';
      const heading = document.createElement('div');
      heading.className = 'trait-unlock-heading';
      heading.textContent = 'Trait Cards Available to Unlock';
      wrap.appendChild(heading);

      for (const trait of lockedTraits) {
        const canAfford = save.dna >= trait.unlockCostDna;
        const card = document.createElement('div');
        card.className = 'trait-unlock-card';
        card.innerHTML = `
          <div class="trait-unlock-meta">
            <div class="trait-unlock-title">${trait.name}</div>
            <div class="trait-unlock-desc">${trait.shortDesc}</div>
          </div>
          <button type="button" class="trait-unlock-btn" ${canAfford ? '' : 'disabled'}>
            Unlock · 🧬 ${trait.unlockCostDna}
          </button>
        `;
        card.querySelector('button')!.addEventListener('click', () => {
          this.callbacks.onUnlockTrait(trait.id);
        });
        wrap.appendChild(card);
      }
      frag.appendChild(wrap);
    }

    const grid = document.createElement('div');
    grid.className = 'upgrade-grid';

    for (const def of STATS_BY_CATEGORY[category]) {
      const unlocked = isStatUnlocked(def, save.unlockedTraits);
      if (!unlocked) continue;

      const level = save.genomeLevels[def.id] ?? 0;
      const info = computeBulkPurchase(def, level, level, save.dna, this.multiplier, 'dna');
      const curVal = evaluateStatValue(def, level);
      const nextVal = evaluateStatValue(def, info.nextTotalLevel);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = `lab-stat-${def.id}`;
      btn.className = info.isMaxed
        ? 'upgrade-card maxed'
        : info.canAfford
          ? 'upgrade-card affordable'
          : 'upgrade-card unaffordable';
      btn.innerHTML = `
        <div class="card-top">
          <div class="card-title-group">
            <span class="card-name">${def.name}</span>
            <span class="card-sub">${def.shortDesc}</span>
          </div>
          <span class="card-level">Base ${level}</span>
        </div>
        <div class="card-value-row">
          <span class="card-value">${formatStatValue(def, curVal)}</span>
          <span class="card-delta">${info.isMaxed ? '' : `→ ${formatStatValue(def, nextVal)}`}</span>
        </div>
        <div class="card-cost-row">
          <span class="card-cost dna-cost">${info.isMaxed ? 'MAXED' : `🧬 ${formatInt(info.totalCost)}`}</span>
          <span class="card-buy-tag">${info.isMaxed ? '' : info.count > 1 ? `+${info.count}` : '+1'}</span>
        </div>
      `;
      btn.addEventListener('click', () => this.callbacks.onBuyGenomeStat(def.id, this.multiplier));
      grid.appendChild(btn);
    }

    frag.appendChild(grid);
    this.scrollEl.innerHTML = '';
    this.scrollEl.appendChild(frag);
  }

  private renderResearchTab(save: SaveData): void {
    const defs = this.callbacks.getResearchDefs?.() ?? [];
    const list = document.createElement('div');
    list.className = 'single-col-list';

    if (defs.length === 0) {
      list.innerHTML = `<div class="feature-card"><div class="feature-card-desc">No Bio-Research available.</div></div>`;
    } else {
      for (const r of defs) {
        const lvl = save.researchLevels[r.id] ?? 0;
        const isMax = lvl >= r.maxLevel;
        const cost = Math.round(r.baseCostDna * Math.pow(r.growth, lvl));
        const canAfford = !isMax && save.dna >= cost;

        const card = document.createElement('div');
        card.className = `feature-card${canAfford ? ' affordable' : ''}${lvl > 0 ? ' unlocked' : ''}`;
        card.innerHTML = `
          <div class="feature-card-head">
            <span class="feature-card-title">${r.name}</span>
            <span class="feature-card-badge">Lv ${lvl} / ${r.maxLevel}</span>
          </div>
          <div class="feature-card-desc">${r.shortDesc}</div>
          <div class="feature-card-foot">
            <span class="feature-card-effect">${r.effectLabel(lvl)}</span>
            <button type="button" class="trait-unlock-btn" ${canAfford ? '' : 'disabled'}>
              ${isMax ? 'MAXED' : `Upgrade · 🧬 ${formatInt(cost)}`}
            </button>
          </div>
        `;
        card.querySelector('button')!.addEventListener('click', () => {
          this.callbacks.onBuyResearch?.(r.id);
        });
        list.appendChild(card);
      }
    }

    this.scrollEl.innerHTML = '';
    this.scrollEl.appendChild(list);
  }

  private renderResponsesTab(save: SaveData): void {
    const defs = this.callbacks.getResponseDefs?.() ?? [];
    const list = document.createElement('div');
    list.className = 'single-col-list';

    if (defs.length === 0) {
      list.innerHTML = `<div class="feature-card"><div class="feature-card-desc">No Immune Responses available.</div></div>`;
    } else {
      for (const resp of defs) {
        const lvl = save.responseLevels[resp.id] ?? 0;
        const isMax = lvl >= resp.maxLevel;
        const cost =
          lvl === 0
            ? resp.unlockCostDna
            : Math.round(resp.upgradeBaseCostDna * Math.pow(resp.upgradeGrowth, lvl - 1));
        const canAfford = !isMax && save.dna >= cost;

        const card = document.createElement('div');
        card.className = `feature-card${canAfford ? ' affordable' : ''}${lvl > 0 ? ' unlocked' : ''}`;
        card.innerHTML = `
          <div class="feature-card-head">
            <span class="feature-card-title" style="color:${lvl > 0 ? resp.accentHex : 'var(--text-primary)'}">${resp.name}</span>
            <span class="feature-card-badge">${lvl === 0 ? 'Locked' : `Lv ${lvl} / ${resp.maxLevel}`}</span>
          </div>
          <div class="feature-card-desc">${resp.shortDesc}</div>
          <div class="feature-card-foot">
            <span class="feature-card-effect">${lvl === 0 ? `Unlock CD ${resp.baseCooldown}s` : resp.effectLabel(lvl)}</span>
            <button type="button" class="trait-unlock-btn" ${canAfford ? '' : 'disabled'}>
              ${isMax ? 'MAXED' : lvl === 0 ? `Unlock · 🧬 ${formatInt(cost)}` : `Upgrade · 🧬 ${formatInt(cost)}`}
            </button>
          </div>
        `;
        card.querySelector('button')!.addEventListener('click', () => {
          this.callbacks.onBuyResponse?.(resp.id);
        });
        list.appendChild(card);
      }
    }

    this.scrollEl.innerHTML = '';
    this.scrollEl.appendChild(list);
  }
}
