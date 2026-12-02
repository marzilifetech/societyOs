/**
 * DEPRECATED. Import from `@marzi/tokens` instead.
 *
 * This package is now a thin re-export of `@marzi/tokens/legacy` — the frozen
 * Brandbook-V4 surface (burgundy #821A52, aqua #49CDAD). Every value it exports
 * is byte-identical to what it exported before, on purpose:
 *
 *   - staff-app has 23 import sites here and resident-app has one (its
 *     src/theme/tokens.ts shim),
 *   - #821A52 appears 9 times inside resident-app's committed snapshots, so a
 *     value change here would break the visual contract that makes the Phase 2
 *     UI migration safe on an app in active App Store review.
 *
 * So nothing moves today. The brand migration happens per screen in Phase 2,
 * behind those snapshots, swapping `@marzi/tokens/legacy` for `@marzi/tokens`
 * one directory at a time. This package is deleted when the last call site is
 * migrated.
 *
 * The canonical brand — #67003D / #51B7A2 — is in `@marzi/tokens`. New code
 * uses that, never this.
 *
 * See docs/guidelines/DESIGN-SYSTEM.md §11.
 */

import {
  legacyColors,
  legacyFontSize,
  legacyRadius,
  legacySpacing,
  legacyTailwindFontFamily,
} from '@marzi/tokens/legacy';

export {
  legacyColors as colors,
  legacyFontFamilies as fontFamilies,
  legacyTailwindFontFamily as tailwindFontFamily,
  legacySpacing as spacing,
  legacyRadius as radius,
  legacyFontSize as fontSize,
  legacyDefaultTokens as defaultTokens,
  legacySeniorTokens as seniorTokens,
} from '@marzi/tokens/legacy';

export const tailwindThemeExtend = {
  colors: legacyColors,
  fontFamily: legacyTailwindFontFamily,
  spacing: legacySpacing,
  borderRadius: legacyRadius,
  fontSize: legacyFontSize,
};
