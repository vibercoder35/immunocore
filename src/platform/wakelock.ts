/**
 * Guarded Screen Wake Lock API controller with visibilitychange re-acquisition
 * and monotonic sequence checks to prevent leaked sentinels from in-flight races.
 */

export type WakeLockStatus = 'held' | 'released' | 'unsupported';

export interface WakeLockControllerOptions {
  autoAttach?: boolean;
  onStatusChange?: (status: WakeLockStatus) => void;
}

interface MaybeWakeLockNavigator {
  wakeLock?: {
    request?: (type?: 'screen') => Promise<WakeLockSentinel>;
  };
}

function getWakeLockApi(): MaybeWakeLockNavigator['wakeLock'] | undefined {
  try {
    if (typeof navigator === 'undefined' || navigator === null) return undefined;
    const maybeNav = navigator as unknown as MaybeWakeLockNavigator;
    return maybeNav.wakeLock;
  } catch {
    return undefined;
  }
}

function isDocumentHidden(): boolean {
  try {
    if (typeof document === 'undefined' || document === null) return false;
    return document.hidden === true || document.visibilityState === 'hidden';
  } catch {
    return false;
  }
}

export function isWakeLockSupported(): boolean {
  try {
    const api = getWakeLockApi();
    return Boolean(api && typeof api.request === 'function');
  } catch {
    return false;
  }
}

export class WakeLockController {
  private enabled = false;
  private active = false;
  private disposed = false;
  private sentinel: WakeLockSentinel | null = null;
  private sentinelReleaseHandler: (() => void) | null = null;
  private requestSeq = 0;
  private pendingAcquire: Promise<boolean> | null = null;
  private visibilityAttached = false;
  private lastReportedStatus: WakeLockStatus | null = null;
  private readonly onStatusChange?: (status: WakeLockStatus) => void;
  private readonly boundVisibilityHandler = (): void => {
    void this.handleVisibilityChange();
  };

  constructor(options?: WakeLockControllerOptions) {
    this.onStatusChange = options?.onStatusChange;
    if (options?.autoAttach === true) {
      this.attachVisibilityListener();
    }
  }

  public isSupported(): boolean {
    return isWakeLockSupported();
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public isActive(): boolean {
    return this.active;
  }

  public isHeld(): boolean {
    return this.sentinel !== null && !this.sentinel.released;
  }

  public getStatus(): WakeLockStatus {
    if (!this.isSupported()) return 'unsupported';
    return this.isHeld() ? 'held' : 'released';
  }

  private shouldHold(): boolean {
    return !this.disposed && this.enabled && this.active && this.isSupported() && !isDocumentHidden();
  }

  private notifyStatus(): void {
    const next = this.getStatus();
    if (next !== this.lastReportedStatus) {
      this.lastReportedStatus = next;
      this.onStatusChange?.(next);
    }
  }

  public async setEnabled(enabled: boolean): Promise<boolean> {
    this.enabled = Boolean(enabled);
    if (this.shouldHold()) {
      return this.acquire();
    }
    await this.release();
    return false;
  }

  public async setActive(active: boolean): Promise<boolean> {
    this.active = Boolean(active);
    if (this.shouldHold()) {
      return this.acquire();
    }
    await this.release();
    return false;
  }

  public acquire(): Promise<boolean> {
    if (!this.shouldHold()) {
      this.notifyStatus();
      return Promise.resolve(false);
    }
    if (this.isHeld()) {
      return Promise.resolve(true);
    }
    if (this.pendingAcquire !== null) {
      return this.pendingAcquire;
    }

    const mySeq = ++this.requestSeq;
    const task = (async (): Promise<boolean> => {
      try {
        const api = getWakeLockApi();
        if (!api || typeof api.request !== 'function') {
          this.notifyStatus();
          return false;
        }
        const sentinel = await api.request('screen');
        if (!sentinel || typeof sentinel.release !== 'function') {
          this.notifyStatus();
          return false;
        }
        if (mySeq !== this.requestSeq || !this.shouldHold() || sentinel.released) {
          if (!sentinel.released) {
            try {
              await sentinel.release();
            } catch {
              // Ignore release errors on stale sentinel
            }
          }
          this.notifyStatus();
          return false;
        }

        const handler = (): void => {
          if (this.sentinel === sentinel) {
            if (typeof sentinel.removeEventListener === 'function') {
              try {
                sentinel.removeEventListener('release', handler);
              } catch {
                // Ignore
              }
            }
            this.sentinel = null;
            this.sentinelReleaseHandler = null;
            this.notifyStatus();
          }
        };

        this.sentinel = sentinel;
        this.sentinelReleaseHandler = handler;
        if (typeof sentinel.addEventListener === 'function') {
          sentinel.addEventListener('release', handler);
        }
        this.notifyStatus();
        return true;
      } catch {
        this.notifyStatus();
        return false;
      } finally {
        if (mySeq === this.requestSeq) {
          this.pendingAcquire = null;
        }
      }
    })();

    this.pendingAcquire = task;
    return task;
  }

  public async release(): Promise<void> {
    this.requestSeq++;
    this.pendingAcquire = null;
    const current = this.sentinel;
    const handler = this.sentinelReleaseHandler;
    this.sentinel = null;
    this.sentinelReleaseHandler = null;

    if (current && handler && typeof current.removeEventListener === 'function') {
      try {
        current.removeEventListener('release', handler);
      } catch {
        // Ignore
      }
    }

    this.notifyStatus();

    if (current && !current.released) {
      try {
        await current.release();
      } catch {
        // Ignore
      }
    }
  }

  public async handleVisibilityChange(): Promise<void> {
    if (this.disposed) return;
    if (isDocumentHidden()) {
      await this.release();
    } else if (this.shouldHold()) {
      await this.acquire();
    }
  }

  public attachVisibilityListener(): void {
    if (this.disposed || this.visibilityAttached) return;
    if (typeof document === 'undefined' || typeof document.addEventListener !== 'function') return;
    document.addEventListener('visibilitychange', this.boundVisibilityHandler);
    this.visibilityAttached = true;
  }

  public detach(): void {
    if (!this.visibilityAttached) return;
    if (typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
      document.removeEventListener('visibilitychange', this.boundVisibilityHandler);
    }
    this.visibilityAttached = false;
  }

  public async dispose(): Promise<void> {
    this.disposed = true;
    this.detach();
    await this.release();
  }
}
