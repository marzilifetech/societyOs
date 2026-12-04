import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

/** Last OS answer, shared by every component; null until asked. */
let cached: boolean | null = null;

/**
 * True when the reader asked the OS to reduce motion ("Remove animations" on
 * Android, "Reduce Motion" on iOS). Decorative animation must stop then.
 *
 * Until the OS has answered this returns TRUE: a component starts still and
 * begins moving once motion is confirmed fine, rather than starting to move
 * and snapping still — the movement is what the setting exists to prevent.
 */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(cached ?? true);
  useEffect(() => {
    let mounted = true;
    const update = (value: boolean) => {
      cached = value;
      if (mounted) setReduced(value);
    };
    AccessibilityInfo.isReduceMotionEnabled()
      .then(update)
      // Unknown stays "reduced": no motion is the safe failure.
      .catch(() => update(true));
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', update);
    return () => {
      mounted = false;
      sub.remove();
    };
  }, []);
  return reduced;
}

/** Test seam: forget the cached OS answer. Not exported from the package. */
export function resetReducedMotionCacheForTests(): void {
  cached = null;
}
