// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { isWakeLockSupported, WakeLockController } from '../../src/platform/wakelock';

interface FakeSentinel {
  released: boolean;
  release: ReturnType<typeof vi.fn>;
  addEventListener: ReturnType<typeof vi.fn>;
  removeEventListener: ReturnType<typeof vi.fn>;
  fireRelease: () => void;
}

function createFakeSentinel(): FakeSentinel {
  const listeners = new Set<() => void>();
  const s: FakeSentinel = {
    released: false,
    release: vi.fn(async () => {
      s.released = true;
    }),
    addEventListener: vi.fn((ev: string, fn: () => void) => {
      if (ev === 'release') listeners.add(fn);
    }),
    removeEventListener: vi.fn((ev: string, fn: () => void) => {
      if (ev === 'release') listeners.delete(fn);
    }),
    fireRelease: () => {
      s.released = true;
      for (const fn of [...listeners]) fn();
    },
  };
  return s;
}

function setDocumentHidden(hidden: boolean): void {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    get: () => (hidden ? 'hidden' : 'visible'),
  });
}

describe('WakeLockController (#3.1)', () => {
  const origWakeLock = Object.getOwnPropertyDescriptor(navigator, 'wakeLock');

  afterEach(() => {
    vi.restoreAllMocks();
    if (origWakeLock) {
      Object.defineProperty(navigator, 'wakeLock', origWakeLock);
    } else {
      delete (navigator as unknown as Record<string, unknown>).wakeLock;
    }
    setDocumentHidden(false);
  });

  it('degrades gracefully when navigator.wakeLock is missing or throws', async () => {
    delete (navigator as unknown as Record<string, unknown>).wakeLock;
    expect(isWakeLockSupported()).toBe(false);

    const ctrl = new WakeLockController();
    expect(ctrl.getStatus()).toBe('unsupported');
    expect(await ctrl.setEnabled(true)).toBe(false);
    expect(await ctrl.setActive(true)).toBe(false);
    await expect(ctrl.dispose()).resolves.toBeUndefined();

    Object.defineProperty(navigator, 'wakeLock', {
      configurable: true,
      get: () => {
        throw new Error('blocked');
      },
    });
    expect(isWakeLockSupported()).toBe(false);
  });

  it('acquires only when both enabled and active, releases on toggle off, and handles visibilitychange', async () => {
    const sentinels: FakeSentinel[] = [];
    const request = vi.fn(async () => {
      const s = createFakeSentinel();
      sentinels.push(s);
      return s;
    });
    Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request } });

    const statuses: string[] = [];
    const ctrl = new WakeLockController({ onStatusChange: (s) => statuses.push(s) });
    ctrl.attachVisibilityListener();
    ctrl.attachVisibilityListener(); // idempotent

    expect(await ctrl.setEnabled(true)).toBe(false);
    expect(request).toHaveBeenCalledTimes(0);

    expect(await ctrl.setActive(true)).toBe(true);
    expect(request).toHaveBeenCalledWith('screen');
    expect(ctrl.isHeld()).toBe(true);
    expect(ctrl.getStatus()).toBe('held');

    // Hidden releases, visible re-acquires
    setDocumentHidden(true);
    document.dispatchEvent(new Event('visibilitychange'));
    await Promise.resolve();
    await Promise.resolve();
    expect(sentinels[0].release).toHaveBeenCalledTimes(1);
    expect(ctrl.isHeld()).toBe(false);

    setDocumentHidden(false);
    document.dispatchEvent(new Event('visibilitychange'));
    await Promise.resolve();
    await Promise.resolve();
    expect(request).toHaveBeenCalledTimes(2);
    expect(ctrl.isHeld()).toBe(true);

    // External release transitions cleanly
    sentinels[1].fireRelease();
    expect(ctrl.isHeld()).toBe(false);
    expect(ctrl.getStatus()).toBe('released');

    await ctrl.dispose();
    expect(statuses.includes('held')).toBe(true);
    expect(statuses[statuses.length - 1]).toBe('released');
  });

  it('deduplicates concurrent acquire() calls and immediately releases stale in-flight sentinels', async () => {
    let resolveFirst!: (s: FakeSentinel) => void;
    let resolveSecond!: (s: FakeSentinel) => void;
    let callIdx = 0;
    const request = vi.fn(() => {
      callIdx++;
      return new Promise<FakeSentinel>((resolve) => {
        if (callIdx === 1) resolveFirst = resolve;
        else resolveSecond = resolve;
      });
    });
    Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request } });

    const ctrl = new WakeLockController();
    await ctrl.setEnabled(true);
    // Start two concurrent acquires via active=true + acquire()
    const p1 = ctrl.setActive(true);
    const p2 = ctrl.acquire();
    expect(request).toHaveBeenCalledTimes(1);

    // Cancel & re-acquire before #1 resolves
    await ctrl.release();
    const p3 = ctrl.acquire();
    expect(request).toHaveBeenCalledTimes(2);

    const s1 = createFakeSentinel();
    const s2 = createFakeSentinel();
    resolveFirst(s1);
    await Promise.all([p1, p2]);
    expect(s1.release).toHaveBeenCalledTimes(1);
    expect(ctrl.isHeld()).toBe(false);

    resolveSecond(s2);
    expect(await p3).toBe(true);
    expect(ctrl.isHeld()).toBe(true);
    expect(s2.release).toHaveBeenCalledTimes(0);

    // Stale s1 release event must not clobber held s2
    s1.fireRelease();
    expect(ctrl.isHeld()).toBe(true);

    await ctrl.dispose();
    expect(s2.release).toHaveBeenCalledTimes(1);
  });
});
