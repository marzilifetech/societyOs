/**
 * Emits the three consumable forms of the tokens, from the one source in src/.
 *
 *   generated/tokens.css    :root / .dark HSL custom properties   (admin-web)
 *   generated/tailwind.cjs  a Tailwind 3 theme.extend             (all three apps)
 *   generated/native.ts     plain numbers/strings for RN          (ui-native)
 *
 * WHY THREE FILES AND NOT ONE RUNTIME IMPORT
 * `.npmrc` sets node-linker=hoisted + shamefully-hoist=true (required for
 * Amplify's SSR packaging of admin-web), Metro cannot run a TypeScript build
 * step during an Expo build, and a Tailwind config is loaded by plain `require`
 * before any transpiler is in play. So the outputs are committed, and CI
 * re-runs this script with --check and fails on a diff.
 *
 * WHY NOT TAILWIND v4
 * The public website uses `@theme inline`, which is v4-only. admin-web is
 * Tailwind 3.4 and both Expo apps are NativeWind 4.1.23, which requires
 * Tailwind 3.x. So v3 is the common denominator: `:root` custom properties plus
 * a v3 theme.extend that reads them as `hsl(var(--primary) / <alpha-value>)`.
 * Same semantic names, same `/90` opacity behaviour, same dark-mode story, no
 * migration. See docs/guidelines/ARCHITECTURE.md §3.2.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { PLATFORM, primary, secondary, status } from '../src/brand';
import { hslTriplet } from '../src/color';
import {
  legacyColors,
  legacyFontFamilies,
  legacyRadius,
  legacySemantic,
  legacySpacing,
  legacyTailwindFontFamily,
} from '../src/legacy';
import {
  EASE_OUT,
  EASE_OUT_CSS,
  REVEAL_DISTANCE,
  REVEAL_STAGGER,
  duration,
  durationMs,
} from '../src/motion';
import {
  dark,
  elevation,
  light,
  opaqueButtonBorderIntensity,
  tonesDark,
  tonesLight,
} from '../src/semantic';
import { defaultSpaceScale, radius, seniorSpaceScale, spacing, webSpacing } from '../src/space';
import {
  defaultFontScale,
  families,
  nativeFontFamilies,
  seniorFontScale,
  webFontSize,
  weights,
} from '../src/typography';

const OUT_DIR = join(__dirname, '..', 'generated');

const BANNER = (ext: string): string => {
  const open = ext === 'css' ? '/*' : '//';
  const close = ext === 'css' ? ' */' : '';
  const l = (s: string): string => (ext === 'css' ? `   ${s}` : `${open} ${s}${close}`);
  return [
    ext === 'css'
      ? '/* GENERATED FILE — DO NOT EDIT.'
      : `${open} GENERATED FILE — DO NOT EDIT.${close}`,
    l(''),
    l('Produced by packages/tokens/build/emit.ts from packages/tokens/src/.'),
    l('Edit the source, then run:  pnpm --filter @marzi/tokens generate'),
    l('CI re-runs the generator and fails if this file differs.'),
    ext === 'css' ? '*/' : '',
  ]
    .filter((s) => s !== '' || ext !== 'css')
    .join('\n');
};

/** The semantic names, as `--name: h s% l%` custom properties. */
function cssVars(palette: Record<string, string>, indent = '  '): string {
  return Object.entries(palette)
    .map(([name, hex]) => `${indent}--${name}: ${hslTriplet(hex)};`)
    .join('\n');
}

function toneVars(tones: typeof tonesLight, indent = '  '): string {
  return Object.entries(tones)
    .flatMap(([tone, c]) => [
      `${indent}--tone-${tone}-surface: ${hslTriplet(c.surface)};`,
      `${indent}--tone-${tone}-ink: ${hslTriplet(c.ink)};`,
      `${indent}--tone-${tone}-border: ${hslTriplet(c.border)};`,
    ])
    .join('\n');
}

