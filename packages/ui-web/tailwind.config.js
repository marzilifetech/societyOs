// The token theme, so editor IntelliSense and Prettier's class sorting know
// the design system's classes. Nothing is built from this file: the APP's
// Tailwind compiles this package's classes (its `content` includes our src).

const tokens = require('@marzi/tokens/tailwind');

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: { extend: tokens.tailwindThemeExtend },
};
