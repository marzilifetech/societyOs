/**
 * The brand. Two hexes, and everything else derived from them.
 *
 * Source: the public website (`marzi-web-next`, Oct 2026 refresh), which is the
 * most current expression of the brand. It supersedes Brandbook V4's Burgundy
 * Plum #821A52 / Aqua Green #49CDAD, and it supersedes the indigo #3B3FBF in
 * docs/design-prompt.md, which is two generations old.
 *
 * See docs/guidelines/DESIGN-SYSTEM.md §2.
 */

import { hslToHex, hexToHsl } from './color';

/** Deep Maroon. The brand action. */
export const PRIMARY = '#67003D';
/** Teal. The supporting action, and the accent. Never text on a light surface. */
export const SECONDARY = '#51B7A2';
/** Rose. The website's hover/press tint and promo accent (`--color-marzi-rose`). */
export const ROSE = '#A31C50';

/**
 * The website's warm surfaces (marzi-web-next globals.css, Oct 2026 home
 * redesign): an ivory canvas, cream and parchment section bands, sand for
 * muted fills. Cards stay white on top of them.
 */
export const WARM = {
  ivory: '#FEF9F1',
  cream: '#F4E7CD',
  parchment: '#F9F2E4',
  sand: '#F2E7DA',
} as const;

export type Ramp = Record<50 | 100 | 200 | 300 | 400 | 500 | 600 | 700 | 800 | 900, string>;

/**
 * Ramp shape, as (saturation, lightness) pairs along a fixed hue.
 *
 * The `500` stop is the brand colour itself, which for the primary is DARK —
 * 20% lightness. So 600–900 are pressed states and text-on-light, while 50–400
 * are surfaces and tints. That is unusual for a ramp and it is deliberate:
 * renumbering so that `500` meant "mid-lightness" would mean every existing
 * `primary-500` call site silently changed colour.
 *
 * Saturation falls as lightness rises. At 100% saturation a light maroon reads
 * as hot pink, which is not this brand.
 */
const RAMP_SHAPE = {
  primary: {
    50: [30, 96],
    100: [40, 90],
    200: [45, 79],
    300: [52, 66],
    400: [70, 42],
    500: null, // the brand hex itself, used verbatim
    600: [100, 17],
    700: [100, 14],
    800: [100, 10],
    900: [100, 7],
  },
  /**
   * Warm greys: the maroon hue at 6–12% saturation, so text and dividers sit
   * naturally on ivory and cream instead of reading as cold blue-grey.
   */
  neutral: {
    50: [12, 97],
    100: [10, 93],
    200: [9, 86],
    300: [8, 74],
    400: [7, 58],
    500: [6, 44],
    600: [7, 34],
    700: [8, 26],
    800: [10, 17],
    900: [12, 10],
  },
  secondary: {
    50: [45, 95],
    100: [44, 88],
    200: [42, 78],
    300: [41, 68],
    400: [41, 60],
    500: null,
    600: [43, 42],
    700: [44, 33],
    800: [44, 24],
    900: [43, 16],
  },
} as const;

function buildRamp(hex: string, shape: Record<string, readonly [number, number] | null>): Ramp {
  const { h } = hexToHsl(hex);
  const out: Record<string, string> = {};
  for (const [stop, pair] of Object.entries(shape)) {
    out[stop] = pair === null ? hex : hslToHex({ h, s: pair[0], l: pair[1] });
  }
  return out as unknown as Ramp;
}

export const primary: Ramp = buildRamp(PRIMARY, RAMP_SHAPE.primary);
export const secondary: Ramp = buildRamp(SECONDARY, RAMP_SHAPE.secondary);
export const neutral: Ramp = buildRamp(PRIMARY, RAMP_SHAPE.neutral);

/**
 * Status colours.
 *
 * `danger` has exactly ONE value. resident-app alone currently carries three
 * (#C42847, #dc2626, #B91C1C) and staff-app maps both REJECTED and DISPUTED to
 * Tailwind red-100/red-700. This is the one.
 */
export const status = {
  success: '#16A34A',
  warning: '#D97706',
  danger: '#DC2626',
  info: '#2563EB',
} as const;

/**
 * Platform black. admin-web's primary CTA, and not a mistake: its own comment
 * reads "Platform-level black: signals gravity vs. magenta brand actions."
 * Maroon marks brand actions in the admin console; black marks platform
 * actions like "Delete society". The library models it as `tone="platform"`.
 */
export const PLATFORM = '#0A0A0A';

/**
 * The brand gradient, light → dark, for full-bleed headers.
 *
 * Derived rather than picked. The pre-rebrand gradient was
 * `['#9B2765', '#821A52', '#6E0043']` — hardcoded in
 * apps/resident-app/app/(auth)/society-select.tsx, the first screen every
 * resident sees. Its three stops sat at +7.4, 0 and -9 lightness around the
 * old brand, so these sit at the same offsets around the new one. The header
 * keeps its depth and its shape; only the hue moves.
 *
 * Exported as a token because a gradient hardcoded in a screen is three more
 * literals that the next rebrand has to find.
 */
export const brandGradient: readonly [string, string, string] = [
  hslToHex({ h: hexToHsl(PRIMARY).h, s: hexToHsl(PRIMARY).s, l: hexToHsl(PRIMARY).l + 7.4 }),
  PRIMARY,
  hslToHex({ h: hexToHsl(PRIMARY).h, s: hexToHsl(PRIMARY).s, l: hexToHsl(PRIMARY).l - 9 }),
] as const;