/**
 * The derived-border declarations. The first line is a fallback for browsers
 * without relative colour syntax; the second overrides it where `hsl(from …)`
 * is supported. Both are emitted on purpose — this is progressive enhancement,
 * not a duplicate.
 */
function derivedBorders(names: string[], indent = '  '): string {
  return names
    .flatMap((n) => [
      `${indent}--${n}-border: hsl(var(--${n}));`,
      `${indent}--${n}-border: hsl(`,
      `${indent}    from hsl(var(--${n})) h s calc(l + var(--opaque-button-border-intensity)) / alpha`,
      `${indent}  );`,
    ])
    .join('\n');
}

const DERIVED = ['primary', 'secondary', 'accent', 'muted', 'destructive', 'success', 'warning'];

function emitCss(): string {
  return `${BANNER('css')}

:root {
${cssVars(light)}

${toneVars(tonesLight)}

  --elevate-1: ${elevation.light[1]};
  --elevate-2: ${elevation.light[2]};
  --opaque-button-border-intensity: ${opaqueButtonBorderIntensity.light};

  --radius: ${radius.md / 16}rem;
  --ease-out: ${EASE_OUT_CSS};
  --duration-fast: ${duration.fast}s;
  --duration-base: ${duration.base}s;
  --duration-reveal: ${duration.reveal}s;
  --reveal-distance: ${REVEAL_DISTANCE}px;
  --reveal-stagger: ${REVEAL_STAGGER}s;

${derivedBorders(DERIVED)}
}

.dark {
${cssVars(dark)}

${toneVars(tonesDark)}

  --elevate-1: ${elevation.dark[1]};
  --elevate-2: ${elevation.dark[2]};
  --opaque-button-border-intensity: ${opaqueButtonBorderIntensity.dark};

${derivedBorders(DERIVED)}
}

/* Every animation stops for a reader who asked it to. The end state is applied
   immediately rather than played faster — a shortened animation is still
   movement, and movement is the thing being opted out of. */
@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
    scroll-behavior: auto !important;
  }
}
`;
}

const j = (v: unknown): string => JSON.stringify(v, null, 2).replace(/\n/g, '\n  ');

