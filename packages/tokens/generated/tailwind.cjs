// GENERATED FILE — DO NOT EDIT.
// 
// Produced by packages/tokens/build/emit.ts from packages/tokens/src/.
// Edit the source, then run:  pnpm --filter @marzi/tokens generate
// CI re-runs the generator and fails if this file differs.


const colors = {
  primary: {
    "50": "#F8F2F5",
    "100": "#F0DBE7",
    "200": "#E2B1CE",
    "300": "#D57BB1",
    "400": "#B62079",
    "500": "#67003D",
    "600": "#570033",
    "700": "#47002A",
    "800": "#33001E",
    "900": "#240015",
    "DEFAULT": "#67003D"
  },
  secondary: {
    "50": "#EDF8F6",
    "100": "#D3EEE8",
    "200": "#AFDED5",
    "300": "#8CCFC1",
    "400": "#6FC3B2",
    "500": "#51B7A2",
    "600": "#3D9986",
    "700": "#2F796A",
    "800": "#22584D",
    "900": "#173A33",
    "DEFAULT": "#51B7A2"
  },
  accent: {
    "50": "#EDF8F6",
    "100": "#D3EEE8",
    "200": "#AFDED5",
    "300": "#8CCFC1",
    "400": "#6FC3B2",
    "500": "#51B7A2",
    "600": "#3D9986",
    "700": "#2F796A",
    "800": "#22584D",
    "900": "#173A33",
    "DEFAULT": "#51B7A2"
  },
  platform: '#0A0A0A',
  success: '#16A34A',
  warning: '#D97706',
  danger: '#DC2626',
  error: '#DC2626',
  sos: '#DC2626',
  info: '#2563EB',
  white: '#FFFFFF',
  black: '#000000',
};

// Semantic names resolved from the CSS custom properties in tokens.css. The
// <alpha-value> placeholder is what lets bg-primary/90 compose an alpha in
// Tailwind 3 — a hex here would make every opacity utility silently inert.
const semanticColors = {
    "background": "hsl(var(--background) / <alpha-value>)",
    "foreground": "hsl(var(--foreground) / <alpha-value>)",
    "border": "hsl(var(--border) / <alpha-value>)",
    "border-strong": "hsl(var(--border-strong) / <alpha-value>)",
    "card": "hsl(var(--card) / <alpha-value>)",
    "card-foreground": "hsl(var(--card-foreground) / <alpha-value>)",
    "card-border": "hsl(var(--card-border) / <alpha-value>)",
    "band": "hsl(var(--band) / <alpha-value>)",
    "band-foreground": "hsl(var(--band-foreground) / <alpha-value>)",
    "band-subtle": "hsl(var(--band-subtle) / <alpha-value>)",
    "popover": "hsl(var(--popover) / <alpha-value>)",
    "popover-foreground": "hsl(var(--popover-foreground) / <alpha-value>)",
    "popover-border": "hsl(var(--popover-border) / <alpha-value>)",
    "primary": "hsl(var(--primary) / <alpha-value>)",
    "primary-foreground": "hsl(var(--primary-foreground) / <alpha-value>)",
    "primary-band-foreground": "hsl(var(--primary-band-foreground) / <alpha-value>)",
    "primary-ink": "hsl(var(--primary-ink) / <alpha-value>)",
    "emphasis": "hsl(var(--emphasis) / <alpha-value>)",
    "emphasis-foreground": "hsl(var(--emphasis-foreground) / <alpha-value>)",
    "link": "hsl(var(--link) / <alpha-value>)",
    "link-hover": "hsl(var(--link-hover) / <alpha-value>)",
    "secondary": "hsl(var(--secondary) / <alpha-value>)",
    "secondary-foreground": "hsl(var(--secondary-foreground) / <alpha-value>)",
    "secondary-ink": "hsl(var(--secondary-ink) / <alpha-value>)",
    "accent": "hsl(var(--accent) / <alpha-value>)",
    "accent-foreground": "hsl(var(--accent-foreground) / <alpha-value>)",
    "platform": "hsl(var(--platform) / <alpha-value>)",
    "platform-foreground": "hsl(var(--platform-foreground) / <alpha-value>)",
    "muted": "hsl(var(--muted) / <alpha-value>)",
    "muted-foreground": "hsl(var(--muted-foreground) / <alpha-value>)",
    "skeleton": "hsl(var(--skeleton) / <alpha-value>)",
    "destructive": "hsl(var(--destructive) / <alpha-value>)",
    "destructive-foreground": "hsl(var(--destructive-foreground) / <alpha-value>)",
    "success": "hsl(var(--success) / <alpha-value>)",
    "success-foreground": "hsl(var(--success-foreground) / <alpha-value>)",
    "warning": "hsl(var(--warning) / <alpha-value>)",
    "warning-foreground": "hsl(var(--warning-foreground) / <alpha-value>)",
    "info": "hsl(var(--info) / <alpha-value>)",
    "info-foreground": "hsl(var(--info-foreground) / <alpha-value>)",
    "input": "hsl(var(--input) / <alpha-value>)",
    "ring": "hsl(var(--ring) / <alpha-value>)",
    "scrim": "hsl(var(--scrim) / <alpha-value>)"
  };

