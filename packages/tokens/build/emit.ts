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

import { PLATFORM, WARM, brandGradient, neutral, primary, secondary, status } from '../src/brand';
import { hslTriplet } from '../src/color';
import {
  EASE_OUT,
  EASE_OUT_CSS,
  REVEAL_DISTANCE,
  REVEAL_STAGGER,
  duration,
  durationMs,
  motionPresets,
} from '../src/motion';
import { shadow } from '../src/elevation';
import {
  dark,
  darkSenior,
  elevation,
  light,
  lightSenior,
  opaqueButtonBorderIntensity,
  tonesDark,
  tonesLight,
} from '../src/semantic';
import {
  defaultSpaceScale,
  radius,
  radiusRoles,
  seniorSpaceScale,
  spacing,
  webSpacing,
} from '../src/space';
import {
  BRICOLAGE,
  defaultFontScale,
  families,
  nativeFontFamilies,
  scriptTypography,
  seniorFontScale,
  textRoles,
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

/** Only the roles that `next` changes relative to `base`. */
function diff(next: Record<string, string>, base: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(next).filter(([k, v]) => base[k] !== v));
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

/* Senior scale (the in-app Care portal sets data-scale="senior"): stronger
   secondary text and control borders, same surfaces. */
[data-scale="senior"] {
${cssVars(diff(lightSenior, light))}
}

.dark [data-scale="senior"],
[data-scale="senior"].dark {
${cssVars(diff(darkSenior, dark))}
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

// next/font sets --font-sans on <html>; the family name is the fallback.
const fontStack = ['var(--font-sans)', '${families.sans}', 'ui-sans-serif', 'system-ui', 'sans-serif'];
const fontFamily = {
  sans: fontStack,
  heading: fontStack,
  body: fontStack,
  display: fontStack,
  ui: fontStack,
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

// Web theme: ROLE keys only. Redefining Tailwind's own sm/md/lg/xl/2xl radius
// or text sizes would silently change thousands of existing admin-web classes.
const webBorderRadius = ${j(
    Object.fromEntries(
      Object.entries(radiusRoles).map(([k, v]) => [k, v >= 9999 ? '9999px' : `${v / 16}rem`]),
    ),
  )};

const webBoxShadow = ${j({
    card: shadow.card.web,
    'card-raised': shadow.cardRaised.web,
    cta: shadow.cta.web,
    sheet: shadow.sheet.web,
  })};

/** \`text-body\`, \`text-title-1\`, …: size with its line height, tracking and weight. */
const webTextRoles = ${j(
    Object.fromEntries(
      Object.entries(textRoles).map(([name, r]) => [
        name.replace(/([a-z])([0-9])/, '$1-$2'),
        [
          `${defaultFontScale[r.size] / 16}rem`,
          {
            lineHeight: String(r.lineHeight),
            fontWeight: String(r.weight),
            ...('letterSpacing' in r ? { letterSpacing: `${r.letterSpacing}px` } : {}),
          },
        ],
      ]),
    ),
  )};

const fontWeight = ${j(weights)};

const transitionTimingFunction = { 'out-marzi': '${EASE_OUT_CSS}' };

const transitionDuration = {
  fast: '${duration.fast * 1000}ms',
  base: '${duration.base * 1000}ms',
  reveal: '${duration.reveal * 1000}ms',
};

/** Press and hover feedback, from the motion presets: \`active:scale-press\`. */
const scale = ${j({
    press: String(motionPresets.pressScale),
    hover: String(motionPresets.hoverScaleWeb),
  })};

/** Spread into \`theme.extend\` in a Tailwind 3 config. */
const tailwindThemeExtend = {
  colors: { ...withRamps(colors, semanticColors), ...toneColors },
  fontFamily,
  spacing,
  borderRadius: webBorderRadius,
  boxShadow: webBoxShadow,
  fontSize: webTextRoles,
  fontWeight,
  transitionTimingFunction,
  transitionDuration,
  scale,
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
  borderRadius: { ...borderRadius, ...${j(radiusRoles)} },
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

/** Senior scale: stronger secondary text and control borders, same surfaces. */
export const paletteSenior = ${j(lightSenior)} as const;

export const paletteDarkSenior = ${j(darkSenior)} as const;

/** Scheme × scale; TokensProvider picks one at runtime. */
export const palettes = {
  light: palette,
  lightSenior: paletteSenior,
  dark: paletteDark,
  darkSenior: paletteDarkSenior,
} as const;

/** The website's warm surfaces. Prefer the semantic roles above. */
export const warm = ${j(WARM)} as const;

/** The brand gradient, light → dark, for full-bleed heroes. */
export const brandGradient = ${j(brandGradient)} as const;

export const tones: Record<Tone, ToneColors> = ${j(tonesLight)};

export const tonesDarkResolved: Record<Tone, ToneColors> = ${j(tonesDark)};

export const ramps = {
  primary: ${j(primary)},
  secondary: ${j(secondary)},
  neutral: ${j(neutral)},
} as const;

/** Shadows (iOS fields + Android elevation), by role. */
export const shadows = ${j(Object.fromEntries(Object.entries(shadow).map(([k, v]) => [k, v.native])))} as const;

/** Radius by role: control, card, media, panel, sheet, badge, pill. */
export const radiusRoles = ${j(radiusRoles)} as const;

/** Text roles; sizes resolve from the active scale (defaultTokens / seniorTokens). */
export const textRoles = ${j(textRoles)} as const;

export type TextRoleName = keyof typeof textRoles;

/** Indic scripts keep the system face with taller lines (Bricolage has no Indic glyphs). */
export const scriptTypography = ${j(scriptTypography)} as const;

/** Bricolage Grotesque files; also the \`fontFamily\` names on both platforms. */
export const BRICOLAGE = ${j(BRICOLAGE)} as const;

/** The Bricolage file for a weight (each weight is its own family on React Native). */
export function fontForWeight(weight: number | string | undefined | null): string {
  let n = 400;
  if (weight === 'bold') n = 700;
  else if (weight != null && weight !== 'normal') n = Number(weight) || 400;
  if (n >= 750) return BRICOLAGE.extrabold;
  if (n >= 650) return BRICOLAGE.bold;
  if (n >= 550) return BRICOLAGE.semibold;
  if (n >= 450) return BRICOLAGE.medium;
  return BRICOLAGE.regular;
}

/** Press, hover and sheet timings (v2). Nothing exceeds motion.durationMs.max. */
export const motionPresets = ${j(motionPresets)} as const;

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

const OUTPUTS: Record<string, () => string> = {
  'tokens.css': emitCss,
  'tailwind.cjs': emitTailwind,
  'native.ts': emitNative,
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
