/**
 * DEPRECATED. Import from `@marzi/tokens` instead.
 *
 * This package is a thin re-export. It exists only so staff-app's 23 import
 * sites and resident-app's `src/theme/tokens.ts` shim keep compiling while the
 * per-screen migration runs.
 *
 * ── FLIPPED TO THE CANONICAL BRAND ───────────────────────────────────────────
 * Until now this re-exported `@marzi/tokens/legacy` — the frozen Brandbook-V4
 * surface (burgundy #821A52, aqua #49CDAD) — specifically so that nothing moved
 * visually. It now re-exports the CANONICAL brand: maroon #67003D, teal
 * #51B7A2, and the contrast-tested semantic palette.
 *
 * Every `t.accentPrimary` in both apps repaints as a result. The token KEY
 * SHAPE is unchanged — see `compat.ts` in `@marzi/tokens` — so this is a
 * one-line change rather than an edit at ~40 call sites per app.
 *
 * WHAT THIS DOES NOT REACH: the 1,117 hex literals in resident-app and 294 in
 * staff-app that bypass tokens entirely. Those screens keep their old colours
 * until each is migrated, so expect a mixed palette until that work lands.
 *
 * `@marzi/tokens/legacy` has since been deleted; compat.ts in @marzi/tokens
 * is the bridge now, and git history holds the Brandbook-V4 values to diff
 * against when a screen looks wrong.
 */

import { colors, fontSize, radius, spacing, tailwindFontFamily } from '@marzi/tokens';

export {
  colors,
  defaultTokens,
  seniorTokens,
  tailwindFontFamily,
  fontSize,
  spacing,
  radius,
  nativeFontFamilies as fontFamilies,
  type AppTokens,
} from '@marzi/tokens';

export const tailwindThemeExtend = {
  colors,
  fontFamily: tailwindFontFamily,
  spacing,
  borderRadius: radius,
  fontSize,
};