const toneColors = {
    "tone-info": "hsl(var(--tone-info-surface) / <alpha-value>)",
    "tone-info-ink": "hsl(var(--tone-info-ink) / <alpha-value>)",
    "tone-info-border": "hsl(var(--tone-info-border) / <alpha-value>)",
    "tone-progress": "hsl(var(--tone-progress-surface) / <alpha-value>)",
    "tone-progress-ink": "hsl(var(--tone-progress-ink) / <alpha-value>)",
    "tone-progress-border": "hsl(var(--tone-progress-border) / <alpha-value>)",
    "tone-success": "hsl(var(--tone-success-surface) / <alpha-value>)",
    "tone-success-ink": "hsl(var(--tone-success-ink) / <alpha-value>)",
    "tone-success-border": "hsl(var(--tone-success-border) / <alpha-value>)",
    "tone-warning": "hsl(var(--tone-warning-surface) / <alpha-value>)",
    "tone-warning-ink": "hsl(var(--tone-warning-ink) / <alpha-value>)",
    "tone-warning-border": "hsl(var(--tone-warning-border) / <alpha-value>)",
    "tone-danger": "hsl(var(--tone-danger-surface) / <alpha-value>)",
    "tone-danger-ink": "hsl(var(--tone-danger-ink) / <alpha-value>)",
    "tone-danger-border": "hsl(var(--tone-danger-border) / <alpha-value>)",
    "tone-neutral": "hsl(var(--tone-neutral-surface) / <alpha-value>)",
    "tone-neutral-ink": "hsl(var(--tone-neutral-ink) / <alpha-value>)",
    "tone-neutral-border": "hsl(var(--tone-neutral-border) / <alpha-value>)"
  };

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
const fontStack = ['var(--font-sans)', 'Bricolage Grotesque', 'ui-sans-serif', 'system-ui', 'sans-serif'];
const fontFamily = {
  sans: fontStack,
  heading: fontStack,
  body: fontStack,
  display: fontStack,
  ui: fontStack,
};

// NativeWind: each font class names a Bricolage FILE (React Native has no
// weight synthesis), so `font-bold` is the 700 face, not a faux-bold 400.
const nativeFontFamily = {
    "sans": [
      "BricolageGrotesque_400Regular"
    ],
    "body": [
      "BricolageGrotesque_400Regular"
    ],
    "light": [
      "BricolageGrotesque_400Regular"
    ],
    "normal": [
      "BricolageGrotesque_400Regular"
    ],
    "medium": [
      "BricolageGrotesque_500Medium"
    ],
    "semibold": [
      "BricolageGrotesque_600SemiBold"
    ],
    "bold": [
      "BricolageGrotesque_700Bold"
    ],
    "extrabold": [
      "BricolageGrotesque_800ExtraBold"
    ],
    "heading": [
      "BricolageGrotesque_700Bold"
    ],
    "display": [
      "BricolageGrotesque_800ExtraBold"
    ]
  };

