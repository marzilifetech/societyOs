/**
 * `tailwind.d.ts` declares exactly what generated/tailwind.cjs exports, so a
 * TypeScript Tailwind config (admin-web's) can import the theme with types.
 *
 * The object below must name every declared export (the typecheck gate fails
 * on a missing or extra key); the test then fails if the generated file's
 * exports differ from it.
 */

import type * as Declared from '../tailwind';

const DECLARED: Record<keyof typeof Declared, true> = {
  colors: true,
  semanticColors: true,
  toneColors: true,
  nativeSemanticColors: true,
  nativeToneColors: true,
  fontFamily: true,
  nativeFontFamily: true,
  spacing: true,
  nativeSpacing: true,
  borderRadius: true,
  fontSize: true,
  fontWeight: true,
  tailwindThemeExtend: true,
  nativewindThemeExtend: true,
};

it('declares every export of the generated Tailwind theme, and nothing else', () => {
  const generated = require('../generated/tailwind.cjs') as Record<string, unknown>;
  expect(Object.keys(generated).sort()).toEqual(Object.keys(DECLARED).sort());
});

it('declares the web theme keys a config reads', () => {
  const { tailwindThemeExtend } = require('../generated/tailwind.cjs') as typeof Declared;
  expect(Object.keys(tailwindThemeExtend).sort()).toEqual(
    [
      'borderRadius',
      'boxShadow',
      'colors',
      'fontFamily',
      'fontSize',
      'fontWeight',
      'scale',
      'spacing',
      'transitionDuration',
      'transitionTimingFunction',
    ].sort(),
  );
});
