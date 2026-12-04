/**
 * The generated Tailwind theme keeps every colour ramp addressable.
 *
 * The semantic palette names `primary`, `secondary` and `accent` — the same
 * names as the brand ramps. Spreading the semantic strings over the ramp
 * objects replaced `primary: { 50…900 }` with `primary: '#67003D'`, so every
 * `bg-primary-500` / `text-primary-700` class in both Expo apps compiled to
 * nothing (504 classes, including staff-app's primary Button). Jest could not
 * see it because react-native-css-interop is mocked in the app suites.
 */

import { light } from './semantic';

const generated = require('../generated/tailwind.cjs') as {
  tailwindThemeExtend: { colors: Record<string, unknown> };
  nativewindThemeExtend: { colors: Record<string, unknown> };
};

const RAMPS = ['primary', 'secondary', 'accent'] as const;
const STOPS = ['50', '100', '200', '300', '400', '500', '600', '700', '800', '900'] as const;

describe.each([
  ['web (tailwindThemeExtend)', generated.tailwindThemeExtend.colors],
  ['native (nativewindThemeExtend)', generated.nativewindThemeExtend.colors],
])('%s colours', (_target, colors) => {
  it.each(RAMPS)('keeps every stop of the %s ramp', (name) => {
    const ramp = colors[name] as Record<string, unknown>;
    expect(typeof ramp).toBe('object');
    for (const stop of STOPS) expect(typeof ramp[stop]).toBe('string');
  });

  it.each(RAMPS)('makes the semantic %s the bare class (DEFAULT)', (name) => {
    const ramp = colors[name] as Record<string, unknown>;
    expect(typeof ramp.DEFAULT).toBe('string');
  });
});

it('resolves the native DEFAULT to the semantic hex, not the ramp stop', () => {
  const native = generated.nativewindThemeExtend.colors.primary as Record<string, string>;
  expect(native.DEFAULT).toBe(light.primary);
});

it('keeps the web DEFAULT as the CSS variable, so bg-primary/90 still composes', () => {
  const web = generated.tailwindThemeExtend.colors.primary as Record<string, string>;
  expect(web.DEFAULT).toBe('hsl(var(--primary) / <alpha-value>)');
});
