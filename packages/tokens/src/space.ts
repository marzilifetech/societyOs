/**
 * Spacing, radius, touch targets and icon sizes — in both scales.
 *
 * Radii are IDENTICAL in both scales. Senior mode is bigger text and higher
 * contrast, not different shapes; changing geometry too would make the two
 * modes feel like two apps.
 */

export const spacing = {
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
} as const;

/**
 * 2026 redesign geometry — soft rounded surfaces matching the Figma RoundCard
 * language (cards 16, sheets and hero cards 20). `full` is a real capsule.
 */
export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  '2xl': 24,
  full: 9999,
} as const;

/**
 * Radius by ROLE (v2). A component names the role; the number lives here.
 * Cards are the website's rounded-2xl (16); sheets and panels 24; buttons and
 * badges are pills. The numeric keys above stay for existing call sites.
 */
export const radiusRoles = {
  control: 12,
  card: 16,
  media: 12,
  panel: 24,
  sheet: 24,
  badge: 9999,
  pill: 9999,
} as const;

export type SpaceScale = {
  /** Minimum tap area. Reduced dexterity is the reason this is not 44. */
  touchTargetSm: number;
  touchTarget: number;
  touchTargetLg: number;
  cardPadding: number;
  cardPaddingLg: number;
  sectionGap: number;
  screenPadding: number;
  iconSm: number;
  iconMd: number;
  iconLg: number;
  iconXl: number;
  /** Vertical padding of a full-width section band. */
  bandPaddingY: number;
  /** A tappable list row is never shorter than this. */
  listRowMinHeight: number;
  /** Height of a button or text field: the touch target. */
  controlHeight: number;
};

export const defaultSpaceScale: SpaceScale = {
  touchTargetSm: 40,
  touchTarget: 48,
  touchTargetLg: 56,
  cardPadding: 16,
  cardPaddingLg: 20,
  sectionGap: 16,
  // The screen edge is a physical constraint, not a reading-comfort one, so it
  // does not change between scales.
  screenPadding: 20,
  iconSm: 18,
  iconMd: 22,
  iconLg: 28,
  iconXl: 36,
  bandPaddingY: 32,
  listRowMinHeight: 56,
  controlHeight: 48,
};

export const seniorSpaceScale: SpaceScale = {
  touchTargetSm: 48,
  touchTarget: 56,
  touchTargetLg: 64,
  cardPadding: 18,
  cardPaddingLg: 22,
  sectionGap: 18,
  screenPadding: 20,
  iconSm: 20,
  iconMd: 24,
  iconLg: 32,
  iconXl: 42,
  bandPaddingY: 36,
  listRowMinHeight: 64,
  controlHeight: 56,
};

/** Web spacing, in rem, for the Tailwind theme. */
export const webSpacing = {
  xs: '0.25rem',
  sm: '0.5rem',
  md: '0.75rem',
  base: '1rem',
  lg: '1.25rem',
  xl: '1.5rem',
  '2xl': '1.75rem',
  '3xl': '2rem',
  '4xl': '2.5rem',
  '5xl': '3rem',
} as const;
