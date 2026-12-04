/**
 * The canonical brand, in the KEY SHAPE the apps already consume.
 *
 * resident-app reads ~40 token keys (`accentPrimary`, `bgCard`, `textPrimary`,
 * `glowPrimary`, `touchTarget`, `fontBase`, …) through
 * `@societyos/theme`'s `defaultTokens` / `seniorTokens`. That shape came from
 * Brandbook V4 (the frozen `legacy.ts` copy has since been deleted).
 *
 * This file is the same shape with the CANONICAL values — maroon #67003D, teal
 * #51B7A2, the contrast-tested semantic palette. So moving an app onto the new
 * design system is a one-line change in `packages/theme`, not an edit at every
 * call site, and every `t.accentPrimary` in the tree starts rendering the real
 * brand at once.
 *
 * It is a BRIDGE, not the destination. The destination is components reading
 * `semantic.ts` names (`primary`, `card-foreground`, `destructive`) through
 * `useTokens()`, where dark mode and the tone system come for free. This exists
 * because that migration is per-screen work behind the committed snapshots, and
 * the brand should not have to wait for all of it.
 *
 * What it does NOT reach: the 1,117 hex literals in resident-app and 294 in
 * staff-app that bypass tokens entirely. Those are the per-screen migration.
 */

import { PRIMARY, SECONDARY, primary, secondary, status } from './brand';
import { hexToHsl } from './color';
import { defaultSpaceScale, radius, seniorSpaceScale } from './space';
import { defaultFontScale, nativeFontFamilies, seniorFontScale, weights } from './typography';

/**
 * The pre-v2 canvas and ink, pinned. compat.ts is the bridge the apps' 56
 * `useTheme()` call sites and staff's `colors` import read; v2 moved the
 * semantic background to ivory and the foreground to warm near-black, and
 * reading those here would have repainted every screen before the apps are
 * migrated. The app-wiring step replaces compat; until then it does not move.
 * Pinned by compat.test.ts.
 */
const COMPAT_CANVAS = '#FFFFFF';
const COMPAT_INK = '#000000';

/**
 * `rgba()` from a hex, for the glow/shadow tokens that want transparency.
 *
 * The alpha is fixed to two decimals on purpose. `0.4` and `0.40` are the same
 * colour, and emitting the short form moved three committed snapshots that had
 * nothing to do with the brand change — noise in a diff that a reviewer has to
 * read carefully.
 */