function emitTailwind(): string {
  /** `hsl(var(--x) / <alpha-value>)` is what makes `bg-primary/90` work in v3. */
  const semanticColors = Object.fromEntries(
    Object.keys(light).map((n) => [n, `hsl(var(--${n}) / <alpha-value>)`]),
  );
  const toneColors = Object.fromEntries(
    Object.keys(tonesLight).flatMap((t) => [
      [`tone-${t}`, `hsl(var(--tone-${t}-surface) / <alpha-value>)`],
      [`tone-${t}-ink`, `hsl(var(--tone-${t}-ink) / <alpha-value>)`],
      [`tone-${t}-border`, `hsl(var(--tone-${t}-border) / <alpha-value>)`],
    ]),
  );

  return `${BANNER('cjs')}

const colors = {
  primary: ${j({ ...primary, DEFAULT: primary[500] })},
  secondary: ${j({ ...secondary, DEFAULT: secondary[500] })},
  accent: ${j({ ...secondary, DEFAULT: secondary[500] })},
  platform: '${PLATFORM}',
  success: '${status.success}',
  warning: '${status.warning}',
  danger: '${status.danger}',
  error: '${status.danger}',
  sos: '${status.danger}',
  info: '${status.info}',
  white: '#FFFFFF',
  black: '#000000',
};

// Semantic names resolved from the CSS custom properties in tokens.css. The
// <alpha-value> placeholder is what lets bg-primary/90 compose an alpha in
// Tailwind 3 — a hex here would make every opacity utility silently inert.
const semanticColors = ${j(semanticColors)};

const toneColors = ${j(toneColors)};

/**
 * Semantic names that match a ramp (primary, secondary, accent) become the
 * ramp's DEFAULT instead of replacing it. A plain spread swapped the whole
 * 50-900 object for one string, and every bg-primary-500 class compiled to
 * nothing.
 */
function withRamps(ramps, semantic) {
  const out = { ...ramps };
  for (const [name, value] of Object.entries(semantic)) {
    const ramp = out[name];
    out[name] = ramp && typeof ramp === 'object' ? { ...ramp, DEFAULT: value } : value;
  }
  return out;
}

const fontFamily = {
  heading: ['${families.heading}'],
  body: ['${families.body}'],
  display: ['${families.display}'],
  ui: ['${families.ui}'],
  sans: ['${families.body}'],
};

const nativeFontFamily = {
  sans: ['${nativeFontFamilies.latoRegular}'],
  medium: ['${nativeFontFamilies.latoRegular}'],
  semibold: ['${nativeFontFamilies.montserratSemiBold}'],
  bold: ['${nativeFontFamilies.montserratBold}'],
  heading: ['${nativeFontFamilies.montserratBold}'],
  body: ['${nativeFontFamilies.latoRegular}'],
  display: ['${nativeFontFamilies.playfairBold}'],
};

const spacing = ${j(webSpacing)};

const nativeSpacing = ${j(spacing)};

const borderRadius = ${j(radius)};

const fontSize = ${j(webFontSize)};

const fontWeight = ${j(weights)};

const transitionTimingFunction = { 'ease-out-marzi': '${EASE_OUT_CSS}' };

const transitionDuration = {
  fast: '${duration.fast * 1000}ms',
  base: '${duration.base * 1000}ms',
  reveal: '${duration.reveal * 1000}ms',
};

/** Spread into \`theme.extend\` in a Tailwind 3 config. */
const tailwindThemeExtend = {
  colors: { ...withRamps(colors, semanticColors), ...toneColors },
  fontFamily,
  spacing,
  borderRadius,
  fontSize,
  fontWeight,
  transitionTimingFunction,
  transitionDuration,
};

// Semantic names RESOLVED to hex for React Native, which has no CSS custom
// properties: \`hsl(var(--primary))\` is an unparseable string on a device and
// the style is silently dropped. Dark mode on native comes from the
// \`dark:\` variant NativeWind compiles, not from re-pointing a variable.
const nativeSemanticColors = ${j(light)};

const nativeToneColors = ${j(
    Object.fromEntries(
      Object.entries(tonesLight).flatMap(([t, c]) => [
        [`tone-${t}`, c.surface],
        [`tone-${t}-ink`, c.ink],
        [`tone-${t}-border`, c.border],
      ]),
    ),
  )};

/** The same, but with the React Native font files and numeric spacing. */
const nativewindThemeExtend = {
  colors: { ...withRamps(colors, nativeSemanticColors), ...nativeToneColors },
  fontFamily: nativeFontFamily,
  spacing: nativeSpacing,
  borderRadius,
  fontWeight,
};

module.exports = {
  colors,
  semanticColors,
  toneColors,
  nativeSemanticColors,
  nativeToneColors,
  fontFamily,
  nativeFontFamily,
  spacing,
  nativeSpacing,
  borderRadius,
  fontSize,
  fontWeight,
  tailwindThemeExtend,
  nativewindThemeExtend,
};
`;
}

