/**
 * These tests pin the three things about the token layer that would otherwise
 * fail silently: the brand hex surviving the trip through HSL, text staying
 * readable for a 70-year-old, and the senior scale staying bigger than the
 * default without running away.
 */

import { PRIMARY, SECONDARY, primary, secondary, status } from './brand';
import { contrast, hexToHsl, hslToHex, hslTriplet } from './color';
import { dark, light, tonesDark, tonesLight } from './semantic';
import { defaultSpaceScale, seniorSpaceScale } from './space';
import { defaultFontScale, seniorFontScale } from './typography';

describe('colour maths', () => {
  it('round-trips both brand hexes exactly through HSL', () => {
    // The whole reason the generator keeps one decimal place. The public site's
    // rounded `324 100% 20%` renders #66003D, one step of red off the brand.
    expect(hslToHex(hexToHsl(PRIMARY))).toBe(PRIMARY);
    expect(hslToHex(hexToHsl(SECONDARY))).toBe(SECONDARY);
  });

  it('keeps the decimal that makes the round-trip exact', () => {
    expect(hslTriplet(PRIMARY)).toBe('324.5 100% 20.2%');
    expect(hslTriplet(SECONDARY)).toBe('167.6 41.5% 51.8%');
    // Proof that the rounded form the public site uses is NOT equivalent.
    expect(hslToHex({ h: 324, s: 100, l: 20 })).not.toBe(PRIMARY);
  });

  it('round-trips every ramp stop', () => {
    for (const ramp of [primary, secondary]) {
      for (const hex of Object.values(ramp)) {
        expect(hslToHex(hexToHsl(hex))).toBe(hex);
      }
    }
  });

  it('computes known WCAG ratios', () => {
    expect(contrast('#FFFFFF', '#000000')).toBe(21);
    expect(contrast('#FFFFFF', '#FFFFFF')).toBe(1);
  });
});

describe('ramps', () => {
  it('uses the brand hex itself at the 500 stop', () => {
    // Renumbering so 500 meant "mid-lightness" would silently recolour every
    // existing primary-500 call site.
    expect(primary[500]).toBe(PRIMARY);
    expect(secondary[500]).toBe(SECONDARY);
  });

  it('gets monotonically darker from 50 to 900', () => {
    for (const ramp of [primary, secondary]) {
      const lightnesses = Object.keys(ramp)
        .map(Number)
        .sort((a, b) => a - b)
        .map((stop) => hexToHsl(ramp[stop as keyof typeof ramp]).l);
      for (let i = 1; i < lightnesses.length; i++) {
        expect(lightnesses[i]).toBeLessThan(lightnesses[i - 1]);
      }
    }
  });
});

describe('WCAG contrast — the accessibility floor', () => {
  // docs/guidelines/DESIGN-SYSTEM.md §8. This audience is exactly the one these
  // ratios exist for, so they are a gate and not a guideline.
  const AA_BODY = 4.5;
  const AA_UI = 3;

  const pairs: ReadonlyArray<[string, string, string, number]> = [
    ['body text', light.foreground, light.background, AA_BODY],
    ['body text (dark)', dark.foreground, dark.background, AA_BODY],
    ['muted text', light['muted-foreground'], light.background, AA_BODY],
    ['muted text (dark)', dark['muted-foreground'], dark.background, AA_BODY],
    ['card text', light['card-foreground'], light.card, AA_BODY],
    ['card text (dark)', dark['card-foreground'], dark.card, AA_BODY],
    ['primary button label', light['primary-foreground'], light.primary, AA_BODY],
    ['secondary button label', light['secondary-foreground'], light.secondary, AA_BODY],
    ['platform button label', light['platform-foreground'], light.platform, AA_BODY],
    ['destructive button label', light['destructive-foreground'], light.destructive, AA_BODY],
    ['success button label', light['success-foreground'], light.success, AA_UI],
    ['warning button label', light['warning-foreground'], light.warning, AA_BODY],
    ['info button label', light['info-foreground'], light.info, AA_UI],
  ];

  it.each(pairs)('%s clears %s on %s (needs %d:1)', (_name, fg, bg, min) => {
    expect(contrast(fg, bg)).toBeGreaterThanOrEqual(min);
  });

  it('keeps every status chip label readable on its own surface', () => {
    for (const [tone, c] of Object.entries(tonesLight)) {
      expect({ tone, ratio: contrast(c.ink, c.surface) }).toMatchObject({
        ratio: expect.any(Number),
      });
      expect(contrast(c.ink, c.surface)).toBeGreaterThanOrEqual(AA_BODY);
    }
    for (const [tone, c] of Object.entries(tonesDark)) {
      expect(tone).toBeTruthy();
      expect(contrast(c.ink, c.surface)).toBeGreaterThanOrEqual(AA_BODY);
    }
  });

  it('keeps borders distinguishable from the surface they sit on', () => {
    expect(contrast(light.border, light.background)).toBeGreaterThanOrEqual(1.2);
    expect(contrast(dark.border, dark.background)).toBeGreaterThanOrEqual(1.2);
  });

  it('keeps the danger colour to a single value', () => {
    // resident-app currently carries three (#C42847, #dc2626, #B91C1C).
    expect(light.destructive).toBe(status.danger);
    expect(dark.destructive).toBe(status.danger);
  });
});

describe('the senior scale', () => {
  it('is bigger than the default everywhere it is meant to be', () => {
    const fontKeys = [
      'fontXs',
      'fontSm',
      'fontBase',
      'fontLg',
      'fontXl',
      'font2xl',
      'font3xl',
      'font4xl',
    ] as const;
    for (const k of fontKeys) {
      expect(seniorFontScale[k]).toBeGreaterThan(defaultFontScale[k]);
    }
    for (const k of ['touchTargetSm', 'touchTarget', 'touchTargetLg'] as const) {
      expect(seniorSpaceScale[k]).toBeGreaterThan(defaultSpaceScale[k]);
    }
  });

  it('stays within 25% of the default, so titles do not wrap to a third line', () => {
    // The band that keeps a typical title on one line at phone width. Going
    // bigger is not automatically kinder to a slow reader.
    for (const k of ['fontBase', 'fontLg', 'font2xl', 'font4xl'] as const) {
      const growth = seniorFontScale[k] / defaultFontScale[k];
      expect(growth).toBeGreaterThan(1);
      expect(growth).toBeLessThanOrEqual(1.25);
    }
  });

  it('meets the 48px minimum touch target in the default scale and 56 in senior', () => {
    expect(defaultSpaceScale.touchTarget).toBeGreaterThanOrEqual(48);
    expect(seniorSpaceScale.touchTarget).toBeGreaterThanOrEqual(56);
  });

  it('keeps the screen edge identical between scales', () => {
    // A physical constraint, not a reading-comfort one.
    expect(seniorSpaceScale.screenPadding).toBe(defaultSpaceScale.screenPadding);
  });
});
