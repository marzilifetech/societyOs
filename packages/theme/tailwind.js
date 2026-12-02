// DEPRECATED. CommonJS entry for Tailwind / NativeWind config consumers.
//
// This used to be a HAND-MAINTAINED mirror of packages/theme/src/*.ts whose own
// header said "Keep in sync" — and which had drifted, defining a `semantic`
// block that existed nowhere in the TypeScript source. That drift is the whole
// argument for generating token output instead of copying it.
//
// It now re-exports @marzi/tokens' generated Tailwind surface, so there is
// nothing left to keep in sync, and it carries the CANONICAL brand (maroon
// #67003D / teal #51B7A2) rather than the frozen burgundy.
//
// `nativewindThemeExtend` is the right one for the Expo apps: its semantic
// colours are RESOLVED HEX, because React Native has no CSS custom properties
// and `hsl(var(--primary))` is an unparseable string on a device.

const {
  nativewindThemeExtend,
  colors,
  nativeFontFamily,
  nativeSpacing,
  borderRadius,
} = require('@marzi/tokens/tailwind');

module.exports = {
  colors,
  fontFamilies: nativeFontFamily,
  fontFamily: nativeFontFamily,
  spacing: nativeSpacing,
  borderRadius,
  tailwindThemeExtend: nativewindThemeExtend,
};
