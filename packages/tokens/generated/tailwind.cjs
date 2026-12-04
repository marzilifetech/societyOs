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
    "card": "hsl(var(--card) / <alpha-value>)",
    "card-foreground": "hsl(var(--card-foreground) / <alpha-value>)",
    "card-border": "hsl(var(--card-border) / <alpha-value>)",
    "popover": "hsl(var(--popover) / <alpha-value>)",
    "popover-foreground": "hsl(var(--popover-foreground) / <alpha-value>)",
    "popover-border": "hsl(var(--popover-border) / <alpha-value>)",
    "primary": "hsl(var(--primary) / <alpha-value>)",
    "primary-foreground": "hsl(var(--primary-foreground) / <alpha-value>)",
    "secondary": "hsl(var(--secondary) / <alpha-value>)",
    "secondary-foreground": "hsl(var(--secondary-foreground) / <alpha-value>)",
    "accent": "hsl(var(--accent) / <alpha-value>)",
    "accent-foreground": "hsl(var(--accent-foreground) / <alpha-value>)",
    "platform": "hsl(var(--platform) / <alpha-value>)",
    "platform-foreground": "hsl(var(--platform-foreground) / <alpha-value>)",
    "muted": "hsl(var(--muted) / <alpha-value>)",
    "muted-foreground": "hsl(var(--muted-foreground) / <alpha-value>)",
    "destructive": "hsl(var(--destructive) / <alpha-value>)",
    "destructive-foreground": "hsl(var(--destructive-foreground) / <alpha-value>)",
    "success": "hsl(var(--success) / <alpha-value>)",
    "success-foreground": "hsl(var(--success-foreground) / <alpha-value>)",
    "warning": "hsl(var(--warning) / <alpha-value>)",
    "warning-foreground": "hsl(var(--warning-foreground) / <alpha-value>)",
    "info": "hsl(var(--info) / <alpha-value>)",
    "info-foreground": "hsl(var(--info-foreground) / <alpha-value>)",
    "input": "hsl(var(--input) / <alpha-value>)",
    "ring": "hsl(var(--ring) / <alpha-value>)"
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

const fontFamily = {
  heading: ['Montserrat'],
  body: ['Lato'],
  display: ['Playfair Display'],
  ui: ['Plus Jakarta Sans'],
  sans: ['Lato'],
};

const nativeFontFamily = {
  sans: ['Lato_400Regular'],
  medium: ['Lato_400Regular'],
  semibold: ['Montserrat_600SemiBold'],
  bold: ['Montserrat_700Bold'],
  heading: ['Montserrat_700Bold'],
  body: ['Lato_400Regular'],
  display: ['PlayfairDisplay_700Bold'],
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

const fontWeight = {
    "regular": "400",
    "medium": "500",
    "semibold": "600",
    "bold": "700"
  };

const transitionTimingFunction = { 'ease-out-marzi': 'cubic-bezier(0.22, 1, 0.36, 1)' };

const transitionDuration = {
  fast: '200ms',
  base: '300ms',
  reveal: '500ms',
};

/** Spread into `theme.extend` in a Tailwind 3 config. */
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
// properties: `hsl(var(--primary))` is an unparseable string on a device and
// the style is silently dropped. Dark mode on native comes from the
// `dark:` variant NativeWind compiles, not from re-pointing a variable.
const nativeSemanticColors = {
    "background": "#FFFFFF",
    "foreground": "#000000",
    "border": "#D9D9D9",
    "card": "#FAFAFA",
    "card-foreground": "#000000",
    "card-border": "#E6E6E6",
    "popover": "#FFFFFF",
    "popover-foreground": "#000000",
    "popover-border": "#E6E6E6",
    "primary": "#67003D",
    "primary-foreground": "#FFFFFF",
    "secondary": "#51B7A2",
    "secondary-foreground": "#000000",
    "accent": "#51B7A2",
    "accent-foreground": "#000000",
    "platform": "#0A0A0A",
    "platform-foreground": "#FFFFFF",
    "muted": "#E6E6E6",
    "muted-foreground": "#666666",
    "destructive": "#DC2626",
    "destructive-foreground": "#FFFFFF",
    "success": "#16A34A",
    "success-foreground": "#FFFFFF",
    "warning": "#D97706",
    "warning-foreground": "#000000",
    "info": "#2563EB",
    "info-foreground": "#FFFFFF",
    "input": "#D9D9D9",
    "ring": "#67003D"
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
