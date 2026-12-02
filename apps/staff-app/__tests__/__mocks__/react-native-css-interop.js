/**
 * Stub for react-native-css-interop in jest.
 * The nativewind babel plugin swaps jsxImportSource to this package, which
 * then tries to load Appearance → NativePlatformConstantsIOS (native bridge).
 * In tests we don't need CSS-in-JS, so just pass through to React's runtime.
 */
const { jsx, jsxs, Fragment } = require('react/jsx-runtime');
const { createElement } = require('react');

module.exports = {
  __esModule: true,
  jsx,
  jsxs,
  jsxDEV: jsx,
  Fragment,
  createElement,
  createInteropElement: createElement,
  // css-to-rn noop
  cssToReactNativeRuntime: () => ({}),
  // interop helpers
  remapProps: (Component) => Component,
  StyleSheet: { create: (s) => s },

  /**
   * `nativewind`'s own useColorScheme() is a one-line delegate to this one, so
   * without it here ANY component that reads the colour scheme throws
   * "useColorScheme is not a function" and cannot be rendered in a test at all.
   * That is why src/components/ui/Skeleton.tsx had no coverage despite being
   * the component two separate NativeWind crashes were traced to.
   *
   * Light is the right default: the apps render light unless the device asks
   * otherwise, and a test that wants dark can mock this module again locally.
   */
  useColorScheme: () => ({
    colorScheme: 'light',
    setColorScheme: () => undefined,
    toggleColorScheme: () => undefined,
  }),
  colorScheme: {
    get: () => 'light',
    set: () => undefined,
    toggle: () => undefined,
  },
};
