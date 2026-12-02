/**
 * Typography, and the two scales.
 *
 * The audience is mostly 50+. Senior mode is bigger text and higher contrast —
 * but only MODESTLY bigger, because a title that wraps to three lines is worse
 * for a slow reader than a slightly smaller one. ~15–20% is the band that keeps
 * titles on one line at phone width.
 */

export const families = {
  /** Headings. Brandbook V4; wide apertures read well at distance. */
  heading: 'Montserrat',
  /** Body. Tall x-height, which is what matters at 16px for an older reader. */
  body: 'Lato',
  /** Display, on the 2026 redesign screens only. */
  display: 'Playfair Display',
  /** admin-web's UI face — dense data tables, loaded via next/font. */
  ui: 'Plus Jakarta Sans',
} as const;

/** The React Native font files, as @expo-google-fonts names them. */
export const nativeFontFamilies = {
  montserratRegular: 'Montserrat_400Regular',
  montserratMedium: 'Montserrat_500Medium',
  montserratSemiBold: 'Montserrat_600SemiBold',
  montserratBold: 'Montserrat_700Bold',
  latoRegular: 'Lato_400Regular',
  latoBold: 'Lato_700Bold',
  playfairMedium: 'PlayfairDisplay_500Medium',
  playfairSemiBold: 'PlayfairDisplay_600SemiBold',
  playfairBold: 'PlayfairDisplay_700Bold',
} as const;

export const weights = {
  regular: '400',
  medium: '500',
  semibold: '600',
  bold: '700',
} as const;

export type FontScale = {
  fontXs: number;
  fontSm: number;
  fontBase: number;
  fontLg: number;
  fontXl: number;
  font2xl: number;
  font3xl: number;
  font4xl: number;
  lineHeightTight: number;
  lineHeightBase: number;
  lineHeightRelaxed: number;
};

export const defaultFontScale: FontScale = {
  fontXs: 12,
  fontSm: 14,
  fontBase: 16,
  fontLg: 18,
  fontXl: 20,
  font2xl: 22,
  font3xl: 26,
  font4xl: 32,
  lineHeightTight: 1.2,
  lineHeightBase: 1.4,
  lineHeightRelaxed: 1.6,
};

export const seniorFontScale: FontScale = {
  fontXs: 13,
  fontSm: 15,
  fontBase: 17,
  fontLg: 19,
  fontXl: 22,
  font2xl: 24,
  font3xl: 28,
  font4xl: 34,
  lineHeightTight: 1.25,
  lineHeightBase: 1.45,
  lineHeightRelaxed: 1.6,
};

/**
 * Web font-size steps, in rem. `base` is 1rem = 16px, and inputs on mobile web
 * must not go below it: anything under 16px makes iOS Safari zoom the viewport
 * on focus, which strands the user mid-form.
 */
export const webFontSize = {
  xs: '0.75rem',
  sm: '0.875rem',
  base: '1rem',
  lg: '1.125rem',
  xl: '1.25rem',
  '2xl': '1.375rem',
  '3xl': '1.625rem',
  '4xl': '2rem',
} as const;