function emitNative(): string {
  const scale = (
    fonts: typeof defaultFontScale,
    space: typeof defaultSpaceScale,
  ): Record<string, unknown> => ({
    ...fonts,
    ...space,
    fontWeight: weights,
    lineHeight: fonts.lineHeightBase,

    radiusSm: radius.sm,
    radiusMd: radius.md,
    radiusLg: radius.lg,
    radiusXl: radius.xl,
    radiusFull: radius.full,
  });

  return `${BANNER('ts')}

import type { Tone, ToneColors } from '../src/semantic';

/** Resolved hex values. React Native has no CSS custom properties. */
export const palette = ${j(light)} as const;

export const paletteDark = ${j(dark)} as const;

export const tones: Record<Tone, ToneColors> = ${j(tonesLight)};

export const tonesDarkResolved: Record<Tone, ToneColors> = ${j(tonesDark)};

export const ramps = {
  primary: ${j(primary)},
  secondary: ${j(secondary)},
} as const;

export const fonts = ${j(nativeFontFamilies)} as const;

export const spacing = ${j(spacing)} as const;

export const radius = ${j(radius)} as const;

export const motion = {
  easeOut: [${EASE_OUT.join(', ')}] as const,
  durationMs: ${j(durationMs)},
  revealDistance: ${REVEAL_DISTANCE},
  revealStaggerMs: ${Math.round(REVEAL_STAGGER * 1000)},
} as const;

/**
 * The two scales. useTokens() in @marzi/ui-native returns one of these based
 * on the runtime seniorMode flag — which is why ui-native is StyleSheet-based
 * and not NativeWind-based. See docs/guidelines/DESIGN-SYSTEM.md §6.
 */
// NOT \`as const\`. With literal types, \`seniorTokens: typeof defaultTokens\`
// demands fontXs be exactly 12 — so the senior scale, whose whole job is to be
// bigger, fails to typecheck. The numbers want to be \`number\`.
export const defaultTokens = ${j(scale(defaultFontScale, defaultSpaceScale))};

export type TokenScale = typeof defaultTokens;

export const seniorTokens: TokenScale = ${j(scale(seniorFontScale, seniorSpaceScale))};
`;
}

/**
 * The frozen Brandbook-V4 values, as CommonJS.
 *
 * `packages/theme/tailwind.js` is loaded by plain `require` from a Tailwind
 * config, before any transpiler is in play, so it cannot read src/legacy.ts.
 * Rather than let that file go back to being a hand-copied mirror — which is
 * exactly how it drifted the first time — the legacy surface is emitted here
 * from the same source the TypeScript consumers use.
 *
 * This file disappears with src/legacy.ts, once the last #821A52 call site is
 * migrated.
 */
function emitLegacyCjs(): string {
  return `${BANNER('cjs')}

// The frozen Brandbook-V4 surface. Burgundy #821A52 / aqua #49CDAD.
// New code wants ./tailwind (canonical #67003D / #51B7A2), not this.

const legacyColors = ${j(legacyColors)};

const legacySemantic = ${j(legacySemantic)};

const legacyFontFamilies = ${j(legacyFontFamilies)};

const legacyTailwindFontFamily = ${j(legacyTailwindFontFamily)};

const legacySpacing = ${j(legacySpacing)};

const legacyRadius = ${j(legacyRadius)};

module.exports = {
  legacyColors,
  legacySemantic,
  legacyFontFamilies,
  legacyTailwindFontFamily,
  legacySpacing,
  legacyRadius,
};
`;
}

const OUTPUTS: Record<string, () => string> = {
  'tokens.css': emitCss,
  'tailwind.cjs': emitTailwind,
  'native.ts': emitNative,
  'legacy.cjs': emitLegacyCjs,
};

function main(): void {
  const check = process.argv.includes('--check');
  const files: Record<string, string> = {};
  for (const [name, fn] of Object.entries(OUTPUTS)) files[name] = fn();

  if (!existsSync(OUT_DIR)) mkdirSync(OUT_DIR, { recursive: true });

  const stale: string[] = [];
  for (const [name, content] of Object.entries(files)) {
    const path = join(OUT_DIR, name);
    const current = existsSync(path) ? readFileSync(path, 'utf8') : null;
    if (current === content) continue;
    if (check) {
      stale.push(name);
      continue;
    }
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content, 'utf8');
    process.stdout.write(`${current === null ? 'created' : 'updated'} generated/${name}\n`);
  }

  if (check) {
    if (stale.length > 0) {
      process.stderr.write(
        `::error::packages/tokens/generated is stale (${stale.join(', ')}) — ` +
          `run 'pnpm --filter @marzi/tokens generate' and commit the result.\n`,
      );
      process.exit(1);
    }
    process.stdout.write('tokens: generated files are up to date\n');
    return;
  }

  process.stdout.write('tokens: generated\n');
}

main();
