import {
  getMutagenLevel,
  getMutagenProgress,
  getNextSlotUnlockCost,
  getOverclockCost,
  isMutagenBayUnlocked,
  MUTAGEN_DEFINITIONS,
  MUTAGEN_MAX_OVERCLOCK,
  MUTAGEN_MAX_SLOTS,
  MUTAGEN_SLOT_COSTS,
  MUTAGEN_SYNTHESIS_COST,
  MUTAGEN_MAP,
  getEligibleSynthesisPool,
} from '../data/mutagens';
import type { MutagenDefinition, MutagenId, SaveData } from '../data/types';

export interface SynthesisResult {
  mutagen: MutagenDefinition;
  prevLevel: number;
  newLevel: number;
  copies: number;
  nextThreshold: number;
  isNew: boolean;
  isLevelUp: boolean;
  isMaxed: boolean;
}

export interface MutagenBayCallbacks {
  onClose: () => void;
  onUnlockSlot: () => void;
  onSynthesize: () => SynthesisResult | null;
  onToggleEquip: (id: MutagenId) => void;
  onOverclock?: (id: MutagenId) => void;
  onLoadPreset?: (presetIndex: number) => void;
  onSavePreset?: (presetIndex: number) => void;
}

export class MutagenBayModal {
  public readonly el: HTMLElement;
  private readonly plasmidsEl: HTMLElement;
  private readonly slotsEl: HTMLElement;
  private readonly presetBtns: HTMLButtonElement[] = [];
  private readonly presetLoadBtn: HTMLButtonElement;
  private readonly presetSaveBtn: HTMLButtonElement;
  private readonly synthBtn: HTMLButtonElement;
  private readonly synthMetaEl: HTMLElement;
  private readonly revealEl: HTMLElement;
  private readonly gridEl: HTMLElement;
  private readonly callbacks: MutagenBayCallbacks;
  private lastSave: SaveData | null = null;
  private lastReveal: SynthesisResult | null = null;
  private revealNonce = 0;
  private selectedPresetIndex = 0;

