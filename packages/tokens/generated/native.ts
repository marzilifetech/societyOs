// GENERATED FILE — DO NOT EDIT.
// 
// Produced by packages/tokens/build/emit.ts from packages/tokens/src/.
// Edit the source, then run:  pnpm --filter @marzi/tokens generate
// CI re-runs the generator and fails if this file differs.


import type { Tone, ToneColors } from '../src/semantic';

/** Resolved hex values. React Native has no CSS custom properties. */
export const palette = {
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
  } as const;

export const paletteDark = {
    "background": "#000000",
    "foreground": "#FFFFFF",
    "border": "#333333",
    "card": "#141414",
    "card-foreground": "#FFFFFF",
    "card-border": "#262626",
    "popover": "#141414",
    "popover-foreground": "#FFFFFF",
    "popover-border": "#2E2E2E",
    "primary": "#67003D",
    "primary-foreground": "#FFFFFF",
    "secondary": "#51B7A2",
    "secondary-foreground": "#000000",
    "accent": "#51B7A2",
    "accent-foreground": "#000000",
    "platform": "#FFFFFF",
    "platform-foreground": "#000000",
    "muted": "#262626",
    "muted-foreground": "#999999",
    "destructive": "#DC2626",
    "destructive-foreground": "#FFFFFF",
    "success": "#16A34A",
    "success-foreground": "#FFFFFF",
    "warning": "#D97706",
    "warning-foreground": "#000000",
    "info": "#2563EB",
    "info-foreground": "#FFFFFF",
    "input": "#404040",
    "ring": "#67003D"
  } as const;

export const tones: Record<Tone, ToneColors> = {
    "info": {
      "surface": "#E8F0FE",
      "ink": "#1D4ED8",
      "border": "#C3D9FD"
    },
    "progress": {
      "surface": "#FBF1D9",
      "ink": "#8A5A00",
      "border": "#F2DEAC"
    },
    "success": {
      "surface": "#E7F4EC",
      "ink": "#146C34",
      "border": "#C6E5D2"
    },
    "warning": {
      "surface": "#FEF3C7",
      "ink": "#92400E",
      "border": "#FCE1A2"
    },
    "danger": {
      "surface": "#FCE9EE",
      "ink": "#B91C1C",
      "border": "#F7CBD5"
    },
    "neutral": {
      "surface": "#F2F2F3",
      "ink": "#525252",
      "border": "#E0E0E2"
    }
  };

export const tonesDarkResolved: Record<Tone, ToneColors> = {
    "info": {
      "surface": "#13233D",
      "ink": "#93B4FD",
      "border": "#1E3A66"
    },
    "progress": {
      "surface": "#302409",
      "ink": "#F5C86B",
      "border": "#4A3810"
    },
    "success": {
      "surface": "#10281A",
      "ink": "#7CD6A0",
      "border": "#1B4229"
    },
    "warning": {
      "surface": "#2E2208",
      "ink": "#F6C96B",
      "border": "#4A370F"
    },
    "danger": {
      "surface": "#2E1114",
      "ink": "#F49A9A",
      "border": "#4A1C20"
    },
    "neutral": {
      "surface": "#1C1C1E",
      "ink": "#A3A3A3",
      "border": "#2E2E30"
    }
  };

export const ramps = {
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
    "900": "#240015"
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
    "900": "#173A33"
  },
} as const;

export const fonts = {
    "montserratRegular": "Montserrat_400Regular",
    "montserratMedium": "Montserrat_500Medium",
    "montserratSemiBold": "Montserrat_600SemiBold",
    "montserratBold": "Montserrat_700Bold",
    "latoRegular": "Lato_400Regular",
    "latoBold": "Lato_700Bold",
    "playfairMedium": "PlayfairDisplay_500Medium",
    "playfairSemiBold": "PlayfairDisplay_600SemiBold",
    "playfairBold": "PlayfairDisplay_700Bold"
  } as const;

export const spacing = {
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
  } as const;

export const radius = {
    "sm": 8,
    "md": 12,
    "lg": 16,
    "xl": 20,
    "2xl": 24,
    "full": 9999
  } as const;

export const motion = {
  easeOut: [0.22, 1, 0.36, 1] as const,
  durationMs: {
    "instant": 120,
    "fast": 200,
    "base": 300,
    "reveal": 500,
    "max": 700
  },
  revealDistance: 20,
  revealStaggerMs: 80,
} as const;

/**
 * The two scales. useTokens() in @marzi/ui-native returns one of these based
 * on the runtime seniorMode flag — which is why ui-native is StyleSheet-based
 * and not NativeWind-based. See docs/guidelines/DESIGN-SYSTEM.md §6.
 */
// NOT `as const`. With literal types, `seniorTokens: typeof defaultTokens`
// demands fontXs be exactly 12 — so the senior scale, whose whole job is to be
// bigger, fails to typecheck. The numbers want to be `number`.
export const defaultTokens = {
    "fontXs": 12,
    "fontSm": 14,
    "fontBase": 16,
    "fontLg": 18,
    "fontXl": 20,
    "font2xl": 22,
    "font3xl": 26,
    "font4xl": 32,
    "lineHeightTight": 1.2,
    "lineHeightBase": 1.4,
    "lineHeightRelaxed": 1.6,
    "touchTargetSm": 40,
    "touchTarget": 48,
    "touchTargetLg": 56,
    "cardPadding": 16,
    "cardPaddingLg": 20,
    "sectionGap": 16,
    "screenPadding": 20,
    "iconSm": 18,
    "iconMd": 22,
    "iconLg": 28,
    "iconXl": 36,
    "fontWeight": {
      "regular": "400",
      "medium": "500",
      "semibold": "600",
      "bold": "700"
    },
    "lineHeight": 1.4,
    "radiusSm": 8,
    "radiusMd": 12,
    "radiusLg": 16,
    "radiusXl": 20,
    "radiusFull": 9999
  };

export type TokenScale = typeof defaultTokens;

export const seniorTokens: TokenScale = {
    "fontXs": 13,
    "fontSm": 15,
    "fontBase": 17,
    "fontLg": 19,
    "fontXl": 22,
    "font2xl": 24,
    "font3xl": 28,
    "font4xl": 34,
    "lineHeightTight": 1.25,
    "lineHeightBase": 1.45,
    "lineHeightRelaxed": 1.6,
    "touchTargetSm": 48,
    "touchTarget": 56,
    "touchTargetLg": 64,
    "cardPadding": 18,
    "cardPaddingLg": 22,
    "sectionGap": 18,
    "screenPadding": 20,
    "iconSm": 20,
    "iconMd": 24,
    "iconLg": 32,
    "iconXl": 42,
    "fontWeight": {
      "regular": "400",
      "medium": "500",
      "semibold": "600",
      "bold": "700"
    },
    "lineHeight": 1.45,
    "radiusSm": 8,
    "radiusMd": 12,
    "radiusLg": 16,
    "radiusXl": 20,
    "radiusFull": 9999
  };
