/**
 * Guarded mobile Vibration API wrapper (Node / happy-dom safe) with frozen patterns
 * and optional user toggle.
 */

export type HapticCue =
  | 'tap'
  | 'upgrade'
  | 'draft'
  | 'bossAlert'
  | 'bossPhase'
  | 'mitosis'
  | 'breach';

export const HAPTIC_PATTERNS: Readonly<Record<HapticCue, number | readonly number[]>> = Object.freeze({
  tap: 8,
  upgrade: 14,
  draft: Object.freeze([15, 35, 22]),
  bossAlert: Object.freeze([35, 45, 55]),
  bossPhase: Object.freeze([25, 30, 40, 30, 25]),
  mitosis: Object.freeze([30, 40, 50, 40, 70]),
  breach: Object.freeze([60, 45, 90]),
});

interface MaybeVibrateNavigator {
  vibrate?: (pattern: VibratePattern) => boolean;
}

function getVibrateFn(): ((pattern: VibratePattern) => boolean) | null {
  try {
    if (typeof navigator === 'undefined' || navigator === null) return null;
    const maybeNav = navigator as unknown as MaybeVibrateNavigator;
    return typeof maybeNav.vibrate === 'function' ? maybeNav.vibrate.bind(navigator) : null;
  } catch {
    return null;
  }
}

export function isHapticsSupported(): boolean {
  return getVibrateFn() !== null;
}

export class HapticsController {
  private enabled: boolean;

  constructor(enabled = true) {
    this.enabled = Boolean(enabled);
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = Boolean(enabled);
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public isSupported(): boolean {
    return isHapticsSupported();
  }

  public trigger(cue: HapticCue): boolean {
    if (!this.enabled) return false;
    if (!Object.prototype.hasOwnProperty.call(HAPTIC_PATTERNS, cue)) return false;
    const vibrate = getVibrateFn();
    if (!vibrate) return false;

    const pattern = HAPTIC_PATTERNS[cue];
    const payload: VibratePattern = typeof pattern === 'number' ? pattern : [...pattern];
    try {
      return Boolean(vibrate(payload));
    } catch {
      return false;
    }
  }

  public tap(): boolean {
    return this.trigger('tap');
  }

  public upgrade(): boolean {
    return this.trigger('upgrade');
  }

  public draft(): boolean {
    return this.trigger('draft');
  }

  public bossAlert(): boolean {
    return this.trigger('bossAlert');
  }

  public bossPhase(): boolean {
    return this.trigger('bossPhase');
  }

  public mitosis(): boolean {
    return this.trigger('mitosis');
  }

  public breach(): boolean {
    return this.trigger('breach');
  }
}
