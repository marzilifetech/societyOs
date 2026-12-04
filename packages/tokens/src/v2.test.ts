/**
 * Design system v2: the website's warm surfaces, Bricolage Grotesque, and the
 * roles and rules that make them safe for a 50+ audience.
 *
 * The contrast matrix checks every text/surface pair a screen can produce, in
 * all four palettes (light, light senior, dark, dark senior). A colour change
 * that fails AA for this audience fails here, not on a resident's phone.
 */

import { ROSE, WARM, neutral, primary, secondary } from './brand';
import { contrast } from './color';
import { shadow } from './elevation';
import { motionPresets, duration } from './motion';
import { dark, darkSenior, light, lightSenior, palettes, tonesLight } from './semantic';
import { radiusRoles } from './space';
import {
  BRICOLAGE,
  families,
  fontForWeight,
  scriptTypography,
  textRoles,
  defaultFontScale,
  seniorFontScale,
} from './typography';

const AA_TEXT = 4.5;
const AA_UI = 3;

describe('the website palette', () => {
  it('takes the warm surfaces and rose from marzi-web-next', () => {
    expect(WARM).toEqual({
      ivory: '#FEF9F1',
      cream: '#F4E7CD',
      parchment: '#F9F2E4',
      sand: '#F2E7DA',
    });
    expect(ROSE).toBe('#A31C50');
  });

  it('puts white cards on an ivory canvas, with cream and parchment bands', () => {
    expect(light.background).toBe(WARM.ivory);
    expect(light.card).toBe('#FFFFFF');
    expect(light.band).toBe(WARM.cream);
    expect(light['band-subtle']).toBe(WARM.parchment);
    expect(light.muted).toBe(WARM.sand);
    expect(light.emphasis).toBe(ROSE);
  });

  it('has a warm neutral ramp from light to dark', () => {
    const stops = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900] as const;
    for (let i = 1; i < stops.length; i += 1) {
      // Each step darker: higher contrast against white.
      expect(contrast(neutral[stops[i]], '#FFFFFF')).toBeGreaterThan(
        contrast(neutral[stops[i - 1]], '#FFFFFF'),
      );
    }
  });
});

describe.each(Object.entries(palettes))('contrast — %s palette', (_name, p) => {
  const textSurfaces = ['background', 'card', 'band', 'band-subtle', 'muted'] as const;

  it.each(textSurfaces)('body and muted text are readable on %s', (surface) => {
    expect(contrast(p.foreground, p[surface])).toBeGreaterThanOrEqual(AA_TEXT);
    expect(contrast(p['muted-foreground'], p[surface])).toBeGreaterThanOrEqual(AA_TEXT);
  });

  it.each(['background', 'card', 'band'] as const)(
    'links and brand-coloured text are readable on %s',
    (surface) => {
      expect(contrast(p.link, p[surface])).toBeGreaterThanOrEqual(AA_TEXT);
      expect(contrast(p['link-hover'], p[surface])).toBeGreaterThanOrEqual(AA_TEXT);
      expect(contrast(p['secondary-ink'], p[surface])).toBeGreaterThanOrEqual(AA_TEXT);
      // Maroon as TEXT (an outline button's label, a tagline). The primary
      // FILL is lifted in dark mode to carry a white label, which leaves it
      // near 3:1 against the dark canvas — fine for a fill, not for words.
      expect(contrast(p['primary-ink'], p[surface])).toBeGreaterThanOrEqual(AA_TEXT);
    },
  );

  it.each(['background', 'card', 'band'] as const)(
    'control borders and the focus ring are visible on %s (3:1)',
    (surface) => {
      expect(contrast(p['border-strong'], p[surface])).toBeGreaterThanOrEqual(AA_UI);
      expect(contrast(p.input, p[surface])).toBeGreaterThanOrEqual(AA_UI);
      expect(contrast(p.ring, p[surface])).toBeGreaterThanOrEqual(AA_UI);
    },
  );

  it('labels are readable on every filled button and band', () => {
    expect(contrast(p['primary-foreground'], p.primary)).toBeGreaterThanOrEqual(AA_TEXT);
    expect(contrast(p['primary-band-foreground'], p.primary)).toBeGreaterThanOrEqual(AA_TEXT);
    expect(contrast(p['emphasis-foreground'], p.emphasis)).toBeGreaterThanOrEqual(AA_TEXT);
    expect(contrast(p['secondary-foreground'], p.secondary)).toBeGreaterThanOrEqual(AA_TEXT);
    expect(contrast(p['band-foreground'], p.band)).toBeGreaterThanOrEqual(AA_TEXT);
  });
});

