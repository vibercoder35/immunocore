import { beforeEach, describe, expect, it, vi } from 'vitest';
import { initPwaUpdater } from '../../src/platform/pwa';
import {
  getPwaRegisterMockState,
  resetPwaRegisterMock,
  setUpdateServiceWorkerImplementation,
  triggerNeedRefresh,
  triggerNeedReload,
  triggerOfflineReady,
  triggerRegisteredSW,
  triggerRegisterError,
} from '../mocks/pwaRegister';

describe('initPwaUpdater (#10.1)', () => {
  beforeEach(() => {
    resetPwaRegisterMock();
  });

  it('registers in prompt mode, preserves default reload fallback, and never auto-applies updates', async () => {
    const onNeedRefresh = vi.fn();
    const onOfflineReady = vi.fn();
    const handle = initPwaUpdater({ onNeedRefresh, onOfflineReady });

    const state = getPwaRegisterMockState();
    expect(state.registerCalls.length).toBe(1);
    expect(state.lastOptions?.onNeedReload).toBeUndefined();
    expect(handle.isUpdatePending()).toBe(false);

    // Calling applyUpdate before needRefresh is a no-op
    await handle.applyUpdate();
    expect(state.updateCalls.length).toBe(0);

    triggerOfflineReady();
    expect(onOfflineReady).toHaveBeenCalledTimes(1);

    triggerNeedRefresh();
    expect(onNeedRefresh).toHaveBeenCalledTimes(1);
    expect(handle.isUpdatePending()).toBe(true);
    expect(state.updateCalls.length).toBe(0);

    await handle.applyUpdate();
    expect(state.updateCalls).toEqual([{ reloadPage: true }]);
    expect(handle.isUpdatePending()).toBe(false);
  });

  it('deduplicates double-tap applyUpdate(), handles errors for retry, and wires optional callbacks', async () => {
    let resolveUpdate!: () => void;
    let attempt = 0;
    setUpdateServiceWorkerImplementation(
      () =>
        new Promise<void>((resolve, reject) => {
          attempt++;
          if (attempt === 1) {
            reject(new Error('network blip'));
            return;
          }
          resolveUpdate = resolve;
        }),
    );

    const onNeedReload = vi.fn();
    const onUpdateError = vi.fn();
    const onRegisterError = vi.fn();
    const onRegistered = vi.fn();

    const handle = initPwaUpdater({
      onNeedReload,
      onUpdateError,
      onRegisterError,
      onRegistered,
    });
    expect(typeof getPwaRegisterMockState().lastOptions?.onNeedReload).toBe('function');
    triggerNeedReload();
    expect(onNeedReload).toHaveBeenCalledTimes(1);

    triggerNeedRefresh();
    await handle.applyUpdate();
    expect(onUpdateError).toHaveBeenCalledTimes(1);
    expect(handle.isUpdatePending()).toBe(true);

    // Double tap during in-flight retry invokes updateSW once
    const p1 = handle.applyUpdate();
    const p2 = handle.applyUpdate();
    resolveUpdate();
    await Promise.all([p1, p2]);
    expect(getPwaRegisterMockState().updateCalls.length).toBe(2);
    expect(handle.isUpdatePending()).toBe(false);

    const updateSpy = vi.fn(async () => {
      throw new Error('offline');
    });
    triggerRegisteredSW('/sw.js', { update: updateSpy } as unknown as ServiceWorkerRegistration);
    expect(onRegistered).toHaveBeenCalledTimes(1);
    await handle.checkForUpdates();
    expect(updateSpy).toHaveBeenCalledTimes(1);
    expect(onRegisterError).toHaveBeenCalledTimes(1);

    triggerRegisterError(new Error('reg failed'));
    expect(onRegisterError).toHaveBeenCalledTimes(2);
  });
});
