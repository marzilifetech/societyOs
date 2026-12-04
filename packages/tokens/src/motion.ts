/**
 * The motion charter.
 *
 * Taken in spirit from marzi-web-next/lib/motion.ts, for the same reason it
 * exists there: this audience is 50+, and large or fast movement is what
 * triggers motion sickness. Every number here is small on purpose.
 *
 * The rules, in full, are in docs/guidelines/DESIGN-SYSTEM.md §7. The two that
 * matter most: nothing animates for longer than 0.7s, and every keyframe has a
 * `prefers-reduced-motion` escape that jumps to the END state rather than
 * playing a shortened animation.
 */

/** Ease-out with a long, gentle settle. No overshoot, no bounce, no spring. */
export const EASE_OUT: readonly [number, number, number, number] = [0.22, 1, 0.36, 1];

/** The same curve as a CSS value. */
export const EASE_OUT_CSS = 'cubic-bezier(0.22, 1, 0.36, 1)';

/** Seconds. */
export const duration = {
  instant: 0.12,
  fast: 0.2,
  base: 0.3,
  reveal: 0.5,
  /** The ceiling. Nothing should exceed this. */
  max: 0.7,
} as const;

/** Milliseconds, for React Native's Animated API. */
export const durationMs = {
  instant: 120,
  fast: 200,
  base: 300,
  reveal: 500,
  max: 700,
} as const;

/**
 * Pixels a revealed block rises while it fades in. The single most important
 * number in this file: travel is what triggers motion sickness, not duration.
 */
export const REVEAL_DISTANCE = 20;

/** Seconds between siblings revealed as a group, so a row reads as one gesture. */
export const REVEAL_STAGGER = 0.08;

/**
 * Interaction presets (v2). Press feedback is a slight shrink, never a bounce;
 * the website's hover scale (1.03) is softened for this audience. Sheets enter
 * a little slower than they leave, so arriving content can be followed.
 */
export const motionPresets = {
  pressScale: 0.98,
  hoverScaleWeb: 1.02,
  /** "Explore →" chevron nudge on hover/press. */
  chevronNudgePx: 4,
  durationMs: {
    press: 120,
    sheetEnter: 300,
    sheetExit: 200,
    toast: 200,
  },
} as const;
