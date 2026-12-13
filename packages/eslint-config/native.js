// @marzi/eslint-config/native — the two Expo apps.
//
// Two jobs: ban the DOM (a `window` reference is a crash on device, not a
// warning), and protect the accessibility features this audience depends on.

const rnPlugin = require('eslint-plugin-react-native');

const marzi = require('./lib/marzi-plugin');
const react = require('./react');
const { NO_COLOUR_LITERALS, DEPRECATED_PACKAGES } = require('./lib/rules');

/**
 * @param {{
 *   tsconfigRootDir?: string,
 *   ignores?: string[],
 *   colourLiterals?: 'error'|'warn'|'off',
 *   dsMigrated?: string[],
 *   aliasImports?: boolean,
 * }} [options]
 * @returns {import('eslint').Linter.Config[]}
 */
function native(options = {}) {
  const colourLiterals = options.colourLiterals ?? 'warn';
  // Globs (relative to the app) that have no colour literal left — the app's
  // ds-migrated.json. There a new one is an error instead of a capped warning,
  // so a migrated directory cannot drift back. The list only grows.
  const dsMigrated = options.dsMigrated ?? [];
  // Default OFF. See the no-restricted-imports override below.
  const aliasImports = options.aliasImports ?? false;

  return [
    ...react(options),
    {
      files: ['**/*.{ts,tsx}'],
      plugins: { 'react-native': rnPlugin, marzi },
      languageOptions: {
        globals: {
          __DEV__: 'readonly',
          fetch: 'readonly',
          console: 'readonly',
          setTimeout: 'readonly',
          clearTimeout: 'readonly',
          setInterval: 'readonly',
          clearInterval: 'readonly',
          requestAnimationFrame: 'readonly',
          cancelAnimationFrame: 'readonly',
          FormData: 'readonly',
          URL: 'readonly',
          URLSearchParams: 'readonly',
          AbortController: 'readonly',
          TextEncoder: 'readonly',
          TextDecoder: 'readonly',
          Blob: 'readonly',
          process: 'readonly',
          global: 'readonly',
        },
      },
      rules: {
        // === React Native ===
        // An unused style is dead weight in the bundle and a lie about what the
        // component renders.
        'react-native/no-unused-styles': 'error',
        // Splitting a StyleSheet across platforms is fine; duplicating a key
        // inside one is a silent override.
        'react-native/no-single-element-style-arrays': 'error',
        // Inline styles allocate a new object every render, which defeats
        // memoisation on exactly the list rows where it matters most.
        'react-native/no-inline-styles': 'warn',
        // A literal colour in a StyleSheet is a token that escaped.
        'react-native/no-color-literals': colourLiterals === 'off' ? 'off' : colourLiterals,
        'react-native/no-raw-text': 'off', // too noisy with i18n wrappers
        // expo-constants 18 removed `isDevice`; a check on it is always false on
        // a real phone and once kept every guard from registering for push.
        'marzi/no-constants-is-device': 'error',
        // NativeWind's JSX wrapper drops a ref on RN 0.81's TextInput, ScrollView,
        // View…, so `ref.current` is null on a phone while every test passes. It
        // stopped the PIN keyboard ever coming back. Opt out with cssInterop={false}.
        'marzi/ref-needs-css-interop-off': 'error',

        // === The DOM does not exist here ===
        // `document.getElementById` is a crash on device. The globals list
        // above is the allowlist; anything else browser-shaped is banned.
        'no-restricted-globals': [
          'error',
          { name: 'document', message: 'There is no DOM in React Native.' },
          {
            name: 'window',
            message: 'There is no DOM in React Native. Use Dimensions or Platform.',
          },
          { name: 'localStorage', message: 'Use AsyncStorage or expo-secure-store.' },
          { name: 'sessionStorage', message: 'Use AsyncStorage or expo-secure-store.' },
          { name: 'navigator', message: 'Use expo-* modules or Platform.' },
          { name: 'location', message: 'Use expo-router or expo-linking.' },
          { name: 'alert', message: 'Use Alert.alert from react-native.' },
        ],

        // Alert.alert and console.* are the two things people reach for while
        // debugging and forget to remove.
        'no-alert': 'error',

        // === The @/ alias is NOT resolvable in these apps ===
        // Both Expo apps declare `@/*` in tsconfig.json — resident-app to
        // ./src/*, staff-app to ./* — and NEITHER can resolve it at runtime.
        // tsconfig `paths` configures the type checker and nothing else: Metro
        // needs either babel-plugin-module-resolver or a resolver alias in
        // metro.config.js, and neither app has one. There are zero `@/` imports
        // in either app today, which is the tell.
        //
        // So the parent-import ban that react.js applies is turned off here. It
        // flagged 444 sites in resident-app for a rule the bundler cannot
        // satisfy — enforcing it would mean 444 imports that typecheck and then
        // crash on device. Wiring the alias is a tracked follow-up; pass
        // `aliasImports: true` once it is done and the ban comes back.
        ...(aliasImports
          ? {}
          : {
              // 'warn', not 'error': the replacement does not exist yet.
              // @marzi/tokens lands in Phase 1c, and until it does, the 23
              // @societyos/theme import sites in staff-app have nowhere to go.
              // Additive before subtractive — this becomes 'error' in the same
              // commit that makes packages/theme a re-export shim.
              'no-restricted-imports': ['warn', { patterns: [...DEPRECATED_PACKAGES] }],
            }),

        // `const styles = StyleSheet.create({...})` at the bottom of the file,
        // referenced from the JSX above, is THE React Native convention — the
        // styles belong next to nothing and the component belongs at the top.
        // The base rule's `variables: true` flagged 291 sites in resident-app
        // for writing idiomatic RN. Functions and classes stay checked.
        '@typescript-eslint/no-use-before-define': [
          'error',
          {
            functions: false,
            classes: false,
            typedefs: false,
            enums: false,
            variables: false,
          },
        ],

        // === Design tokens ===
        'no-restricted-syntax':
          colourLiterals === 'off' ? 'off' : [colourLiterals, ...NO_COLOUR_LITERALS],

        // === Accessibility, native flavour ===
        // See docs/guidelines/DESIGN-SYSTEM.md §8. Senior mode swaps the whole
        // token scale at runtime, so a hardcoded size breaks an accessibility
        // feature rather than merely looking wrong.
        'no-restricted-properties': [
          'warn',
          {
            object: 'StyleSheet',
            property: 'absoluteFill',
            message:
              'Prefer StyleSheet.absoluteFillObject so the style can be composed with a token-derived one.',
          },
        ],
      },
    },
    ...(dsMigrated.length > 0 && colourLiterals !== 'off'
      ? [
          {
            files: dsMigrated,
            rules: {
              'react-native/no-color-literals': 'error',
              'no-restricted-syntax': ['error', ...NO_COLOUR_LITERALS],
            },
          },
        ]
      : []),
    {
      // Route files under app/ hold routing and layout only, and Expo Router
      // requires a default export per route.
      files: ['app/**/*.{ts,tsx}'],
      rules: { 'import/no-anonymous-default-export': 'off' },
    },
    {
      // A style object in a test IS the fixture — `<Tappable style={{
      // flexDirection: 'row' }} pressedStyle={{ opacity: 0.6 }} />` is the
      // input the assertion is about, and hoisting it to a StyleSheet would
      // move the thing under test away from the expectation. The rule earns its
      // keep in app code, where an inline object allocates on every render and
      // defeats memoisation on list rows; neither matters here.
      files: [
        '**/*.{test,spec}.{ts,tsx}',
        '**/__tests__/**/*.{ts,tsx}',
        '**/__mocks__/**/*.{ts,tsx}',
      ],
      rules: {
        'react-native/no-inline-styles': 'off',
        'react-native/no-unused-styles': 'off',
        'react-native/no-color-literals': 'off',
      },
    },
  ];
}

module.exports = native;
