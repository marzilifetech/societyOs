/**
 * Semantic names — what a component actually references.
 *
 * A component never names a ramp stop. It names a role, because the role is
 * what dark mode and the senior scale re-point. `bg-primary` keeps working when
 * the brand moves; `bg-primary-500` has to be found and edited.
 *
 * Values are hex here and are converted to HSL triplets by the generator, for
 * the reason in color.ts.
 */

import { PLATFORM, PRIMARY, ROSE, WARM, neutral, primary, secondary, status } from './brand';
import { hexToHsl, hslToHex, mix } from './color';

export type SemanticPalette = Record<string, string>;

/**
 * The light palette: the website's warm canvas with white cards.
 *
 * Surface hierarchy, back to front: `background` (ivory canvas) → `band` /
 * `band-subtle` (cream / parchment section bands) → `card` (white). `muted`
 * (sand) fills chips, skeletons and inactive controls.
 *
 * Two border roles, on purpose:
 *   - `card-border`, `border`: decorative. Maroon at 10% over white, as the
 *     website draws its cards. Never the only thing marking a control's edge.
 *   - `border-strong` (= `input`): the edge of a control. 3:1 on every surface,
 *     because someone with low contrast sensitivity has to find the field.
 *
 * `link` and `ring` are the brand maroon; teal is a fill, never text on light
 * (≈2.4:1 on white) — teal text uses `secondary-ink`.
 */
export const light: SemanticPalette = {
  background: WARM.ivory,
  foreground: neutral[900],
  border: neutral[200],
  'border-strong': neutral[500],

  card: '#FFFFFF',
  'card-foreground': neutral[900],
  'card-border': mix(primary[500], '#FFFFFF', 0.1),

  band: WARM.cream,
  'band-foreground': neutral[900],
  'band-subtle': WARM.parchment,

  popover: '#FFFFFF',
  'popover-foreground': neutral[900],
  'popover-border': mix(primary[500], '#FFFFFF', 0.1),

  primary: primary[500],
  'primary-foreground': '#FFFFFF',
  /** Headings and text on a maroon band (the website's cream-on-maroon). */
  'primary-band-foreground': WARM.cream,
  /**
   * Maroon as TEXT or an icon on a surface: an outline button's label, a
   * tagline, the current page in a nav. `primary` is a FILL — in dark mode it
   * is lifted to carry a white label and sits near 3:1 on the canvas, too low
   * for words. This is the brand maroon in light and lifts in dark.
   */
  'primary-ink': primary[500],
  emphasis: ROSE,
  'emphasis-foreground': '#FFFFFF',
  link: primary[500],
  'link-hover': ROSE,

  secondary: secondary[500],
  'secondary-foreground': neutral[900],
  'secondary-ink': secondary[800],
  accent: secondary[500],
  'accent-foreground': neutral[900],
  platform: PLATFORM,
  'platform-foreground': '#FFFFFF',

  muted: WARM.sand,
  'muted-foreground': neutral[600],
  skeleton: WARM.sand,

  destructive: status.danger,
  'destructive-foreground': '#FFFFFF',
  success: status.success,
  'success-foreground': '#FFFFFF',
  warning: status.warning,
  'warning-foreground': '#000000',
  info: status.info,
  'info-foreground': '#FFFFFF',

  input: neutral[500],
  ring: primary[500],
  /** Behind sheets and dialogs; used with opacity (`bg-scrim/50`). */
  scrim: neutral[900],
};

/**
 * Senior mode: the same surfaces, with stronger secondary text and borders.
 * This replaces the alpha tweaks compat.ts applied to the old key shape.
 */
export const lightSenior: SemanticPalette = {
  ...light,
  'muted-foreground': neutral[700],
  border: neutral[300],
  'border-strong': neutral[600],
  input: neutral[600],
  'card-border': mix(primary[500], '#FFFFFF', 0.16),
  'popover-border': mix(primary[500], '#FFFFFF', 0.16),
};

/**
 * The dark-mode primary FILL. It has to clear 3:1 against the near-black
 * canvas (to read as a button at all) AND keep a white label at 4.5:1, which
 * leaves a narrow lightness band; 45% lightness at the brand hue sits in it.
 */
const DARK_PRIMARY_FILL = hslToHex({ h: hexToHsl(PRIMARY).h, s: 70, l: 45 });

/**
 * Dark: a warm near-black canvas. The brand maroon (#67003D) measured about
 * 1.6:1 on black, so the primary fill lifts (DARK_PRIMARY_FILL) and links and
 * the focus ring move to primary-300.
 */