  constructor(callbacks: MutagenBayCallbacks) {
    this.callbacks = callbacks;
    this.el = document.createElement('div');
    this.el.className = 'modal-backdrop mutagen-backdrop hidden';
    this.el.id = 'mutagen-bay-modal';
    this.el.innerHTML = `
      <div class="mutagen-sheet" role="dialog" aria-modal="true" aria-labelledby="mutagen-bay-title">
        <div class="mutagen-header">
          <div>
            <h2 class="modal-title" id="mutagen-bay-title">Mutagen Bay</h2>
            <div class="brand-subtitle">Endgame Loadout · Locked In-Run</div>
          </div>
          <div class="lab-header-right">
            <div class="lab-plasmid-pill" title="Banked Plasmids">
              <span>🧪</span>
              <span id="mutagen-plasmids">0</span>
            </div>
            <button type="button" class="hud-btn" id="mutagen-close-btn" aria-label="Close Mutagen Bay">✕</button>
          </div>
        </div>

        <div class="mutagen-slots-strip" id="mutagen-slots-strip" aria-label="Mutagen slots"></div>

        <div class="mutagen-presets-bar" aria-label="Mutagen loadout presets">
          <button type="button" class="mutagen-preset-btn active" data-preset-index="0">Farm</button>
          <button type="button" class="mutagen-preset-btn" data-preset-index="1">Push</button>
          <button type="button" class="mutagen-preset-btn" data-preset-index="2">Boss</button>
          <button type="button" class="mutagen-preset-load" id="mutagen-preset-load">Load</button>
          <button type="button" class="mutagen-preset-save" id="mutagen-preset-save">Save</button>
        </div>

        <div class="mutagen-synth-panel">
          <button type="button" class="btn-primary mutagen-synth-btn" id="mutagen-synth-btn">
            Synthesize Mutagen · 🧪 ${MUTAGEN_SYNTHESIS_COST}
          </button>
          <div class="mutagen-synth-meta" id="mutagen-synth-meta">
            60% Common · 30% Rare · 10% Epic · Maxed perks removed from pool
          </div>
          <div class="mutagen-reveal hidden" id="mutagen-reveal" aria-live="polite"></div>
        </div>

        <div class="mutagen-grid-scroll">
          <div class="mutagen-roster-grid" id="mutagen-roster-grid"></div>
        </div>
      </div>
    `;

    this.plasmidsEl = this.el.querySelector('#mutagen-plasmids')!;
    this.slotsEl = this.el.querySelector('#mutagen-slots-strip')!;
    this.presetLoadBtn = this.el.querySelector('#mutagen-preset-load')!;
    this.presetSaveBtn = this.el.querySelector('#mutagen-preset-save')!;
    this.synthBtn = this.el.querySelector('#mutagen-synth-btn')!;
    this.synthMetaEl = this.el.querySelector('#mutagen-synth-meta')!;
    this.revealEl = this.el.querySelector('#mutagen-reveal')!;
    this.gridEl = this.el.querySelector('#mutagen-roster-grid')!;

    // Selecting a preset chip only highlights/previews it; Load applies it explicitly
    this.el.querySelectorAll<HTMLButtonElement>('.mutagen-preset-btn').forEach((btn) => {
      this.presetBtns.push(btn);
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.presetIndex ?? 0);
        this.selectedPresetIndex = Number.isInteger(idx) ? Math.max(0, Math.min(2, idx)) : 0;
        if (this.lastSave) {
          this.syncPresetControls(this.lastSave);
        } else {
          this.presetBtns.forEach((b, i) => b.classList.toggle('active', i === this.selectedPresetIndex));
        }
      });
    });

    this.presetLoadBtn.addEventListener('click', () => {
      if (this.presetLoadBtn.disabled) return;
      this.callbacks.onLoadPreset?.(this.selectedPresetIndex);
    });

    this.presetSaveBtn.addEventListener('click', () => {
      this.callbacks.onSavePreset?.(this.selectedPresetIndex);
    });

    this.el.querySelector('#mutagen-close-btn')!.addEventListener('click', () => {
      this.hide();
      callbacks.onClose();
    });

    this.synthBtn.addEventListener('click', () => {
      const result = callbacks.onSynthesize();
      if (result) {
        this.lastReveal = result;
        this.revealNonce++;
        if (this.lastSave) this.render(this.lastSave);
      }
    });
  }

  private syncPresetControls(save: SaveData): void {
    this.presetBtns.forEach((btn, i) => {
      const preset = save.mutagenPresets[i];
      const baseName = preset?.name ?? (['Farm', 'Push', 'Boss'][i] || `P${i + 1}`);
      const count = preset?.mutagens.length ?? 0;
      btn.textContent = count > 0 ? `${baseName} (${count})` : baseName;
      btn.classList.toggle('active', i === this.selectedPresetIndex);
    });
    const selected = save.mutagenPresets[this.selectedPresetIndex];
    const hasSaved = Boolean(selected && selected.mutagens.length > 0);
    this.presetLoadBtn.disabled = !hasSaved;
    this.presetLoadBtn.title = hasSaved
      ? `Equip ${selected!.mutagens.length} saved mutagen(s) from ${selected!.name}`
      : 'Selected preset is empty';
  }

  public show(save: SaveData): void {
    this.lastReveal = null;
    this.revealEl.classList.add('hidden');
    this.render(save);
    this.el.classList.remove('hidden');
  }

  public hide(): void {
    this.el.classList.add('hidden');
  }

  public isVisible(): boolean {
    return !this.el.classList.contains('hidden');
  }

  public render(save: SaveData): void {
    this.lastSave = save;
    this.plasmidsEl.textContent = String(Math.floor(save.plasmids));
    const unlockedSlots = Math.max(1, Math.min(MUTAGEN_MAX_SLOTS, save.mutagenSlotsUnlocked));
    const nextSlotCost = getNextSlotUnlockCost(unlockedSlots);

    this.syncPresetControls(save);

    // 1. 5-Slot Top Strip
    this.slotsEl.innerHTML = '';
    for (let i = 0; i < MUTAGEN_MAX_SLOTS; i++) {
      const slotBtn = document.createElement('button');
      slotBtn.type = 'button';
      slotBtn.id = `mutagen-slot-${i + 1}`;

      if (i < unlockedSlots) {
        const equippedId = save.equippedMutagens[i];
        if (equippedId) {
          const def = MUTAGEN_MAP[equippedId];
          const lvl = getMutagenLevel(save.mutagenCopies[equippedId] ?? 0);
          const oc = lvl >= 5 ? (save.mutagenOverclock?.[equippedId] ?? 0) : 0;
          slotBtn.className = `mutagen-slot-card equipped rarity-${def.rarity}`;
          slotBtn.title = `Unequip ${def.name}`;
          slotBtn.innerHTML = `
            <span class="mutagen-slot-icon">${def.iconSvg}</span>
            <span class="mutagen-slot-name">${def.shortName}</span>
            <span class="mutagen-slot-lvl">Lv.${lvl}${oc > 0 ? `+${oc}` : ''}</span>
          `;
          slotBtn.addEventListener('click', () => this.callbacks.onToggleEquip(equippedId));
        } else {
          slotBtn.className = 'mutagen-slot-card empty';
          slotBtn.disabled = true;
          slotBtn.innerHTML = `
            <span class="mutagen-slot-empty-plus">+</span>
            <span class="mutagen-slot-name">Slot ${i + 1}</span>
            <span class="mutagen-slot-lvl">Empty</span>
          `;
        }
      } else {
        const isNextUnlock = i === unlockedSlots;
        const cost = MUTAGEN_SLOT_COSTS[i] ?? 0;
        const canAfford = isNextUnlock && isMutagenBayUnlocked(save) && save.plasmids >= cost;
        slotBtn.className = `mutagen-slot-card locked${isNextUnlock ? ' next-unlock' : ''}${canAfford ? ' affordable' : ''}`;
        slotBtn.disabled = !canAfford;
        slotBtn.innerHTML = `
          <span class="mutagen-slot-lock">🔒</span>
          <span class="mutagen-slot-name">Slot ${i + 1}</span>
          <span class="mutagen-slot-cost">🧪 ${cost}</span>
        `;
        if (canAfford) {
          slotBtn.addEventListener('click', () => this.callbacks.onUnlockSlot());
        }
      }

      this.slotsEl.appendChild(slotBtn);
    }

    // 2. Synthesis Button & Pool State
    const eligible = getEligibleSynthesisPool(save.mutagenCopies);
    if (eligible.length === 0) {
      this.synthBtn.disabled = true;
      this.synthBtn.textContent = `All ${MUTAGEN_DEFINITIONS.length} Mutagens Maxed (Lv. 5)`;
      this.synthMetaEl.textContent = 'Every Mutagen is at maximum Level 5 — Overclock below!';
    } else {
      const canSynth = save.plasmids >= MUTAGEN_SYNTHESIS_COST;
      this.synthBtn.disabled = !canSynth;
      this.synthBtn.textContent = `Synthesize Mutagen · 🧪 ${MUTAGEN_SYNTHESIS_COST}`;
      this.synthMetaEl.textContent = `60% Common · 30% Rare · 10% Epic · ${eligible.length} in pool${nextSlotCost ? ` · Next Slot: ${nextSlotCost} 🧪` : ''}`;
    }

    // 3. Synthesis Reveal Banner
    if (this.lastReveal) {
      const r = this.lastReveal;
      const badge = r.isNew
        ? `NEW UNLOCK · Lv. 1`
        : r.isLevelUp
          ? `LEVEL UP · Lv. ${r.newLevel}`
          : r.isMaxed
            ? `MAXED · Lv. 5`
            : `+1 Copy (${r.copies} / ${r.nextThreshold})`;
      this.revealEl.className = `mutagen-reveal rarity-${r.mutagen.rarity}`;
      this.revealEl.dataset.nonce = String(this.revealNonce);
      this.revealEl.innerHTML = `
        <span class="mutagen-reveal-icon">${r.mutagen.iconSvg}</span>
        <div class="mutagen-reveal-info">
          <div class="mutagen-reveal-title">${r.mutagen.name} <span class="rarity-tag rarity-${r.mutagen.rarity}">${r.mutagen.rarity}</span></div>
          <div class="mutagen-reveal-sub">${badge} — ${r.mutagen.effectSummary(r.newLevel)}</div>
        </div>
      `;
      this.revealEl.classList.remove('hidden');
      void this.revealEl.offsetWidth;
      this.revealEl.classList.add('animate-pop');
    } else {
      this.revealEl.classList.add('hidden');
    }

    // 4. Scrollable Mutagen Roster Grid (with Overclock controls for maxed Lv. 5 cards)
    this.gridEl.innerHTML = '';
    for (const def of MUTAGEN_DEFINITIONS) {
      const prog = getMutagenProgress(save.mutagenCopies[def.id] ?? 0);
      const owned = prog.level >= 1;
      const equipped = save.equippedMutagens.includes(def.id);
      const slotsFull = save.equippedMutagens.length >= unlockedSlots;
      const ocLevel = prog.isMaxed ? (save.mutagenOverclock?.[def.id] ?? 0) : 0;
      const ocCost = prog.isMaxed && ocLevel < MUTAGEN_MAX_OVERCLOCK ? getOverclockCost(ocLevel) : null;

      const wrap = document.createElement('div');
      wrap.className = `mutagen-card-wrap`;

      const card = document.createElement('button');
      card.type = 'button';
      card.id = `mutagen-card-${def.id}`;
      card.className = `mutagen-card rarity-${def.rarity}${owned ? ' owned' : ' unowned'}${equipped ? ' equipped' : ''}`;
      card.disabled = !owned;

      const progressPct = owned ? prog.progressRatio * 100 : 0;
      const copyLabel = prog.isMaxed
        ? ocLevel > 0
          ? `OC+${ocLevel}`
          : 'MAX'
        : owned
          ? `${prog.copies} / ${prog.nextThreshold}`
          : `0 / 1`;
      const actionLabel = equipped
        ? 'Equipped · Tap to Remove'
        : owned
          ? slotsFull
            ? 'Slots Full'
            : 'Tap to Equip'
          : 'Synthesize to Unlock';

      card.innerHTML = `
        <div class="mutagen-card-top">
          <span class="mutagen-card-icon rarity-${def.rarity}">${def.iconSvg}</span>
          <div class="mutagen-card-title-wrap">
            <div class="mutagen-card-name">${def.name}</div>
            <div class="mutagen-card-role">
              <span class="rarity-tag rarity-${def.rarity}">${def.rarity}</span>
              <span>${def.role}</span>
            </div>
          </div>
          <span class="mutagen-card-level">${owned ? `Lv.${prog.level}${ocLevel > 0 ? `+${ocLevel}` : ''}` : 'Locked'}</span>
        </div>
        <div class="mutagen-card-effect">${def.effectSummary(owned ? prog.level : 1)}</div>
        <div class="mutagen-progress-wrap">
          <div class="mutagen-progress-track">
            <div class="mutagen-progress-fill rarity-${def.rarity}" style="width:${progressPct.toFixed(1)}%"></div>
          </div>
          <span class="mutagen-progress-text tabular">${copyLabel}</span>
        </div>
        <div class="mutagen-card-action">${actionLabel}</div>
      `;

      if (owned) {
        card.addEventListener('click', () => this.callbacks.onToggleEquip(def.id));
      }
      wrap.appendChild(card);

      if (prog.isMaxed) {
        const ocBtn = document.createElement('button');
        ocBtn.type = 'button';
        ocBtn.className = 'mutagen-overclock-btn';
        ocBtn.dataset.mutagenId = def.id;
        if (ocCost === null) {
          ocBtn.disabled = true;
          ocBtn.textContent = `OC MAX (+${MUTAGEN_MAX_OVERCLOCK})`;
        } else {
          const canOc = save.plasmids >= ocCost;
          ocBtn.disabled = !canOc;
          ocBtn.textContent = `Overclock +1 (OC+${ocLevel}→${ocLevel + 1}) · 🧪 ${ocCost}`;
          if (canOc) {
            ocBtn.addEventListener('click', () => this.callbacks.onOverclock?.(def.id));
          }
        }
        wrap.appendChild(ocBtn);
      }

      this.gridEl.appendChild(wrap);
    }
  }
}