describe('contrast rules that are easy to break', () => {
  it('maroon text uses primary-ink: the brand maroon in light, lifted in dark', () => {
    expect(light['primary-ink']).toBe(light.primary);
    expect(dark['primary-ink']).not.toBe(dark.primary);
  });

  it('teal is never text on a light surface — secondary-ink is', () => {
    // Teal measures about 2.4:1 on white; text in it is unreadable.
    expect(contrast(secondary[500], '#FFFFFF')).toBeLessThan(AA_TEXT);
    expect(light['secondary-ink']).not.toBe(light.secondary);
  });

  it('keeps status chip labels readable on cards and the canvas, not only their own surface', () => {
    for (const c of Object.values(tonesLight)) {
      expect(contrast(c.ink, light.card)).toBeGreaterThanOrEqual(AA_TEXT);
      expect(contrast(c.ink, light.background)).toBeGreaterThanOrEqual(AA_TEXT);
    }
  });

  it('gives senior mode at least as much contrast as the default', () => {
    for (const [base, senior] of [
      [light, lightSenior],
      [dark, darkSenior],
    ] as const) {
      expect(contrast(senior['muted-foreground'], senior.background)).toBeGreaterThanOrEqual(
        contrast(base['muted-foreground'], base.background),
      );
      expect(contrast(senior['border-strong'], senior.background)).toBeGreaterThanOrEqual(
        contrast(base['border-strong'], base.background),
      );
    }
  });

  it('fixes the dark-mode maroon: the primary fill and links read on near-black', () => {
    // #67003D on near-black measured about 1.6:1.
    expect(contrast(dark.primary, dark.background)).toBeGreaterThanOrEqual(AA_UI);
    expect(dark.primary).not.toBe(primary[500]);
  });

  it('every palette defines the same roles', () => {
    const keys = Object.keys(light).sort();
    for (const p of [lightSenior, dark, darkSenior]) expect(Object.keys(p).sort()).toEqual(keys);
  });

  it('holds only hex values, which React Native can use directly', () => {
    for (const p of Object.values(palettes)) {
      for (const v of Object.values(p)) expect(v).toMatch(/^#[0-9A-F]{6}$/i);
    }
  });
});

describe('typography', () => {
  it('uses Bricolage Grotesque for every role, as the website does', () => {
    expect(families.sans).toBe('Bricolage Grotesque');
    expect(families.heading).toBe(families.sans);
    expect(families.body).toBe(families.sans);
    expect(families.display).toBe(families.sans);
  });

  it('maps every weight 400–800 to a Bricolage file, and nearby weights to the closest', () => {
    expect(fontForWeight(400)).toBe(BRICOLAGE.regular);
    expect(fontForWeight('500')).toBe(BRICOLAGE.medium);
    expect(fontForWeight(600)).toBe(BRICOLAGE.semibold);
    expect(fontForWeight('bold')).toBe(BRICOLAGE.bold);
    expect(fontForWeight(800)).toBe(BRICOLAGE.extrabold);
    expect(fontForWeight(900)).toBe(BRICOLAGE.extrabold);
    expect(fontForWeight(300)).toBe(BRICOLAGE.regular); // thin strokes fail this audience
    expect(fontForWeight(undefined)).toBe(BRICOLAGE.regular);
  });

  it('never sets a text role below 12px, in either scale', () => {
    for (const role of Object.values(textRoles)) {
      expect(defaultFontScale[role.size]).toBeGreaterThanOrEqual(12);
      expect(seniorFontScale[role.size]).toBeGreaterThanOrEqual(12);
    }
  });

  it('caps OS font scaling per role, more for headings than for body text', () => {
    expect(textRoles.display.maxFontSizeMultiplier).toBeLessThan(
      textRoles.body.maxFontSizeMultiplier,
    );
    for (const role of Object.values(textRoles)) {
      expect(role.maxFontSizeMultiplier).toBeGreaterThanOrEqual(1.4);
    }
    expect(textRoles.body.lineHeight).toBeGreaterThanOrEqual(1.5);
  });

  it('keeps the system face, with taller lines, for scripts Bricolage does not cover', () => {
    for (const lang of ['hi', 'mr', 'kn', 'ta', 'te'] as const) {
      expect(scriptTypography[lang].family).toBeUndefined();
      expect(scriptTypography[lang].lineHeightScale).toBeGreaterThan(1);
    }
  });
});

describe('shape, depth and motion', () => {
  it('names radii by role (cards are the website rounded-2xl)', () => {
    expect(radiusRoles.card).toBe(16);
    expect(radiusRoles.pill).toBe(9999);
    expect(radiusRoles.control).toBeLessThan(radiusRoles.card);
  });

  it('defines every shadow once, for web and for native', () => {
    for (const s of Object.values(shadow)) {
      expect(typeof s.web).toBe('string');
      expect(s.native).toEqual(
        expect.objectContaining({
          shadowColor: expect.any(String),
          shadowOpacity: expect.any(Number),
          elevation: expect.any(Number),
        }),
      );
    }
  });

  it('keeps every motion preset within the 0.7 s ceiling and the press scale gentle', () => {
    for (const ms of Object.values(motionPresets.durationMs)) {
      expect(ms).toBeLessThanOrEqual(duration.max * 1000);
    }
    expect(motionPresets.pressScale).toBeGreaterThanOrEqual(0.95);
    expect(motionPresets.pressScale).toBeLessThan(1);
    expect(motionPresets.hoverScaleWeb).toBeLessThanOrEqual(1.03);
  });
});
