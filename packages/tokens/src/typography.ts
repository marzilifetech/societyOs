/**
 * Typography, and the two scales.
 *
 * The audience is mostly 50+. Senior mode is bigger text and higher contrast —
 * but only MODESTLY bigger, because a title that wraps to three lines is worse
 * for a slow reader than a slightly smaller one. ~15–20% is the band that keeps
 * titles on one line at phone width.
 */

/**
 * One family for every role, as on the website (marzi-web-next sets
 * `--font-sans/serif/display` all to Bricolage Grotesque). The role names stay
 * so a future split is a one-line change here.
 */
const SANS = 'Bricolage Grotesque';
export const families = {
  sans: SANS,
  heading: SANS,
  body: SANS,
  display: SANS,
  /** admin-web too (it used Plus Jakarta Sans). */
  ui: SANS,
} as const;

/**
 * Bricolage files as @expo-google-fonts/bricolage-grotesque names them; these
 * are also the `fontFamily` names on both platforms. 200/300 exist but are not
 * used: thin strokes fail this audience. See docs/design-system-v2/spikes.md.
 */
export const BRICOLAGE = {
  regular: 'BricolageGrotesque_400Regular',
  medium: 'BricolageGrotesque_500Medium',
  semibold: 'BricolageGrotesque_600SemiBold',
  bold: 'BricolageGrotesque_700Bold',
  extrabold: 'BricolageGrotesque_800ExtraBold',
} as const;

/**
 * The Bricolage file for a weight. React Native cannot synthesise weights from
 * one family name reliably (Android double-bolds, iOS ignores), so each weight
 * is its own family. Weights below 400 map to Regular.
 */
export function fontForWeight(weight: number | string | undefined | null): string {
  let n = 400;
  if (weight === 'bold') n = 700;
  else if (weight != null && weight !== 'normal') n = Number(weight) || 400;
  if (n >= 750) return BRICOLAGE.extrabold;
  if (n >= 650) return BRICOLAGE.bold;
  if (n >= 550) return BRICOLAGE.semibold;
  if (n >= 450) return BRICOLAGE.medium;
  return BRICOLAGE.regular;
}

/**
 * The React Native face behind each NativeWind font class. In both apps
 * `font-bold`, `font-semibold` & co. set the FAMILY as well as the weight,
 * because React Native cannot synthesise a weight from one file — each weight
 * is its own family. All Bricolage since the DS v2 app wiring (the apps load
 * these five files at boot: @societyos/mobile-core BRAND_FONTS); 300 and below
 * map to Regular, because thin strokes fail this audience.
 */
export const nativeFontClasses = {
  sans: BRICOLAGE.regular,
  body: BRICOLAGE.regular,
  light: BRICOLAGE.regular,
  normal: BRICOLAGE.regular,
  medium: BRICOLAGE.medium,
  semibold: BRICOLAGE.semibold,
  bold: BRICOLAGE.bold,
  extrabold: BRICOLAGE.extrabold,
  heading: BRICOLAGE.bold,
  display: BRICOLAGE.extrabold,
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

type FontSizeKey = Exclude<keyof FontScale, `lineHeight${string}`>;

export interface TextRole {
  /** Size from the active scale (default or senior). */
  size: FontSizeKey;
  weight: 400 | 500 | 600 | 700 | 800;
  /** Multiplier of the size. Body is 1.5 (WCAG 1.4.12 spacing guidance). */
  lineHeight: number;
  letterSpacing?: number;
  /**
   * Cap on the OS font-size setting for this role. Body text may grow to 2×;
   * a display title capped lower stays on the screen instead of breaking the
   * layout. Never below 1.4: the OS setting is an accessibility need.
   */
  maxFontSizeMultiplier: number;
  /** Tabular figures, so amounts, times and OTP digits line up. */
  tabular?: boolean;
}

/** Text roles: a component names one of these, never a raw size or weight. */
export const textRoles = {
  display: {
    size: 'font4xl',
    weight: 800,
    lineHeight: 1.15,
    letterSpacing: -0.5,
    maxFontSizeMultiplier: 1.4,
  },
  title1: { size: 'font3xl', weight: 700, lineHeight: 1.2, maxFontSizeMultiplier: 1.4 },
  title2: { size: 'font2xl', weight: 700, lineHeight: 1.25, maxFontSizeMultiplier: 1.4 },
  title3: { size: 'fontXl', weight: 600, lineHeight: 1.3, maxFontSizeMultiplier: 1.6 },
  headline: { size: 'fontLg', weight: 600, lineHeight: 1.35, maxFontSizeMultiplier: 1.6 },
  body: { size: 'fontBase', weight: 400, lineHeight: 1.5, maxFontSizeMultiplier: 2 },
  bodyStrong: { size: 'fontBase', weight: 600, lineHeight: 1.5, maxFontSizeMultiplier: 2 },
  label: { size: 'fontBase', weight: 700, lineHeight: 1.3, maxFontSizeMultiplier: 1.6 },
  caption: { size: 'fontSm', weight: 400, lineHeight: 1.45, maxFontSizeMultiplier: 2 },
  overline: {
    size: 'fontXs',
    weight: 700,
    lineHeight: 1.3,
    letterSpacing: 0.8,
    maxFontSizeMultiplier: 1.6,
  },
  numeric: {
    size: 'fontBase',
    weight: 600,
    lineHeight: 1.4,
    maxFontSizeMultiplier: 1.6,
    tabular: true,
  },
} as const satisfies Record<string, TextRole>;

export type TextRoleName = keyof typeof textRoles;

/**
 * Bricolage has Latin, Latin-extended and ₹ but no Indic glyphs. For staff-app's
 * Indic languages the system face renders the whole string (no `fontFamily`),
 * with taller lines so matras are not clipped.
 */
export const scriptTypography = {
  hi: { family: undefined, lineHeightScale: 1.15 },
  mr: { family: undefined, lineHeightScale: 1.15 },
  kn: { family: undefined, lineHeightScale: 1.15 },
  ta: { family: undefined, lineHeightScale: 1.15 },
  te: { family: undefined, lineHeightScale: 1.15 },
} as const;
