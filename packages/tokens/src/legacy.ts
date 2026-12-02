/**
 * THE FROZEN BRANDBOOK-V4 SURFACE. Do not add to this file.
 *
 * Every value here is a byte-exact copy of what `packages/theme` exported
 * before `@marzi/tokens` existed — burgundy #821A52, aqua #49CDAD, the
 * `defaultTokens`/`seniorTokens` pair, and the `semantic` block that lived only
 * in the hand-maintained `packages/theme/tailwind.js` mirror and never in its
 * TypeScript source.
 *
 * WHY IT EXISTS, AND WHY IT IS NOT JUST DELETED
 *
 * The canonical brand is now #67003D / #51B7A2 (see brand.ts). Rewiring
 * `packages/theme` straight to those values would be a VISUAL change to two
 * shipped apps, and #821A52 appears 9 times inside resident-app's committed
 * snapshots — so it would also break the visual contract that makes the Phase 2
 * UI migration safe on an app in active App Store review.
 *
 * So `packages/theme` re-exports THIS, byte-for-byte, and nothing moves. The
 * brand migration then happens per screen in Phase 2, behind those snapshots,
 * swapping `@marzi/tokens/legacy` for `@marzi/tokens` one directory at a time.
 * Additive before subtractive.
 *
 * This file is deleted when the last call site is migrated. Its size going down
 * is the progress metric.
 */

export const legacyColors = {
  primary: {
    50: '#FBEEF5',
    100: '#F4D2E4',
    200: '#E6A5C8',
    300: '#D578AC',
    400: '#B84A87',
    500: '#821A52',
    600: '#6E1546',
    700: '#591038',
    800: '#420A29',
    900: '#26051A',
  },
  secondary: {
    50: '#E8FBF5',
    100: '#CFF6EA',
    200: '#A6EDD6',
    300: '#7CE3C2',
    400: '#5AD8B5',
    500: '#49CDAD',
    600: '#34A98D',
    700: '#28856E',
    800: '#1B5E4E',
    900: '#0F3A30',
  },
  accent: {
    50: '#E8FBF5',
    100: '#CFF6EA',
    200: '#A6EDD6',
    300: '#7CE3C2',
    400: '#5AD8B5',
    500: '#49CDAD',
    600: '#34A98D',
    700: '#28856E',
    800: '#1B5E4E',
    900: '#0F3A30',
  },
  white: '#FFFFFF',
  black: '#000000',
  success: '#16a34a',
  warning: '#d97706',
  error: '#dc2626',
  info: '#2563eb',
  sos: '#dc2626',
};

/**
 * Redesign soft tones, mirroring resident-app's `rd` palette. These existed
 * ONLY in packages/theme/tailwind.js — the CommonJS mirror whose own header
 * said "Keep in sync with packages/theme/src/…" and which had drifted away from
 * it. Preserved here so deleting that mirror changes nothing.
 */
export const legacySemantic = {
  surface: '#FFFFFF',
  'surface-muted': '#F5F5F6',
  'surface-raised': '#FFFFFF',
  ink: '#141414',
  'ink-soft': '#F2F2F3',
  subtle: 'rgba(0,0,0,0.07)',
  'sos-soft': '#FCE9EE',
  'success-soft': '#E7F4EC',
  'success-ink': '#1F7A45',
  'warn-soft': '#FBF1D9',
  'warn-ink': '#9A6B00',
};

export const legacyFontFamilies = {
  montserratRegular: 'Montserrat_400Regular',
  montserratMedium: 'Montserrat_500Medium',
  montserratSemiBold: 'Montserrat_600SemiBold',
  montserratBold: 'Montserrat_700Bold',
  latoRegular: 'Lato_400Regular',
  latoBold: 'Lato_700Bold',
} as const;

export const legacyTailwindFontFamily = {
  sans: [legacyFontFamilies.latoRegular],
  medium: [legacyFontFamilies.latoRegular],
  semibold: [legacyFontFamilies.montserratSemiBold],
  bold: [legacyFontFamilies.montserratBold],
  heading: [legacyFontFamilies.montserratBold],
  body: [legacyFontFamilies.latoRegular],
};