function alpha(hex: string, a: number): string {
  const n = parseInt(hex.replace('#', ''), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a.toFixed(2)})`;
}

/** Same reasoning: black at a given opacity, two decimals. */
function ink(a: number): string {
  return `rgba(0,0,0,${a.toFixed(2)})`;
}

type Scale = {
  fonts: typeof defaultFontScale;
  space: typeof defaultSpaceScale;
  /** Senior mode raises contrast as well as size. */
  secondaryTextAlpha: number;
  mutedTextAlpha: number;
  disabledTextAlpha: number;
  borderSubtleAlpha: number;
  borderDefaultAlpha: number;
  glowAlpha: number;
  card: string;
  cardHover: string;
  cardStrong: string;
};

function build(s: Scale) {
  return {
    fontXs: s.fonts.fontXs,
    fontSm: s.fonts.fontSm,
    fontBase: s.fonts.fontBase,
    fontLg: s.fonts.fontLg,
    fontXl: s.fonts.fontXl,
    font2xl: s.fonts.font2xl,
    font3xl: s.fonts.font3xl,
    font4xl: s.fonts.font4xl,
    fontWeight: weights,

    touchTarget: s.space.touchTarget,
    touchTargetSm: s.space.touchTargetSm,
    touchTargetLg: s.space.touchTargetLg,

    cardPadding: s.space.cardPadding,
    cardPaddingLg: s.space.cardPaddingLg,
    sectionGap: s.space.sectionGap,
    screenPadding: s.space.screenPadding,

    radiusSm: radius.sm,
    radiusMd: radius.md,
    radiusLg: radius.lg,
    radiusXl: radius.xl,

    bgPrimary: COMPAT_CANVAS,
    bgCard: s.card,
    bgCardHover: s.cardHover,
    bgCardStrong: s.cardStrong,
    borderSubtle: ink(s.borderSubtleAlpha),
    borderDefault: ink(s.borderDefaultAlpha),

    textPrimary: COMPAT_INK,
    textSecondary: ink(s.secondaryTextAlpha),
    textMuted: ink(s.mutedTextAlpha),
    textDisabled: ink(s.disabledTextAlpha),

    // The canonical brand. This is the line that repaints the app.
    accentPrimary: PRIMARY,
    accentSecondary: SECONDARY,
    accentEmergency: status.danger,
    accentSuccess: status.success,
    accentWarning: status.warning,

    glowPrimary: alpha(PRIMARY, s.glowAlpha),
    glowEmergency: alpha(status.danger, s.glowAlpha + 0.1),

    lineHeightTight: s.fonts.lineHeightTight,
    lineHeightBase: s.fonts.lineHeightBase,
    lineHeightRelaxed: s.fonts.lineHeightRelaxed,
    lineHeight: s.fonts.lineHeightBase,

    iconSm: s.space.iconSm,
    iconMd: s.space.iconMd,
    iconLg: s.space.iconLg,
    iconXl: s.space.iconXl,
  };
}

export const defaultTokens = build({
  fonts: defaultFontScale,
  space: defaultSpaceScale,
  secondaryTextAlpha: 0.7,
  mutedTextAlpha: 0.45,
  disabledTextAlpha: 0.25,
  borderSubtleAlpha: 0.08,
  borderDefaultAlpha: 0.12,
  glowAlpha: 0.3,
  card: '#F7F7F8',
  cardHover: '#F1F1F3',
  cardStrong: '#E8E8EC',
});

export type AppTokens = typeof defaultTokens;

/**
 * Senior mode: bigger AND higher contrast. The alphas rise alongside the sizes
 * because reduced contrast sensitivity and reduced acuity travel together —
 * scaling type without darkening secondary text helps half the problem.
 */
export const seniorTokens: AppTokens = build({
  fonts: seniorFontScale,
  space: seniorSpaceScale,
  secondaryTextAlpha: 0.8,
  mutedTextAlpha: 0.55,
  disabledTextAlpha: 0.35,
  borderSubtleAlpha: 0.12,
  borderDefaultAlpha: 0.18,
  glowAlpha: 0.4,
  card: '#F4F4F6',
  cardHover: '#ECECEF',
  cardStrong: '#DDDDE3',
});

/** The ramps and status colours, in the shape `colors` consumers expect. */
export const colors = {
  primary,
  secondary,
  accent: secondary,
  white: COMPAT_CANVAS,
  black: COMPAT_INK,
  success: status.success,
  warning: status.warning,
  error: status.danger,
  info: status.info,
  sos: status.danger,
};

/** The React Native font stack, in the shape a Tailwind config wants. */
export const tailwindFontFamily = {
  sans: [nativeFontFamilies.latoRegular],
  medium: [nativeFontFamilies.latoRegular],
  semibold: [nativeFontFamilies.montserratSemiBold],
  bold: [nativeFontFamilies.montserratBold],
  heading: [nativeFontFamilies.montserratBold],
  body: [nativeFontFamilies.latoRegular],
  display: [nativeFontFamilies.playfairBold],
};

/** Numeric font sizes, as the apps' `fontSize` consumers expect. */
export const fontSize = {
  xs: defaultFontScale.fontXs,
  sm: defaultFontScale.fontSm,
  base: defaultFontScale.fontBase,
  lg: defaultFontScale.fontLg,
  xl: defaultFontScale.fontXl,
  '2xl': defaultFontScale.font2xl,
  '3xl': defaultFontScale.font3xl,
  '4xl': defaultFontScale.font4xl,
};

/** Proof the brand actually moved, for the test to assert against. */
export const BRAND_CHECK = {
  primary: PRIMARY,
  primaryHsl: hexToHsl(PRIMARY),
  secondary: SECONDARY,
} as const;
