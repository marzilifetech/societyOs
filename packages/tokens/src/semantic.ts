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

import { PLATFORM, primary, secondary, status } from './brand';

export type SemanticPalette = Record<string, string>;

export const light: SemanticPalette = {
  background: '#FFFFFF',
  foreground: '#000000',
  border: '#D9D9D9',

  card: '#FAFAFA',
  'card-foreground': '#000000',
  'card-border': '#E6E6E6',

  popover: '#FFFFFF',
  'popover-foreground': '#000000',
  'popover-border': '#E6E6E6',

  primary: primary[500],
  'primary-foreground': '#FFFFFF',
  secondary: secondary[500],
  'secondary-foreground': '#000000',
  accent: secondary[500],
  'accent-foreground': '#000000',
  platform: PLATFORM,
  'platform-foreground': '#FFFFFF',

  muted: '#E6E6E6',
  'muted-foreground': '#666666',

  destructive: status.danger,
  'destructive-foreground': '#FFFFFF',
  success: status.success,
  'success-foreground': '#FFFFFF',
  warning: status.warning,
  'warning-foreground': '#000000',
  info: status.info,
  'info-foreground': '#FFFFFF',

  input: '#D9D9D9',
  ring: primary[500],
};

export const dark: SemanticPalette = {
  ...light,
  background: '#000000',
  foreground: '#FFFFFF',
  border: '#333333',

  card: '#141414',
  'card-foreground': '#FFFFFF',
  'card-border': '#262626',

  popover: '#141414',
  'popover-foreground': '#FFFFFF',
  'popover-border': '#2E2E2E',

  platform: '#FFFFFF',
  'platform-foreground': '#000000',

  muted: '#262626',
  'muted-foreground': '#999999',

  input: '#404040',
};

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
