import { registerSW, type RegisterSWOptions } from 'virtual:pwa-register';

export interface PwaUpdaterCallbacks {
  immediate?: boolean;
  onNeedRefresh?: () => void;
  onOfflineReady?: () => void;
  onNeedReload?: () => void;
  onRegistered?: (registration: ServiceWorkerRegistration | undefined) => void;
  onRegisterError?: (error: unknown) => void;
  onUpdateError?: (error: unknown) => void;
}

export interface PwaUpdaterHandle {
  applyUpdate(): Promise<void>;
  checkForUpdates(): Promise<void>;
  isUpdatePending(): boolean;
}

/**
 * Prompt-mode PWA service worker updater wrapper around virtual:pwa-register.
 * Never auto-calls updateSW(true) on onNeedRefresh; deduplicates applyUpdate().
 */
export function initPwaUpdater(callbacks?: PwaUpdaterCallbacks): PwaUpdaterHandle {
  let updatePending = false;
  let registration: ServiceWorkerRegistration | null = null;
  let applyingPromise: Promise<void> | null = null;
  let applySeq = 0;
  let updateSW: ((reloadPage?: boolean) => Promise<void>) | null = null;

  const options: RegisterSWOptions = {
    immediate: callbacks?.immediate ?? true,
    onNeedRefresh: () => {
      updatePending = true;
      callbacks?.onNeedRefresh?.();
    },
    onOfflineReady: () => {
      callbacks?.onOfflineReady?.();
    },
    onRegisteredSW: (_swScriptUrl, reg) => {
      registration = reg ?? null;
      callbacks?.onRegistered?.(reg);
    },
    onRegisterError: (error: unknown) => {
      callbacks?.onRegisterError?.(error);
    },
  };

  // Preserve production window.location.reload() fallback unless caller overrides onNeedReload
  if (typeof callbacks?.onNeedReload === 'function') {
    options.onNeedReload = callbacks.onNeedReload;
  }

  try {
    updateSW = registerSW(options);
  } catch (error) {
    callbacks?.onRegisterError?.(error);
  }

  return {
    isUpdatePending(): boolean {
      return updatePending;
    },

    applyUpdate(): Promise<void> {
      if (!updatePending || !updateSW) {
        return Promise.resolve();
      }
      if (applyingPromise !== null) {
        return applyingPromise;
      }

      const mySeq = ++applySeq;
      const task = (async (): Promise<void> => {
        try {
          await updateSW!(true);
          updatePending = false;
        } catch (error) {
          callbacks?.onUpdateError?.(error);
        } finally {
          if (mySeq === applySeq) {
            applyingPromise = null;
          }
        }
      })();

      applyingPromise = task;
      return task;
    },

    async checkForUpdates(): Promise<void> {
      if (!registration || typeof registration.update !== 'function') {
        return;
      }
      try {
        await registration.update();
      } catch (error) {
        callbacks?.onRegisterError?.(error);
      }
    },
  };
}