const spacing = {
    "xs": "0.25rem",
    "sm": "0.5rem",
    "md": "0.75rem",
    "base": "1rem",
    "lg": "1.25rem",
    "xl": "1.5rem",
    "2xl": "1.75rem",
    "3xl": "2rem",
    "4xl": "2.5rem",
    "5xl": "3rem"
  };

const nativeSpacing = {
    "xs": 4,
    "sm": 8,
    "md": 12,
    "base": 16,
    "lg": 20,
    "xl": 24,
    "2xl": 28,
    "3xl": 32,
    "4xl": 40,
    "5xl": 48
  };

const borderRadius = {
    "sm": 8,
    "md": 12,
    "lg": 16,
    "xl": 20,
    "2xl": 24,
    "full": 9999
  };

const fontSize = {
    "xs": "0.75rem",
    "sm": "0.875rem",
    "base": "1rem",
    "lg": "1.125rem",
    "xl": "1.25rem",
    "2xl": "1.375rem",
    "3xl": "1.625rem",
    "4xl": "2rem"
  };

// Web theme: ROLE keys only. Redefining Tailwind's own sm/md/lg/xl/2xl radius
// or text sizes would silently change thousands of existing admin-web classes.
const webBorderRadius = {
    "control": "0.75rem",
    "card": "1rem",
    "media": "0.75rem",
    "panel": "1.5rem",
    "sheet": "1.5rem",
    "badge": "9999px",
    "pill": "9999px"
  };

const webBoxShadow = {
    "card": "0 1px 2px 0 rgb(29 22 26 / 0.06), 0 1px 3px 0 rgb(29 22 26 / 0.05)",
    "card-raised": "0 10px 15px -3px rgb(29 22 26 / 0.10), 0 4px 6px -4px rgb(29 22 26 / 0.08)",
    "cta": "0 4px 6px -1px rgb(29 22 26 / 0.12), 0 2px 4px -2px rgb(29 22 26 / 0.10)",
    "sheet": "0 -8px 24px -6px rgb(29 22 26 / 0.18)"
  };

/** `text-body`, `text-title-1`, …: size with its line height, tracking and weight. */
const webTextRoles = {
    "display": [
      "2rem",
      {
        "lineHeight": "1.15",
        "fontWeight": "800",
        "letterSpacing": "-0.5px"
      }
    ],
    "title-1": [
      "1.625rem",
      {
        "lineHeight": "1.2",
        "fontWeight": "700"
      }
    ],
    "title-2": [
      "1.375rem",
      {
        "lineHeight": "1.25",
        "fontWeight": "700"
      }
    ],
    "title-3": [
      "1.25rem",
      {
        "lineHeight": "1.3",
        "fontWeight": "600"
      }
    ],
    "headline": [
      "1.125rem",
      {
        "lineHeight": "1.35",
        "fontWeight": "600"
      }
    ],
    "body": [
      "1rem",
      {
        "lineHeight": "1.5",
        "fontWeight": "400"
      }
    ],
    "bodyStrong": [
      "1rem",
      {
        "lineHeight": "1.5",
        "fontWeight": "600"
      }
    ],
    "label": [
      "1rem",
      {
        "lineHeight": "1.3",
        "fontWeight": "700"
      }
    ],
    "caption": [
      "0.875rem",
      {
        "lineHeight": "1.45",
        "fontWeight": "400"
      }
    ],
    "overline": [
      "0.75rem",
      {
        "lineHeight": "1.3",
        "fontWeight": "700",
        "letterSpacing": "0.8px"
      }
    ],
    "numeric": [
      "1rem",
      {
        "lineHeight": "1.4",
        "fontWeight": "600"
      }
    ]
  };

