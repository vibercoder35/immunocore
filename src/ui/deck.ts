import { formatInt, formatNumber, formatStatValue } from '../data/format';
import type { BuyMultiplier, StatCategory, StatId } from '../data/types';
import {
  computeBulkPurchase,
  evaluateStatValue,
  isStatUnlocked,
  STAT_MAP,
  STATS_BY_CATEGORY,
  TRAIT_MAP,
} from '../data/upgrades';
import type { Simulation } from '../engine/simulation';
import { getTotalLevel } from '../engine/stats';

export interface DeckCallbacks {
  onPurchase: (id: StatId, multiplier: BuyMultiplier) => void;
  onMultiplierChange?: (mult: BuyMultiplier) => void;
  onTabChange?: (tab: StatCategory) => void;
  onTogglePin?: (id: StatId) => void;
  onSetAutonomicEnabled?: (enabled: boolean) => void;
  onSetAutonomicMode?: (mode: 'pinned' | StatCategory) => void;
  onCycleAutonomicStrategy?: () => void;
  onCycleAutonomicBuyAmount?: () => void;
  onCycleAutonomicReserve?: () => void;
  onPromotePinnedStat?: (id: StatId) => void;
}

interface CardRefs {
  root: HTMLElement;
  pinBtn: HTMLButtonElement | null;
  levelEl: HTMLElement;
  valueEl: HTMLElement;
  deltaEl: HTMLElement;
  costEl: HTMLElement;
  buyTagEl: HTMLElement;
  descEl: HTMLElement;
  isLocked: boolean;
}

const MULTIPLIERS: readonly BuyMultiplier[] = [1, 5, 10, 'MAX'];
const AUTO_MODES: ReadonlyArray<{ mode: 'pinned' | StatCategory; label: string }> = [
  { mode: 'pinned', label: 'Pins' },
  { mode: 'antibodies', label: 'Atk' },
  { mode: 'membrane', label: 'Def' },
  { mode: 'metabolism', label: 'Util' },
];

export class AdaptationDeck {
  public readonly el: HTMLElement;
  private readonly integrityTextEl: HTMLElement;
  private readonly integrityShieldEl: HTMLElement;
  private readonly integrityRegenEl: HTMLElement;
  private readonly integrityFillEl: HTMLElement;
  private readonly integrityShieldFillEl: HTMLElement;
  private readonly autoBarEl: HTMLElement;
  private readonly autoToggleBtn: HTMLButtonElement;
  private readonly autoPinCountEl: HTMLElement;
  private readonly autoExpandBtn: HTMLButtonElement;
  private readonly autoDrawerEl: HTMLElement;
  private readonly autoStrategyBtn: HTMLButtonElement;
  private readonly autoBuyAmountBtn: HTMLButtonElement;
  private readonly autoReserveBtn: HTMLButtonElement;
  private readonly autoModeGroupEl: HTMLElement;
  private readonly autoPriorityRowEl: HTMLElement;
  private readonly autoModeBtns = new Map<'pinned' | StatCategory, HTMLButtonElement>();
  private readonly gridEl: HTMLElement;
  private readonly multButtons = new Map<BuyMultiplier, HTMLButtonElement>();
  private readonly tabButtons = new Map<StatCategory, HTMLButtonElement>();
  private readonly tabDots = new Map<StatCategory, HTMLElement>();
  private readonly cards = new Map<StatId, CardRefs>();
  private currentTab: StatCategory = 'antibodies';
  private multiplier: BuyMultiplier = 1;
  private autoExpanded = false;
  private lastAutoSummary = 'Cheap';
  private lastPrioritySig = '';
  private lastTraitSignature = '';
  private lastAutonomicEnabled = false;
  private readonly callbacks: DeckCallbacks;

