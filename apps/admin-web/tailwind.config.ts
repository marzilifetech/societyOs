import type { Config } from 'tailwindcss';

import { tailwindThemeExtend } from '@marzi/tokens/tailwind';

const { colors: tokenColors, ...tokenTheme } = tailwindThemeExtend;

/**
 * The console's pre-v2 brand ramp (#821A52). Existing pages use its stops
 * (`bg-primary-500`, 208 classes and counting), and they keep them until the
 * visible switch to design system v2 (plan §4.5, with screenshots). The token
 * theme only ADDS roles beside it — bare `bg-primary`, `text-foreground`,
 * `rounded-card`, `text-body` — which nothing here used before, for
 * @marzi/ui-web. Verified: the public pages render pixel-identically.
 */
const LEGACY_PRIMARY = {
  50: '#FBE9F1',
  100: '#F4C7DB',
  200: '#E89BBC',
  300: '#D86F9C',
  400: '#C24E81',
  500: '#821A52',
  600: '#6E1645',
  700: '#581238',
  800: '#420D2A',
  900: '#2C091C',
};

const config: Config = {
  content: [
    './src/**/*.{js,ts,jsx,tsx,mdx}',
    // @marzi/ui-web's classes are compiled here, by the app that uses them.
    '../../packages/ui-web/src/**/*.{ts,tsx}',
    '!../../packages/ui-web/src/**/*.test.{ts,tsx}',
    '!../../packages/ui-web/src/test-support/**',
  ],
  theme: {
    extend: {
      ...tokenTheme,
      colors: {
        ...tokenColors,
        primary: { ...(tokenColors.primary as Record<string, string>), ...LEGACY_PRIMARY },
      },
      fontFamily: {
        ...tokenTheme.fontFamily,
        // F3: Plus Jakarta Sans via next/font; falls back to the system stack
        // when the variable is unavailable (e.g. early server render). Bricolage
        // arrives with the visible switch.
        sans: [
          'var(--font-sans)',
          'Plus Jakarta Sans',
          'Inter',
          'ui-sans-serif',
          'system-ui',
          'sans-serif',
        ],
      },
      animation: {
        'fade-up': 'fade-up 0.3s ease-out',
        'slide-in': 'slide-in 0.2s ease-out',
      },
      keyframes: {
        'fade-up': {
          from: { opacity: '0', transform: 'translateY(10px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        'slide-in': {
          from: { opacity: '0', transform: 'translateX(-6px)' },
          to: { opacity: '1', transform: 'translateX(0)' },
        },
      },
    },
  },
  plugins: [],
};

export default config;
