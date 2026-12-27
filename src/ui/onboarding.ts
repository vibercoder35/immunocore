export interface OnboardingCallbacks {
  onDismiss: () => void;
}

const STEP_COPY: readonly string[] = [
  '1/3 · Spend ATP on Antibodies below to strengthen your Immune Core against radial waves.',
  '2/3 · Visit Genome Lab between runs to bank DNA into permanent upgrades, Traits & Phenotypes.',
  '3/3 · Tap glowing Nutrient Blooms in the dish for ATP/DNA/Overcharge, and toggle 2x–4x speed!',
];

export class OnboardingGuide {
  public readonly el: HTMLElement;
  private readonly textEl: HTMLElement;
  private readonly dismissBtn: HTMLButtonElement;

  constructor(callbacks: OnboardingCallbacks) {
    this.el = document.createElement('div');
    this.el.className = 'onboarding-hint hidden';
    this.el.id = 'onboarding-hint';
    this.el.setAttribute('role', 'status');
    this.el.setAttribute('aria-live', 'polite');
    this.el.innerHTML = `
      <span class="onboarding-text" id="onboarding-text"></span>
      <button type="button" class="onboarding-dismiss-btn" id="onboarding-dismiss-btn" aria-label="Dismiss lab hint">Got it</button>
    `;

    this.textEl = this.el.querySelector('#onboarding-text')!;
    this.dismissBtn = this.el.querySelector('#onboarding-dismiss-btn')!;
    this.dismissBtn.addEventListener('click', () => {
      this.hide();
      callbacks.onDismiss();
    });
  }

  public showStep(step: number): void {
    const idx = Math.floor(step);
    if (!Number.isFinite(idx) || idx < 0 || idx >= STEP_COPY.length) {
      this.hide();
      return;
    }
    this.textEl.textContent = STEP_COPY[idx];
    this.el.classList.remove('hidden');
  }

  public hide(): void {
    this.el.classList.add('hidden');
  }

  public isVisible(): boolean {
    return !this.el.classList.contains('hidden');
  }
}
