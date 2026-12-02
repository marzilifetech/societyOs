/**
 * @marzi/tokens — the single source of truth for every visual value in Marzi
 * software. See docs/guidelines/DESIGN-SYSTEM.md.
 *
 * A colour, size, radius or duration is added HERE and nowhere else. The three
 * consumable forms in `generated/` are produced by `pnpm generate` and
 * committed; CI re-runs the generator and fails on a diff.
 *
 * `./legacy` is the frozen Brandbook-V4 surface that packages/theme re-exports
 * so nothing moves visually until Phase 2. It is not part of this entry point.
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

export { PRIMARY as BRAND_PRIMARY, SECONDARY as BRAND_SECONDARY } from './brand';
