/// <reference types="nativewind/types" />

// Teaches TypeScript that React Native's components accept `className` here.
//
// Both consuming apps already ship this exact file. This package needs it
// because its components use class names for COLOUR AND LAYOUT — which is
// supported and encouraged.
//
// What class names must never carry here is SIZE. resident-app swaps the whole
// token scale at runtime when the user turns on senior mode, and NativeWind
// compiles class names statically, so a `text-base` or an `h-12` in this
// package would silently freeze a font size or a touch target and break an
// accessibility feature with nothing in CI to notice. Sizes come from
// StyleSheet values and `@marzi/tokens`. The lint rule in eslint.config.js
// enforces that distinction.
//
// See docs/guidelines/ARCHITECTURE.md §3.3 and DESIGN-SYSTEM.md §6.
