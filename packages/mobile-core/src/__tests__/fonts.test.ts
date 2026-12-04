/**
 * The brand fonts both apps load at boot.
 *
 * What would make this fail: the tokens naming a Bricolage file this map does
 * not load (a renamed family, a new weight) — every text at that weight would
 * silently fall back to the system font on a phone — or a loaded file the
 * tokens never use (bundle weight for nothing).
 */

jest.mock(
  '@expo-google-fonts/bricolage-grotesque',
  () => new Proxy({}, { get: (_target, name) => `font-file:${String(name)}` }),
);

import { BRICOLAGE } from '@marzi/tokens/native';

import { BRAND_FONTS } from '../fonts';

it('loads exactly the Bricolage files the tokens name, each with its file', () => {
  expect(Object.keys(BRAND_FONTS).sort()).toEqual(Object.values(BRICOLAGE).sort());
  for (const [family, file] of Object.entries(BRAND_FONTS)) {
    expect(file).toBe(`font-file:${family}`);
  }
});
