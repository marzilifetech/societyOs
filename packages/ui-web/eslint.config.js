// Ruleset in @marzi/eslint-config — see packages/eslint-config/lib/rules.js.

const react = require('@marzi/eslint-config/react');

module.exports = [
  // `colourLiterals: 'error'` from day one, as in the other ui-* packages: a
  // colour in this package comes from a token class, never a literal.
  ...react({ tsconfigRootDir: __dirname, colourLiterals: 'error' }),
  {
    // The jsx-a11y plugin is registered by the shared react config above.
    files: ['**/*.{ts,tsx}'],
    rules: {
      // The DOM-only half of the accessibility charter, as in admin-web
      // (@marzi/eslint-config/next). A keyboard user and a screen-reader user
      // are both real admins and residents.
      'jsx-a11y/anchor-is-valid': 'error',
      'jsx-a11y/click-events-have-key-events': 'error',
      'jsx-a11y/no-static-element-interactions': 'error',
      'jsx-a11y/label-has-associated-control': 'error',
      'jsx-a11y/heading-has-content': 'error',
      'jsx-a11y/interactive-supports-focus': 'error',
      'jsx-a11y/tabindex-no-positive': 'error',
    },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    rules: {
      // admin-web's whole dependency closure is what amplify.yml installs, and
      // a full-workspace install OOMs the build. One import of react-native
      // here would break the production web deploy. ARCHITECTURE.md §3.1.
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                'react-native',
                'react-native/*',
                'react-native-web',
                'nativewind',
                'expo',
                'expo-*',
                '@expo/*',
                '@marzi/ui-native',
                '@societyos/mobile-core',
              ],
              message:
                '@marzi/ui-web is admin-web’s closure: it must never reach react-native. See docs/guidelines/ARCHITECTURE.md §3.1.',
            },
            {
              group: ['next', 'next/*'],
              message:
                '@marzi/ui-web is framework-free: take a Next <Link> through `asChild` instead of importing it.',
            },
            { group: ['../*'], message: 'Siblings only; this package has no parent imports.' },
            // Repeated from the shared ruleset, which this override replaces.
            {
              group: ['@societyos/theme', '@societyos/theme/*'],
              message: '@societyos/theme is deprecated — import from @marzi/tokens.',
            },
          ],
        },
      ],
    },
  },
  {
    // Test helpers: imported only by *.test.* files, so dev dependencies.
    files: ['src/test-support/**'],
    rules: { 'import/no-extraneous-dependencies': ['error', { devDependencies: true }] },
  },
  { ignores: ['vitest.config.mts', 'tailwind.config.js'] },
];
