/**
 * Types for generated/tailwind.cjs, so a TypeScript Tailwind config can import
 * the theme: `import { tailwindThemeExtend } from '@marzi/tokens/tailwind'`.
 *
 * src/tailwind-types.test.ts fails if this and the generated file's exports
 * disagree.
 */

type Ramp = Record<string, string>;
type Colors = Record<string, string | Ramp>;
type FontSizeRole = [size: string, options: Record<string, string>];

/** Spread into `theme.extend` in a Tailwind 3 web config. */
export declare const tailwindThemeExtend: {
  colors: Colors;
  fontFamily: Record<string, string[]>;
  spacing: Record<string, string>;
  borderRadius: Record<string, string>;
  boxShadow: Record<string, string>;
  fontSize: Record<string, FontSizeRole>;
  fontWeight: Record<string, string>;
  transitionTimingFunction: Record<string, string>;
  transitionDuration: Record<string, string>;
  scale: Record<string, string>;
};

/** The same for NativeWind: resolved hex colours, numeric spacing, native fonts. */
export declare const nativewindThemeExtend: {
  colors: Colors;
  fontFamily: Record<string, string[]>;
  spacing: Record<string, number>;
  borderRadius: Record<string, number>;
  fontWeight: Record<string, string>;
};

export declare const colors: Colors;
export declare const semanticColors: Record<string, string>;
export declare const toneColors: Record<string, string>;
export declare const nativeSemanticColors: Record<string, string>;
export declare const nativeToneColors: Record<string, string>;
export declare const fontFamily: Record<string, string[]>;
export declare const nativeFontFamily: Record<string, string[]>;
export declare const spacing: Record<string, string>;
export declare const nativeSpacing: Record<string, number>;
export declare const borderRadius: Record<string, number>;
export declare const fontSize: Record<string, string>;
export declare const fontWeight: Record<string, string>;