export const dark: SemanticPalette = {
  ...light,
  background: neutral[900],
  foreground: neutral[50],
  border: neutral[700],
  'border-strong': neutral[400],

  card: neutral[800],
  'card-foreground': neutral[50],
  'card-border': neutral[700],

  band: neutral[800],
  'band-foreground': neutral[50],
  'band-subtle': mix(neutral[800], neutral[900], 0.5),

  popover: neutral[800],
  'popover-foreground': neutral[50],
  'popover-border': neutral[700],

  primary: DARK_PRIMARY_FILL,
  'primary-foreground': '#FFFFFF',
  'primary-ink': primary[300],
  // Cream measures 4.44:1 on the lifted fill; white clears 4.5.
  'primary-band-foreground': '#FFFFFF',
  emphasis: primary[300],
  'emphasis-foreground': neutral[900],
  link: primary[300],
  'link-hover': primary[200],

  'secondary-foreground': neutral[900],
  'secondary-ink': secondary[300],
  'accent-foreground': neutral[900],
  platform: '#FFFFFF',
  'platform-foreground': '#000000',

  muted: mix(neutral[700], neutral[800], 0.5),
  'muted-foreground': neutral[300],
  skeleton: neutral[700],

  input: neutral[400],
  ring: primary[300],
  scrim: '#000000',
};

export const darkSenior: SemanticPalette = {
  ...dark,
  'muted-foreground': neutral[200],
  border: neutral[600],
  'border-strong': neutral[300],
  input: neutral[300],
};

/** Scheme × scale. `TokensProvider` picks one at runtime. */
export const palettes = { light, lightSenior, dark, darkSenior } as const;

/**
 * Status tones. ONE map, keyed by DOMAIN STATUS rather than by colour, so a
 * call site says `tone="pending"` and never `tone="blue"`.
 *
 * This replaces four unrelated palettes for the same statuses:
 * staff-app/src/lib/status-theme.ts, resident-app's `rd` kit, and two inline
 * maps. Moving to @marzi/ui-core in Phase 2.
 */
export type Tone = 'info' | 'progress' | 'success' | 'warning' | 'danger' | 'neutral';

export type ToneColors = { surface: string; ink: string; border: string };

export const tonesLight: Record<Tone, ToneColors> = {
  info: { surface: '#E8F0FE', ink: '#1D4ED8', border: '#C3D9FD' },
  progress: { surface: '#FBF1D9', ink: '#8A5A00', border: '#F2DEAC' },
  // #15803D (Tailwind green-700, and what both apps use today) measures
  // 4.43:1 on this surface — under AA's 4.5 for body text. The contrast test
  // caught it. Darkened one step to 5.75:1; the chip reads the same and the
  // label is now legible to a reader with reduced contrast sensitivity.
  success: { surface: '#E7F4EC', ink: '#146C34', border: '#C6E5D2' },
  warning: { surface: '#FEF3C7', ink: '#92400E', border: '#FCE1A2' },
  danger: { surface: '#FCE9EE', ink: '#B91C1C', border: '#F7CBD5' },
  neutral: { surface: '#F2F2F3', ink: '#525252', border: '#E0E0E2' },
};

export const tonesDark: Record<Tone, ToneColors> = {
  info: { surface: '#13233D', ink: '#93B4FD', border: '#1E3A66' },
  progress: { surface: '#302409', ink: '#F5C86B', border: '#4A3810' },
  success: { surface: '#10281A', ink: '#7CD6A0', border: '#1B4229' },
  warning: { surface: '#2E2208', ink: '#F6C96B', border: '#4A370F' },
  danger: { surface: '#2E1114', ink: '#F49A9A', border: '#4A1C20' },
  neutral: { surface: '#1C1C1E', ink: '#A3A3A3', border: '#2E2E30' },
};

/**
 * Hover and press overlays, applied through an `::after` layer on web and an
 * overlay view on native.
 *
 * Why an overlay rather than a second background colour per state: an element's
 * own background is never recomputed, so a card with a tint, an image or a
 * gradient behind it elevates correctly without each case needing its own
 * hover colour. Carried over from the public site's `--elevate-1`/`--elevate-2`.
 */
export const elevation = {
  light: { 1: 'rgba(0,0,0,0.03)', 2: 'rgba(0,0,0,0.08)' },
  dark: { 1: 'rgba(255,255,255,0.04)', 2: 'rgba(255,255,255,0.09)' },
} as const;

/**
 * Lightness delta used to derive a solid button's border from its own fill:
 *
 *   hsl(from hsl(var(--primary)) h s calc(l + var(--opaque-button-border-intensity)) / alpha)
 *
 * One number gives every solid button a correctly-toned border in both themes
 * without a second colour being defined anywhere. Negative in light (the border
 * is darker than the fill), positive in dark.
 */
export const opaqueButtonBorderIntensity = { light: -8, dark: 9 } as const;
