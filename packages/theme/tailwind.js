// DEPRECATED. CommonJS entry for Tailwind / NativeWind config consumers.
//
// This file used to be a HAND-MAINTAINED mirror of packages/theme/src/*.ts. Its
// own header said "Keep in sync with packages/theme/src/{colors,fonts,spacing}"
// — and it had drifted: it defined a `semantic` block (surface, ink, sos-soft,
// warn-ink …) that existed nowhere in the TypeScript source. That drift is the
// whole argument for generating token output instead of copying it by hand.
//
// It is now a re-export of @marzi/tokens/legacy, so there is nothing left to
// keep in sync. Every value is byte-identical to the mirror it replaces,
// including the semantic block, so apps/staff-app/tailwind.config.js — the only
// consumer — resolves exactly what it did before.
//
// New config should read @marzi/tokens/tailwind, which is generated from
// packages/tokens/src and carries the canonical #67003D / #51B7A2 brand.

const {
  legacyColors,
  legacyFontFamilies,
  legacyRadius,
  legacySemantic,
  legacySpacing,
  legacyTailwindFontFamily,
} = require('@marzi/tokens/legacy-cjs');

// The mirror mutated its own `colors` object with the semantic block before
// exporting, and staff-app's config spreads the result. Preserved exactly.
const colors = { ...legacyColors, ...legacySemantic };

module.exports = {
  colors,
  fontFamilies: legacyFontFamilies,
  fontFamily: legacyTailwindFontFamily,
  spacing: legacySpacing,
  borderRadius: legacyRadius,
  tailwindThemeExtend: {
    colors,
    fontFamily: legacyTailwindFontFamily,
    spacing: legacySpacing,
    borderRadius: legacyRadius,
  },
};
