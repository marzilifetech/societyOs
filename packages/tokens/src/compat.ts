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
import { light, lightSenior, type SemanticPalette } from './semantic';
import { defaultSpaceScale, radius, seniorSpaceScale } from './space';
import { defaultFontScale, nativeFontClasses, seniorFontScale, weights } from './typography';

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

type Scale = {
  fonts: typeof defaultFontScale;
  space: typeof defaultSpaceScale;
  /** light or lightSenior: senior mode raises secondary text and borders too. */
  palette: SemanticPalette;
  disabledTextAlpha: number;
  glowAlpha: number;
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

    // Design system v2 — the colour switch. Each key reads a palette role, so
    // every screen still on useTheme() wears the website's look: ivory
    // canvas, white cards with warm hairlines, warm ink.
    bgPrimary: s.palette.background,
    bgCard: s.palette.card,
    bgCardHover: s.palette['band-subtle'],
    bgCardStrong: s.palette.muted,
    borderSubtle: s.palette['card-border'],
    borderDefault: s.palette.border,
    textPrimary: s.palette.foreground,
    // Both were black at 70% / 45%; 45% failed WCAG AA on white (3.4:1).
    textSecondary: s.palette['muted-foreground'],
    textMuted: s.palette['muted-foreground'],
    textDisabled: alpha(s.palette.foreground, s.disabledTextAlpha),
    accentPrimary: s.palette.primary,
    accentSecondary: s.palette.secondary,
    accentEmergency: s.palette.destructive,
    accentSuccess: s.palette.success,
    accentWarning: s.palette.warning,
    glowPrimary: alpha(s.palette.primary, s.glowAlpha),
    glowEmergency: alpha(s.palette.destructive, s.glowAlpha + 0.1),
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
  palette: light,
  disabledTextAlpha: 0.35,
  glowAlpha: 0.3,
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
  palette: lightSenior,
  disabledTextAlpha: 0.45,
  glowAlpha: 0.4,
});

/** The ramps and status colours, in the shape `colors` consumers expect. */
export const colors = {
  primary,
  secondary,
  accent: secondary,
  // Literal white and black — staff's `colors.white` is a text and icon colour
  // on dark fills, not the canvas.
  white: '#FFFFFF',
  black: '#000000',
  success: status.success,
  warning: status.warning,
  error: status.danger,
  info: status.info,
  sos: status.danger,
};

/** The React Native font stack, in the shape a Tailwind config wants. */
export const tailwindFontFamily = Object.fromEntries(
  Object.entries(nativeFontClasses).map(([cls, family]) => [cls, [family]]),
) as { [K in keyof typeof nativeFontClasses]: [(typeof nativeFontClasses)[K]] };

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
