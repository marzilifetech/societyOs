import type { Config } from 'tailwindcss';

import { tailwindThemeExtend } from '@marzi/tokens/tailwind';

const { colors: tokenColors, ...tokenTheme } = tailwindThemeExtend;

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
      // Design system v2: the token ramps (maroon primary, teal secondary)
      // and roles. The console's old #821A52 ramp is gone; every
      // `bg-primary-500` is the brand maroon now, by the same stop.
      colors: tokenColors,
      fontFamily: {
        ...tokenTheme.fontFamily,
        // Bricolage Grotesque via next/font (layout.tsx sets --font-sans); the
        // system stack covers the first paint before the variable exists.
        sans: [
          'var(--font-sans)',
          'Bricolage Grotesque',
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