  constructor(callbacks: DeckCallbacks) {
    this.callbacks = callbacks;
    this.el = document.createElement('section');
    this.el.className = 'deck-section';
    this.el.setAttribute('aria-label', 'Adaptation Deck');

    this.el.innerHTML = `
      <div class="deck-status-bar">
        <div class="integrity-wrap">
          <div class="integrity-meta">
            <span class="integrity-label">Integrity</span>
            <span class="integrity-numbers">
              <span id="deck-hp-text">90 / 90</span>
              <span class="integrity-shield hidden" id="deck-shield-text"></span>
              <span class="integrity-regen" id="deck-hp-regen">+0/s</span>
            </span>
          </div>
          <div class="integrity-track">
            <div class="integrity-fill" id="deck-hp-fill"></div>
            <div class="integrity-shield-fill hidden" id="deck-shield-fill"></div>
          </div>
        </div>
        <div class="mult-group" role="group" aria-label="Buy multiplier">
          ${MULTIPLIERS.map(
            (m) =>
              `<button type="button" class="mult-btn${m === 1 ? ' active' : ''}" data-mult="${m}">${m === 'MAX' ? 'MAX' : `x${m}`}</button>`,
          ).join('')}
        </div>
      </div>

      <div class="deck-autonomic-bar hidden" id="deck-autonomic-bar">
        <div class="auto-top-row">
          <button type="button" class="auto-toggle-btn" id="autonomic-toggle-btn">AUTO: OFF</button>
          <span class="auto-pin-count tabular" id="autonomic-pin-count">0/1 Pins</span>
          <button type="button" class="auto-expand-btn tabular" id="autonomic-expand-btn" aria-expanded="false" aria-controls="autonomic-drawer">Rules ▾</button>
        </div>
        <div class="auto-drawer collapsed" id="autonomic-drawer">
          <button type="button" class="auto-mode-btn" id="autonomic-strategy-btn" title="Auto-buy strategy">Cheapest</button>
          <button type="button" class="auto-mode-btn tabular" id="autonomic-buy-amount-btn" title="Levels purchased per auto-buy">Buy x1</button>
          <button type="button" class="auto-mode-btn tabular" id="autonomic-reserve-btn" title="Minimum ATP reserve floor">Keep 0</button>
          <div class="auto-mode-group hidden" id="autonomic-mode-group">
            ${AUTO_MODES.map(
              (m) =>
                `<button type="button" class="auto-mode-btn" data-auto-mode="${m.mode}">${m.label}</button>`,
            ).join('')}
          </div>
          <div class="auto-priority-row hidden" id="autonomic-priority-row" aria-label="Pinned auto-buy priority order"></div>
        </div>
      </div>

      <div class="deck-scroll">
        <div class="upgrade-grid" id="deck-upgrade-grid"></div>
      </div>

      <nav class="tab-bar" aria-label="Adaptation categories">
        <button type="button" class="tab-btn active" data-tab="antibodies" id="tab-antibodies">
          <span class="tab-afford-dot hidden" aria-hidden="true"></span>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M12 20v-9M12 11L6 5M12 11l6-6"/>
          </svg>
          <span>Antibodies</span>
        </button>
        <button type="button" class="tab-btn" data-tab="membrane" id="tab-membrane">
          <span class="tab-afford-dot hidden" aria-hidden="true"></span>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
          </svg>
          <span>Membrane</span>
        </button>
        <button type="button" class="tab-btn" data-tab="metabolism" id="tab-metabolism">
          <span class="tab-afford-dot hidden" aria-hidden="true"></span>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>
          </svg>
          <span>Metabolism</span>
        </button>
      </nav>
    `;

    this.integrityTextEl = this.el.querySelector('#deck-hp-text')!;
    this.integrityShieldEl = this.el.querySelector('#deck-shield-text')!;
    this.integrityRegenEl = this.el.querySelector('#deck-hp-regen')!;
    this.integrityFillEl = this.el.querySelector('#deck-hp-fill')!;
    this.integrityShieldFillEl = this.el.querySelector('#deck-shield-fill')!;
    this.autoBarEl = this.el.querySelector('#deck-autonomic-bar')!;
    this.autoToggleBtn = this.el.querySelector('#autonomic-toggle-btn')!;
    this.autoPinCountEl = this.el.querySelector('#autonomic-pin-count')!;
    this.autoExpandBtn = this.el.querySelector('#autonomic-expand-btn')!;
    this.autoDrawerEl = this.el.querySelector('#autonomic-drawer')!;
    this.autoStrategyBtn = this.el.querySelector('#autonomic-strategy-btn')!;
    this.autoBuyAmountBtn = this.el.querySelector('#autonomic-buy-amount-btn')!;
    this.autoReserveBtn = this.el.querySelector('#autonomic-reserve-btn')!;
    this.autoModeGroupEl = this.el.querySelector('#autonomic-mode-group')!;
    this.autoPriorityRowEl = this.el.querySelector('#autonomic-priority-row')!;
    this.gridEl = this.el.querySelector('#deck-upgrade-grid')!;

    this.autoToggleBtn.addEventListener('click', () => {
      this.callbacks.onSetAutonomicEnabled?.(!this.lastAutonomicEnabled);
    });
    this.autoExpandBtn.addEventListener('click', () => {
      this.autoExpanded = !this.autoExpanded;
      this.autoDrawerEl.classList.toggle('collapsed', !this.autoExpanded);
      this.autoExpandBtn.setAttribute('aria-expanded', String(this.autoExpanded));
      this.autoExpandBtn.textContent = this.autoExpanded
        ? 'Hide ▴'
        : `${this.lastAutoSummary} ▾`;
    });
    this.autoStrategyBtn.addEventListener('click', () => {
      this.callbacks.onCycleAutonomicStrategy?.();
    });
    this.autoBuyAmountBtn.addEventListener('click', () => {
      this.callbacks.onCycleAutonomicBuyAmount?.();
    });
    this.autoReserveBtn.addEventListener('click', () => {
      this.callbacks.onCycleAutonomicReserve?.();
    });

    this.el.querySelectorAll<HTMLButtonElement>('.auto-mode-btn[data-auto-mode]').forEach((btn) => {
      const m = btn.dataset.autoMode as 'pinned' | StatCategory;
      this.autoModeBtns.set(m, btn);
      btn.addEventListener('click', () => {
        this.callbacks.onSetAutonomicMode?.(m);
      });
    });

    this.el.querySelectorAll<HTMLButtonElement>('.mult-btn').forEach((btn) => {
      const raw = btn.dataset.mult!;
      const mult: BuyMultiplier = raw === 'MAX' ? 'MAX' : (Number(raw) as 1 | 5 | 10);
      this.multButtons.set(mult, btn);
      btn.addEventListener('click', () => {
        this.multiplier = mult;
        this.multButtons.forEach((b, k) => b.classList.toggle('active', k === mult));
        this.callbacks.onMultiplierChange?.(mult);
      });
    });

    this.el.querySelectorAll<HTMLButtonElement>('.tab-btn').forEach((btn) => {
      const tab = btn.dataset.tab as StatCategory;
      this.tabButtons.set(tab, btn);
      const dot = btn.querySelector<HTMLElement>('.tab-afford-dot');
      if (dot) this.tabDots.set(tab, dot);
      btn.addEventListener('click', () => this.setTab(tab));
    });
  }

