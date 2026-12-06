/**
 * @marzi/tokens — the single source of truth for every visual value in Marzi
 * software. See docs/guidelines/DESIGN-SYSTEM.md.
 *
 * A colour, size, radius or duration is added HERE and nowhere else. The three
 * consumable forms in `generated/` are produced by `pnpm generate` and
 * committed; CI re-runs the generator and fails on a diff.
 *
 * The frozen Brandbook-V4 surface (`./legacy`) was deleted once packages/theme
 * moved to `compat.ts` and nothing imported it any more.
 */

export * from './color';
export * from './brand';
export {
  defaultTokens,
  seniorTokens,
  colors,
  tailwindFontFamily,
  fontSize,
  type AppTokens,
} from './compat';
export * from './semantic';
export * from './typography';
export * from './space';
export * from './motion';
export * from './elevation';
export * from './css-var';

export { PRIMARY as BRAND_PRIMARY, SECONDARY as BRAND_SECONDARY } from './brand';
