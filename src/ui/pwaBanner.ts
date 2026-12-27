export interface PwaUpdateBannerCallbacks {
  onReload: () => Promise<void> | void;
  onDismiss?: () => void;
}

export class PwaUpdateBanner {
  public readonly el: HTMLElement;
  private readonly reloadBtn: HTMLButtonElement;
  private readonly dismissBtn: HTMLButtonElement;
  private readonly callbacks: PwaUpdateBannerCallbacks;
  private reloading = false;

  constructor(callbacks: PwaUpdateBannerCallbacks) {
    this.callbacks = callbacks;
    this.el = document.createElement('div');
    this.el.className = 'pwa-update-banner hidden';
    this.el.id = 'pwa-update-banner';
    this.el.setAttribute('role', 'status');
    this.el.setAttribute('aria-live', 'polite');
    this.el.innerHTML = `
      <button type="button" class="pwa-reload-btn" id="pwa-reload-btn">
        Update Ready — Tap to Reload
      </button>
      <button type="button" class="pwa-dismiss-btn" id="pwa-dismiss-btn" aria-label="Dismiss update banner">✕</button>
    `;

    this.reloadBtn = this.el.querySelector('#pwa-reload-btn')!;
    this.dismissBtn = this.el.querySelector('#pwa-dismiss-btn')!;

    this.reloadBtn.addEventListener('click', () => {
      if (this.reloading) return;
      this.reloading = true;
      this.reloadBtn.disabled = true;
      this.reloadBtn.textContent = 'Saving & Updating...';
      Promise.resolve(this.callbacks.onReload())
        .catch(() => {
          this.reloading = false;
          this.reloadBtn.disabled = false;
          this.reloadBtn.textContent = 'Update Ready — Tap to Reload';
        });
    });

    this.dismissBtn.addEventListener('click', () => {
      this.hide();
      this.callbacks.onDismiss?.();
    });
  }

  public show(): void {
    this.reloading = false;
    this.reloadBtn.disabled = false;
    this.reloadBtn.textContent = 'Update Ready — Tap to Reload';
    this.el.classList.remove('hidden');
  }

  public hide(): void {
    this.el.classList.add('hidden');
  }

  public isVisible(): boolean {
    return !this.el.classList.contains('hidden');
  }
}
