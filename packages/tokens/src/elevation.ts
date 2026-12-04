/**
 * Shadows, defined once for both targets.
 *
 * The website's depth: cards `shadow-sm`, raised `shadow-lg` (hover / press),
 * CTAs `shadow-md`. `sheet` lifts a bottom sheet off the page. On native,
 * `elevation` is Android's equivalent of the iOS shadow fields; both are set.
 * Pressed and hovered states use the overlay in semantic.ts (`elevation`), not a
 * different shadow, so the element never jumps.
 */

export interface ShadowToken {
  /** CSS `box-shadow`. */
  web: string;
  native: {
    shadowColor: string;
    shadowOffset: { width: number; height: number };
    shadowOpacity: number;
    shadowRadius: number;
    elevation: number;
  };
}

const INK = '#1D161A'; // neutral-900: a warm shadow, not blue-black

export const shadow = {
  none: {
    web: 'none',
    native: {
      shadowColor: INK,
      shadowOffset: { width: 0, height: 0 },
      shadowOpacity: 0,
      shadowRadius: 0,
      elevation: 0,
    },
  },
  card: {
    web: '0 1px 2px 0 rgb(29 22 26 / 0.06), 0 1px 3px 0 rgb(29 22 26 / 0.05)',
    native: {
      shadowColor: INK,
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.07,
      shadowRadius: 3,
      elevation: 1,
    },
  },
  cardRaised: {
    web: '0 10px 15px -3px rgb(29 22 26 / 0.10), 0 4px 6px -4px rgb(29 22 26 / 0.08)',
    native: {
      shadowColor: INK,
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.12,
      shadowRadius: 12,
      elevation: 6,
    },
  },
  cta: {
    web: '0 4px 6px -1px rgb(29 22 26 / 0.12), 0 2px 4px -2px rgb(29 22 26 / 0.10)',
    native: {
      shadowColor: INK,
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: 0.14,
      shadowRadius: 6,
      elevation: 3,
    },
  },
  sheet: {
    web: '0 -8px 24px -6px rgb(29 22 26 / 0.18)',
    native: {
      shadowColor: INK,
      shadowOffset: { width: 0, height: -6 },
      shadowOpacity: 0.16,
      shadowRadius: 16,
      elevation: 12,
    },
  },
} as const satisfies Record<string, ShadowToken>;

export type ShadowName = keyof typeof shadow;