const fontWeight = {
    "regular": "400",
    "medium": "500",
    "semibold": "600",
    "bold": "700"
  };

const transitionTimingFunction = { 'out-marzi': 'cubic-bezier(0.22, 1, 0.36, 1)' };

const transitionDuration = {
  fast: '200ms',
  base: '300ms',
  reveal: '500ms',
};

/** Press and hover feedback, from the motion presets: `active:scale-press`. */
const scale = {
    "press": "0.98",
    "hover": "1.02"
  };

/** Spread into `theme.extend` in a Tailwind 3 config. */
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
// properties: `hsl(var(--primary))` is an unparseable string on a device and
// the style is silently dropped. Dark mode on native comes from the
// `dark:` variant NativeWind compiles, not from re-pointing a variable.
const nativeSemanticColors = {
    "background": "#FEF9F1",
    "foreground": "#1D161A",
    "border": "#DFD8DC",
    "border-strong": "#776971",
    "card": "#FFFFFF",
    "card-foreground": "#1D161A",
    "card-border": "#F0E6EC",
    "band": "#F4E7CD",
    "band-foreground": "#1D161A",
    "band-subtle": "#F9F2E4",
    "popover": "#FFFFFF",
    "popover-foreground": "#1D161A",
    "popover-border": "#F0E6EC",
    "primary": "#67003D",
    "primary-foreground": "#FFFFFF",
    "primary-band-foreground": "#F4E7CD",
    "primary-ink": "#67003D",
    "emphasis": "#A31C50",
    "emphasis-foreground": "#FFFFFF",
    "link": "#67003D",
    "link-hover": "#A31C50",
    "secondary": "#51B7A2",
    "secondary-foreground": "#1D161A",
    "secondary-ink": "#22584D",
    "accent": "#51B7A2",
    "accent-foreground": "#1D161A",
    "platform": "#0A0A0A",
    "platform-foreground": "#FFFFFF",
    "muted": "#F2E7DA",
    "muted-foreground": "#5D5158",
    "skeleton": "#F2E7DA",
    "destructive": "#DC2626",
    "destructive-foreground": "#FFFFFF",
    "success": "#16A34A",
    "success-foreground": "#FFFFFF",
    "warning": "#D97706",
    "warning-foreground": "#000000",
    "info": "#2563EB",
    "info-foreground": "#FFFFFF",
    "input": "#776971",
    "ring": "#67003D",
    "scrim": "#1D161A"
  };

const nativeToneColors = {
    "tone-info": "#E8F0FE",
    "tone-info-ink": "#1D4ED8",
    "tone-info-border": "#C3D9FD",
    "tone-progress": "#FBF1D9",
    "tone-progress-ink": "#8A5A00",
    "tone-progress-border": "#F2DEAC",
    "tone-success": "#E7F4EC",
    "tone-success-ink": "#146C34",
    "tone-success-border": "#C6E5D2",
    "tone-warning": "#FEF3C7",
    "tone-warning-ink": "#92400E",
    "tone-warning-border": "#FCE1A2",
    "tone-danger": "#FCE9EE",
    "tone-danger-ink": "#B91C1C",
    "tone-danger-border": "#F7CBD5",
    "tone-neutral": "#F2F2F3",
    "tone-neutral-ink": "#525252",
    "tone-neutral-border": "#E0E0E2"
  };

/** The same, but with the React Native font files and numeric spacing. */
const nativewindThemeExtend = {
  colors: { ...withRamps(colors, nativeSemanticColors), ...nativeToneColors },
  fontFamily: nativeFontFamily,
  spacing: nativeSpacing,
  borderRadius: { ...borderRadius, ...{
    "control": 12,
    "card": 16,
    "media": 12,
    "panel": 24,
    "sheet": 24,
    "badge": 9999,
    "pill": 9999
  } },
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