  public setTab(tab: StatCategory): void {
    if (this.currentTab === tab) return;
    this.currentTab = tab;
    this.tabButtons.forEach((b, k) => b.classList.toggle('active', k === tab));
    this.lastTraitSignature = '';
    this.callbacks.onTabChange?.(tab);
  }

  public getMultiplier(): BuyMultiplier {
    return this.multiplier;
  }

  public flashCard(id: StatId): void {
    const refs = this.cards.get(id);
    if (!refs) return;
    refs.root.classList.remove('just-upgraded');
    void refs.root.offsetWidth;
    refs.root.classList.add('just-upgraded');
  }

  private ensureCardsBuilt(sim: Simulation): void {
    const sig = `${this.currentTab}|${JSON.stringify(sim.unlockedTraits)}`;
    if (sig === this.lastTraitSignature) return;
    this.lastTraitSignature = sig;
    this.cards.clear();
    this.gridEl.innerHTML = '';

    const list = STATS_BY_CATEGORY[this.currentTab];
    for (const def of list) {
      const unlocked = isStatUnlocked(def, sim.unlockedTraits);

      if (unlocked) {
        const card = document.createElement('div');
        card.setAttribute('role', 'button');
        card.tabIndex = 0;
        card.className = 'upgrade-card';
        card.id = `upg-card-${def.id}`;
        card.innerHTML = `
          <div class="card-top">
            <div class="card-title-group">
              <span class="card-name">${def.name}</span>
              <span class="card-sub">${def.shortDesc}</span>
            </div>
            <div class="card-top-right">
              <button type="button" class="card-pin-btn hidden" data-stat-id="${def.id}" aria-pressed="false" aria-label="Pin ${def.name} for auto-buy" title="Pin for Autonomic Reflex">📌</button>
              <span class="card-level">Lv 0</span>
            </div>
          </div>
          <div class="card-value-row">
            <span class="card-value">0</span>
            <span class="card-delta"></span>
          </div>
          <div class="card-cost-row">
            <span class="card-cost atp-cost">⚡ 0</span>
            <span class="card-buy-tag"></span>
          </div>
        `;
        card.addEventListener('click', () => {
          this.callbacks.onPurchase(def.id, this.multiplier);
        });
        card.addEventListener('keydown', (e) => {
          if (e.target !== card) return;
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            this.callbacks.onPurchase(def.id, this.multiplier);
          }
        });
        const pinBtn = card.querySelector('.card-pin-btn') as HTMLButtonElement;
        pinBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.callbacks.onTogglePin?.(def.id);
        });

