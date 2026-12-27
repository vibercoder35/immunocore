import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  HAPTIC_PATTERNS,
  HapticsController,
  isHapticsSupported,
  type HapticCue,
} from '../../src/platform/haptics';

describe('HapticsController (#8)', () => {
  const origVibrate = Object.getOwnPropertyDescriptor(navigator, 'vibrate');

  afterEach(() => {
    vi.restoreAllMocks();
    if (origVibrate) {
      Object.defineProperty(navigator, 'vibrate', origVibrate);
    } else {
      delete (navigator as unknown as Record<string, unknown>).vibrate;
    }
  });

  it('degrades cleanly when navigator.vibrate is absent', () => {
    delete (navigator as unknown as Record<string, unknown>).vibrate;
    expect(isHapticsSupported()).toBe(false);
    const ctrl = new HapticsController(true);
    expect(ctrl.isSupported()).toBe(false);
    expect(ctrl.tap()).toBe(false);
    expect(ctrl.mitosis()).toBe(false);
  });

  it('fires frozen cue patterns, clones arrays, respects toggle, and blocks prototype keys', () => {
    const vibrate = vi.fn((pattern: VibratePattern) => {
      if (Array.isArray(pattern)) pattern[0] = 9999; // attempt mutation
      return true;
    });
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: vibrate });

    expect(isHapticsSupported()).toBe(true);
    expect(Object.isFrozen(HAPTIC_PATTERNS)).toBe(true);
    expect(Object.isFrozen(HAPTIC_PATTERNS.draft)).toBe(true);

    const ctrl = new HapticsController(true);
    const cues: HapticCue[] = ['tap', 'upgrade', 'draft', 'bossAlert', 'bossPhase', 'mitosis', 'breach'];
    for (const cue of cues) {
      expect(ctrl.trigger(cue)).toBe(true);
    }
    expect((HAPTIC_PATTERNS.draft as readonly number[])[0]).toBe(15);
    expect(vibrate).toHaveBeenCalledTimes(cues.length);

    expect(ctrl.trigger('toString' as HapticCue)).toBe(false);
    expect(ctrl.trigger('__proto__' as HapticCue)).toBe(false);
    expect(ctrl.trigger('constructor' as HapticCue)).toBe(false);
    expect(vibrate).toHaveBeenCalledTimes(cues.length);

    ctrl.setEnabled(false);
    expect(ctrl.isEnabled()).toBe(false);
    expect(ctrl.tap()).toBe(false);
    expect(vibrate).toHaveBeenCalledTimes(cues.length);

    ctrl.setEnabled(true);
    expect(ctrl.bossPhase()).toBe(true);
  });

  it('catches throwing vibrate() implementations safely', () => {
    Object.defineProperty(navigator, 'vibrate', {
      configurable: true,
      value: () => {
        throw new Error('blocked');
      },
    });
    const ctrl = new HapticsController(true);
    expect(ctrl.upgrade()).toBe(false);
  });
});
