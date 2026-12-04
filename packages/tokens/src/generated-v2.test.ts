/**
 * The generated outputs carry v2, and the web theme never shadows a Tailwind
 * default.
 *
 * Spreading the token radius and font-size keys into admin-web's Tailwind
 * would have silently turned `rounded-lg` from 8px into 16px and `text-2xl`
 * from 24px into 22px across ~2,700 class names. The web extend therefore adds
 * ROLE keys only (`rounded-card`, `shadow-card`, `text-body`).
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { fontForWeight as generatedFontForWeight } from '../generated/native';
import { motionPresets } from './motion';
import { BRICOLAGE, fontForWeight } from './typography';

const tw = require('../generated/tailwind.cjs') as {
  tailwindThemeExtend: Record<string, Record<string, unknown>>;
  nativewindThemeExtend: Record<string, Record<string, unknown>>;
};

const nativeSrc = readFileSync(join(__dirname, '..', 'generated', 'native.ts'), 'utf8');
const css = readFileSync(join(__dirname, '..', 'generated', 'tokens.css'), 'utf8');

const TAILWIND_DEFAULT_RADIUS = ['none', 'sm', 'DEFAULT', 'md', 'lg', 'xl', '2xl', '3xl', 'full'];
const TAILWIND_DEFAULT_TEXT = ['xs', 'sm', 'base', 'lg', 'xl', '2xl', '3xl', '4xl', '5xl'];

describe('web Tailwind extend', () => {
  it('adds radius, shadow and text ROLES without redefining any Tailwind default', () => {
    const web = tw.tailwindThemeExtend;
    for (const k of TAILWIND_DEFAULT_RADIUS) expect(web.borderRadius).not.toHaveProperty(k);
    for (const k of TAILWIND_DEFAULT_TEXT) expect(web.fontSize).not.toHaveProperty(k);
    expect(web.borderRadius).toEqual(expect.objectContaining({ card: '1rem', pill: '9999px' }));
    expect(web.boxShadow).toEqual(
      expect.objectContaining({ card: expect.any(String), cta: expect.any(String) }),
    );
    expect(web.fontSize).toHaveProperty('body');
    expect(web.fontFamily).toEqual(
      expect.objectContaining({ sans: expect.arrayContaining(['var(--font-sans)']) }),
    );
  });

  it('names the press and hover scales from the motion presets (active:scale-press)', () => {
    // A web component writing scale-[0.98] would be a motion value outside
    // the tokens; the role keeps web press feedback equal to native's.
    expect(tw.tailwindThemeExtend.scale).toEqual({
      press: String(motionPresets.pressScale),
      hover: String(motionPresets.hoverScaleWeb),
    });
  });

  it('names the easing so its class reads ease-out-marzi, not ease-ease-out-marzi', () => {
    // Tailwind prefixes the key with `ease-`; a key that already starts with
    // it produced a class nobody would guess.
    expect(Object.keys(tw.tailwindThemeExtend.transitionTimingFunction)).toEqual(['out-marzi']);
  });

  it('exposes the v2 surfaces as semantic colours', () => {
    for (const k of ['band', 'band-subtle', 'emphasis', 'secondary-ink', 'border-strong', 'link']) {
      expect(tw.tailwindThemeExtend.colors).toHaveProperty(k);
      expect(tw.nativewindThemeExtend.colors).toHaveProperty(k);
    }
  });
});

describe('native output', () => {
  it('carries all four palettes, shadows, text roles and the weight→family map', () => {
    for (const name of [
      'export const palette ',
      'export const paletteSenior ',
      'export const paletteDark ',
      'export const paletteDarkSenior ',
      'export const shadows ',
      'export const textRoles ',
      'export const radiusRoles ',
      'export const BRICOLAGE ',
      'export function fontForWeight(',
      'neutral:',
    ]) {
      expect(nativeSrc).toContain(name);
    }
  });

  it('has no CSS variables — React Native would drop them silently', () => {
    expect(nativeSrc).not.toContain('var(--');
  });

  // In both apps `font-bold` & co. set the FAMILY as well as the weight —
  // React Native cannot synthesise a weight from one file. A class still
  // naming Montserrat, Lato or Playfair renders the old face (or, once those
  // files stop loading, the system font) beside Bricolage text.
  it('every NativeWind font class is a Bricolage file, at the weight it names', () => {
    const families = tw.nativewindThemeExtend.fontFamily as Record<string, string[]>;
    const bricolage = new Set<string>(Object.values(BRICOLAGE));
    for (const [cls, [family]] of Object.entries(families)) {
      expect([cls, bricolage.has(family)]).toEqual([cls, true]);
    }
    expect(families).toMatchObject({
      sans: [BRICOLAGE.regular],
      normal: [BRICOLAGE.regular],
      medium: [BRICOLAGE.medium],
      semibold: [BRICOLAGE.semibold],
      bold: [BRICOLAGE.bold],
      extrabold: [BRICOLAGE.extrabold],
    });
    expect(nativeSrc).not.toMatch(/Montserrat|Lato_|Playfair/);
  });
});

describe('CSS', () => {
  it('re-points contrast roles for the senior scale (the in-app Care portal)', () => {
    expect(css).toContain('[data-scale="senior"]');
    expect(css).toMatch(/\[data-scale="senior"\][^}]*--muted-foreground:/);
  });
});

it('the generated fontForWeight matches the source at every weight', () => {
  for (const w of [
    100,
    200,
    300,
    400,
    450,
    500,
    550,
    600,
    650,
    700,
    750,
    800,
    900,
    'bold',
    'normal',
    undefined,
  ]) {
    expect(generatedFontForWeight(w)).toBe(fontForWeight(w));
  }
});
