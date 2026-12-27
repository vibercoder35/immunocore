import { PERK_MAP } from '../data/perks';
import type { PerkDraftOffer, PerkId } from '../data/types';

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const CATEGORY_LABELS: Record<'pure' | 'tradeoff' | 'synergy', string> = {
  pure: 'Pure',
  tradeoff: 'Trade-Off',
  synergy: 'Synergy',
};

export function renderActivePerkChipsHtml(
  activePerks?: Partial<Record<PerkId, number>>,
  perkOrder?: PerkId[],
): string {
  if (!activePerks) return '';
  const orderedIds: PerkId[] = [];
  const seen = new Set<PerkId>();

  if (Array.isArray(perkOrder)) {
    for (const id of perkOrder) {
      if (!seen.has(id) && (activePerks[id] ?? 0) > 0 && PERK_MAP[id]) {
        seen.add(id);
        orderedIds.push(id);
      }
    }
  }
  for (const key of Object.keys(activePerks) as PerkId[]) {
    if (!seen.has(key) && (activePerks[key] ?? 0) > 0 && PERK_MAP[key]) {
      seen.add(key);
      orderedIds.push(key);
    }
  }

  if (orderedIds.length === 0) return '';

  return orderedIds
    .map((id) => {
      const def = PERK_MAP[id];
      const stacks = Math.max(1, Math.floor(activePerks[id] ?? 1));
      const stackSuffix = stacks > 1 ? ` ×${stacks}` : '';
      return `<span class="perk-chip perk-cat-${def.category}" data-perk-id="${def.id}" style="border-color:${def.accentHex}66; color:${def.accentHex}">${escapeHtml(def.name)}${stackSuffix}</span>`;
    })
    .join('');
}

export interface DraftModalCallbacks {
  onSelectPerk: (perkId: PerkId, draftId: number) => void;
  onDefer: () => void;
}

export class DraftModal {
  public readonly el: HTMLElement;
  private readonly subtitleEl: HTMLElement;
  private readonly queueMetaEl: HTMLElement;
  private readonly cardsEl: HTMLElement;
  private readonly callbacks: DraftModalCallbacks;
  private currentOffer: PerkDraftOffer | null = null;

  constructor(callbacks: DraftModalCallbacks) {
    this.callbacks = callbacks;
    this.el = document.createElement('div');
    this.el.className = 'modal-backdrop draft-backdrop hidden';
    this.el.id = 'draft-modal';
    this.el.innerHTML = `
      <div class="modal-card draft-modal-card" role="dialog" aria-modal="true" aria-labelledby="draft-title">
        <div class="modal-header">
          <div>
            <h2 class="modal-title" id="draft-title">Adaptive Evolution</h2>
            <div class="draft-subtitle" id="draft-subtitle">Select 1 mutation to adapt this run</div>
          </div>
          <span class="badge-pill" id="draft-queue-meta">1 Pending</span>
        </div>
        <div class="modal-body">
          <div class="draft-cards-stack" id="draft-cards-stack"></div>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn-secondary" style="flex:1" id="draft-defer-btn">Decide Later</button>
        </div>
      </div>
    `;

    this.subtitleEl = this.el.querySelector('#draft-subtitle')!;
    this.queueMetaEl = this.el.querySelector('#draft-queue-meta')!;
    this.cardsEl = this.el.querySelector('#draft-cards-stack')!;

    this.el.querySelector('#draft-defer-btn')!.addEventListener('click', () => {
      this.hide();
      this.callbacks.onDefer();
    });
  }

  public show(
    offer: PerkDraftOffer,
    activePerks: Partial<Record<PerkId, number>>,
    totalPending: number,
  ): void {
    this.currentOffer = offer;
    this.subtitleEl.textContent = `Wave ${offer.wave} Draft · Choose 1 of ${offer.choices.length}`;
    this.queueMetaEl.textContent =
      totalPending > 1 ? `${totalPending} Pending` : `Wave ${offer.wave}`;

    this.cardsEl.innerHTML = '';
    for (const perkId of offer.choices) {
      const def = PERK_MAP[perkId];
      if (!def) continue;
      const curStacks = Math.max(0, Math.floor(activePerks[perkId] ?? 0));
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `draft-card perk-cat-${def.category}`;
      card.dataset.perkId = def.id;
      card.style.borderColor = `${def.accentHex}70`;
      card.innerHTML = `
        <div class="draft-card-head">
          <span class="draft-card-title" style="color:${def.accentHex}">${escapeHtml(def.name)}</span>
          <div class="draft-card-badges">
            <span class="perk-cat-tag perk-cat-${def.category}">${CATEGORY_LABELS[def.category]}</span>
            <span class="draft-stack-tag tabular">${curStacks}/${def.maxStacks}</span>
          </div>
        </div>
        <div class="draft-card-desc">${escapeHtml(def.shortDesc)}</div>
        ${def.tradeoffDesc ? `<div class="draft-tradeoff">⚠ ${escapeHtml(def.tradeoffDesc)}</div>` : ''}
      `;
      card.addEventListener('click', () => {
        if (!this.currentOffer) return;
        const selectedOfferId = this.currentOffer.id;
        this.callbacks.onSelectPerk(def.id, selectedOfferId);
      });
      this.cardsEl.appendChild(card);
    }

    this.el.classList.remove('hidden');
  }

  public hide(): void {
    this.currentOffer = null;
    this.el.classList.add('hidden');
  }

  public isVisible(): boolean {
    return !this.el.classList.contains('hidden');
  }
}