        this.gridEl.appendChild(card);
        this.cards.set(def.id, {
          root: card,
          pinBtn,
          levelEl: card.querySelector('.card-level')!,
          valueEl: card.querySelector('.card-value')!,
          deltaEl: card.querySelector('.card-delta')!,
          costEl: card.querySelector('.card-cost')!,
          buyTagEl: card.querySelector('.card-buy-tag')!,
          descEl: card.querySelector('.card-sub')!,
          isLocked: false,
        });
      } else {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'upgrade-card locked';
        btn.id = `upg-card-${def.id}`;
        btn.disabled = true;
        const trait = def.traitRequired ? TRAIT_MAP[def.traitRequired] : undefined;
        btn.innerHTML = `
          <div class="card-top">
            <div class="card-title-group">
              <span class="card-name">${def.name}</span>
              <span class="card-sub">${def.shortDesc}</span>
            </div>
            <span class="card-level">Locked</span>
          </div>
          <div class="card-desc">Unlock in Genome Lab</div>
          <div class="card-cost-row">
            <span class="card-cost dna-cost">🧬 ${trait?.unlockCostDna ?? '?'}</span>
            <span class="card-buy-tag">Lab Trait</span>
          </div>
        `;
        this.gridEl.appendChild(btn);
        this.cards.set(def.id, {
          root: btn,
          pinBtn: null,
          levelEl: btn.querySelector('.card-level')!,
          valueEl: btn,
          deltaEl: btn,
          costEl: btn.querySelector('.card-cost')!,
          buyTagEl: btn.querySelector('.card-buy-tag')!,
          descEl: btn.querySelector('.card-desc')!,
          isLocked: true,
        });
      }
    }
  }

  public update(sim: Simulation): void {
    const pct = Math.max(0, Math.min(100, (sim.integrity / Math.max(1, sim.stats.maxIntegrity)) * 100));
    this.integrityTextEl.textContent = `${formatInt(sim.integrity)} / ${formatInt(sim.stats.maxIntegrity)}`;
    this.integrityRegenEl.textContent = `+${formatNumber(sim.stats.cellularRegen, 1)}/s`;
    this.integrityFillEl.style.width = `${pct.toFixed(1)}%`;
    this.integrityFillEl.classList.toggle('mid', pct <= 55 && pct > 25);
    this.integrityFillEl.classList.toggle('low', pct <= 25);

    if (sim.maxShield > 0 && sim.shield > 0) {
      const shPct = Math.max(0, Math.min(100, (sim.shield / sim.maxShield) * 100));
      this.integrityShieldEl.textContent = ` · 🛡 ${formatInt(sim.shield)}`;
      this.integrityShieldEl.classList.remove('hidden');
      this.integrityShieldFillEl.style.width = `${shPct.toFixed(1)}%`;
      this.integrityShieldFillEl.classList.remove('hidden');
    } else {
      this.integrityShieldEl.classList.add('hidden');
      this.integrityShieldFillEl.classList.add('hidden');
    }

    const autoSlots = sim.stats.autonomicSlots;
    const autoUnlocked = autoSlots > 0;
    this.autoBarEl.classList.toggle('hidden', !autoUnlocked);
    if (autoUnlocked) {
      this.lastAutonomicEnabled = sim.autonomicConfig.enabled;
      this.autoToggleBtn.textContent = sim.autonomicConfig.enabled ? 'AUTO: ON' : 'AUTO: OFF';
      this.autoToggleBtn.classList.toggle('on', sim.autonomicConfig.enabled);
      const pinnedCount = sim.autonomicConfig.pinnedStats.length;
      const modeLabel =
        sim.stats.autonomicCategoryUnlocked && sim.autonomicConfig.mode !== 'pinned'
          ? AUTO_MODES.find((m) => m.mode === sim.autonomicConfig.mode)?.label ?? 'Pins'
          : `${pinnedCount}/${autoSlots} Pins`;
      this.autoPinCountEl.textContent = modeLabel;
      const strategy =
        sim.autonomicConfig.strategy === 'roundRobin'
          ? 'roundRobin'
          : sim.autonomicConfig.strategy === 'priority'
            ? 'priority'
            : 'cheapest';
      const stratLabel =
        strategy === 'roundRobin'
          ? 'Round-Robin'
          : strategy === 'priority'
            ? 'Priority'
            : 'Cheapest';
      this.autoStrategyBtn.textContent = stratLabel;
      this.autoStrategyBtn.classList.toggle('active', strategy !== 'cheapest');

      const buyAmt =
        sim.autonomicConfig.buyAmount === 10
          ? 10
          : sim.autonomicConfig.buyAmount === 'MAX'
            ? 'MAX'
            : 1;
      this.autoBuyAmountBtn.textContent = buyAmt === 'MAX' ? 'Buy MAX' : `Buy x${buyAmt}`;
      this.autoBuyAmountBtn.classList.toggle('active', buyAmt !== 1);

      const keep = Math.max(0, sim.autonomicConfig.atpReserve ?? 0);
      this.autoReserveBtn.textContent = keep > 0 ? `Keep ${formatInt(keep)}` : 'Keep 0';
      this.autoReserveBtn.classList.toggle('active', keep > 0);

      const shortStrat = strategy === 'roundRobin' ? 'RR' : strategy === 'priority' ? 'Prio' : 'Cheap';
      const shortBuy = buyAmt === 'MAX' ? ' · MAX' : buyAmt === 10 ? ' · x10' : '';
      const shortKeep = keep > 0 ? ` · ${formatInt(keep)}` : '';
      this.lastAutoSummary = `${shortStrat}${shortBuy}${shortKeep}`;
      this.autoExpandBtn.textContent = this.autoExpanded
        ? 'Hide ▴'
        : `${this.lastAutoSummary} ▾`;
      this.autoModeGroupEl.classList.toggle('hidden', !sim.stats.autonomicCategoryUnlocked);
      this.autoModeBtns.forEach((b, m) => {
        b.classList.toggle('active', sim.autonomicConfig.mode === m);
      });

      const showPriorityChips =
        (!sim.stats.autonomicCategoryUnlocked || sim.autonomicConfig.mode === 'pinned') &&
        sim.autonomicConfig.pinnedStats.length >= 2;
      this.autoPriorityRowEl.classList.toggle('hidden', !showPriorityChips);
      if (showPriorityChips) {
        const pinnedList = sim.autonomicConfig.pinnedStats.slice(0, autoSlots);
        const prioSig = pinnedList.join(',');
        if (prioSig !== this.lastPrioritySig) {
          this.lastPrioritySig = prioSig;
          this.autoPriorityRowEl.innerHTML = '';
          const label = document.createElement('span');
          label.className = 'auto-priority-label';
          label.textContent = 'Order:';
          this.autoPriorityRowEl.appendChild(label);
          pinnedList.forEach((statId, idx) => {
            const chip = document.createElement('button');
            chip.type = 'button';
            chip.className = idx === 0 ? 'auto-priority-chip first' : 'auto-priority-chip';
            chip.dataset.statId = statId;
            chip.disabled = idx === 0;
            chip.title = idx === 0 ? 'Top auto-buy priority' : 'Tap to move up in priority';
            const rankText = idx === 0 ? '#1' : `↑#${idx + 1}`;
            chip.innerHTML = `<span class="auto-prio-rank">${rankText}</span><span>${STAT_MAP[statId]?.name ?? statId}</span>`;
            if (idx > 0) {
              chip.addEventListener('click', () => {
                this.callbacks.onPromotePinnedStat?.(statId);
              });
            }
            this.autoPriorityRowEl.appendChild(chip);
          });
        }
      }
    }

    this.ensureCardsBuilt(sim);

    const list = STATS_BY_CATEGORY[this.currentTab];
    for (const def of list) {
      const refs = this.cards.get(def.id);
      if (!refs || refs.isLocked) continue;

      const runLvl = sim.runLevels[def.id] ?? 0;
      const genomeLvl = sim.genomeLevels[def.id] ?? 0;
      const totalLvl = getTotalLevel(def.id, sim.genomeLevels, sim.runLevels);
      const info = computeBulkPurchase(def, totalLvl, runLvl, sim.atp, this.multiplier, 'atp');

      const curVal = evaluateStatValue(def, totalLvl);
      refs.levelEl.textContent =
        genomeLvl > 0 ? `Lv ${runLvl} (+${genomeLvl})` : `Lv ${totalLvl}`;
      refs.valueEl.textContent = formatStatValue(def, curVal);

      const pinIdx = autoUnlocked ? sim.autonomicConfig.pinnedStats.indexOf(def.id) : -1;
      const isPinned = pinIdx >= 0;
      refs.root.classList.toggle('pinned', isPinned);
      if (refs.pinBtn) {
        refs.pinBtn.classList.toggle('hidden', !autoUnlocked);
        refs.pinBtn.classList.toggle('pinned', isPinned);
        refs.pinBtn.setAttribute('aria-pressed', String(isPinned));
        refs.pinBtn.textContent = isPinned ? `📌${pinIdx + 1}` : '📌';
        refs.pinBtn.title = isPinned
          ? `Pinned #${pinIdx + 1} for Autonomic Reflex`
          : 'Pin for Autonomic Reflex';
      }

      if (info.isMaxed) {
        refs.deltaEl.textContent = '';
        refs.costEl.textContent = 'MAXED';
        refs.buyTagEl.textContent = '';
        refs.root.classList.toggle('maxed', true);
        refs.root.classList.toggle('affordable', false);
        refs.root.classList.toggle('unaffordable', false);
      } else {
        const nextVal = evaluateStatValue(def, info.nextTotalLevel);
        refs.deltaEl.textContent = `→ ${formatStatValue(def, nextVal)}`;
        refs.costEl.textContent = `⚡ ${formatInt(info.totalCost)}`;
        refs.buyTagEl.textContent = info.count > 1 ? `+${info.count}` : '+1';
        refs.root.classList.toggle('maxed', false);
        refs.root.classList.toggle('affordable', info.canAfford);
        refs.root.classList.toggle('unaffordable', !info.canAfford);
      }
    }

    // Update affordable indicator dots across all 3 category tabs
    const allTabs: readonly StatCategory[] = ['antibodies', 'membrane', 'metabolism'];
    for (const cat of allTabs) {
      let hasAfford = false;
      for (const def of STATS_BY_CATEGORY[cat]) {
        if (!isStatUnlocked(def, sim.unlockedTraits)) continue;
        const runLvl = sim.runLevels[def.id] ?? 0;
        const totalLvl = getTotalLevel(def.id, sim.genomeLevels, sim.runLevels);
        const info = computeBulkPurchase(def, totalLvl, runLvl, sim.atp, 1, 'atp');
        if (!info.isMaxed && info.canAfford) {
          hasAfford = true;
          break;
        }
      }
      this.tabDots.get(cat)?.classList.toggle('hidden', !hasAfford);
    }
  }
}