export const legacySpacing = {
  xs: 4,
  sm: 8,
  md: 12,
  base: 16,
  lg: 20,
  xl: 24,
  '2xl': 28,
  '3xl': 32,
  '4xl': 40,
  '5xl': 48,
};

export const legacyRadius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  '2xl': 24,
  full: 9999,
};

export const legacyFontSize = {
  xs: 12,
  sm: 14,
  base: 16,
  lg: 18,
  xl: 20,
  '2xl': 24,
  '3xl': 30,
  '4xl': 36,
};

export const legacyDefaultTokens = {
  fontXs: 12,
  fontSm: 14,
  fontBase: 16,
  fontLg: 18,
  fontXl: 20,
  font2xl: 22,
  font3xl: 26,
  font4xl: 32,
  fontWeight: { regular: '400', medium: '500', semibold: '600', bold: '700' } as const,

  touchTarget: 48,
  touchTargetSm: 40,
  touchTargetLg: 56,

  cardPadding: 16,
  cardPaddingLg: 20,
  sectionGap: 16,
  screenPadding: 20,

  radiusSm: 8,
  radiusMd: 12,
  radiusLg: 16,
  radiusXl: 20,

  bgPrimary: '#FFFFFF',
  bgCard: '#F7F7F8',
  bgCardHover: '#F1F1F3',
  bgCardStrong: '#E8E8EC',
  borderSubtle: 'rgba(0,0,0,0.08)',
  borderDefault: 'rgba(0,0,0,0.12)',

  textPrimary: '#000000',
  textSecondary: 'rgba(0,0,0,0.70)',
  textMuted: 'rgba(0,0,0,0.45)',
  textDisabled: 'rgba(0,0,0,0.25)',

  accentPrimary: '#821A52',
  accentSecondary: '#49CDAD',
  accentEmergency: '#dc2626',
  accentSuccess: '#16a34a',
  accentWarning: '#d97706',

  glowPrimary: 'rgba(130,26,82,0.30)',
  glowEmergency: 'rgba(220,38,38,0.40)',

  lineHeightTight: 1.2,
  lineHeightBase: 1.4,
  lineHeightRelaxed: 1.6,
  lineHeight: 1.4,

  iconSm: 18,
  iconMd: 22,
  iconLg: 28,
  iconXl: 36,
};

export const legacySeniorTokens: typeof legacyDefaultTokens = {
  fontXs: 13,
  fontSm: 15,
  fontBase: 17,
  fontLg: 19,
  fontXl: 22,
  font2xl: 24,
  font3xl: 28,
  font4xl: 34,
  fontWeight: { regular: '400', medium: '500', semibold: '600', bold: '700' } as const,

  touchTarget: 56,
  touchTargetSm: 48,
  touchTargetLg: 64,

  cardPadding: 18,
  cardPaddingLg: 22,
  sectionGap: 18,
  screenPadding: 20,

  radiusSm: 8,
  radiusMd: 12,
  radiusLg: 16,
  radiusXl: 20,

  bgPrimary: '#FFFFFF',
  bgCard: '#F4F4F6',
  bgCardHover: '#ECECEF',
  bgCardStrong: '#DDDDE3',
  borderSubtle: 'rgba(0,0,0,0.12)',
  borderDefault: 'rgba(0,0,0,0.18)',

  textPrimary: '#000000',
  textSecondary: 'rgba(0,0,0,0.80)',
  textMuted: 'rgba(0,0,0,0.55)',
  textDisabled: 'rgba(0,0,0,0.35)',

  accentPrimary: '#821A52',
  accentSecondary: '#49CDAD',
  accentEmergency: '#dc2626',
  accentSuccess: '#16a34a',
  accentWarning: '#d97706',

  glowPrimary: 'rgba(130,26,82,0.40)',
  glowEmergency: 'rgba(220,38,38,0.50)',

  lineHeightTight: 1.25,
  lineHeightBase: 1.45,
  lineHeightRelaxed: 1.6,
  lineHeight: 1.45,

  iconSm: 20,
  iconMd: 24,
  iconLg: 32,
  iconXl: 42,
};
