// Ruleset in @marzi/eslint-config — see packages/eslint-config/lib/rules.js.
//
// base-type-checked from day one, and `colourLiterals: 'error'` would apply if
// this package rendered anything — it does not, and must not: a colour literal
// here would mean the headless layer had grown an opinion about pixels.

const baseTypeChecked = require('@marzi/eslint-config/base-type-checked');

module.exports = [
  ...baseTypeChecked({ tsconfigRootDir: __dirname }),
  {
    files: ['src/**/*.ts'],
    rules: {
      // The contract is the whole product of this package. Nothing in it may
      // reach for a platform, and the two renderers are the only consumers
      // allowed to know which platform they are.
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'react-native',
              message:
                '@marzi/ui-core must stay platform-free — admin-web cannot have react-native in its dependency closure. See docs/guidelines/ARCHITECTURE.md §3.1.',
            },
            {
              name: 'react-dom',
              message: '@marzi/ui-core must stay platform-free.',
            },
            {
              name: 'nativewind',
              message: '@marzi/ui-core must stay platform-free.',
            },
          ],
          patterns: [
            {
              group: ['react-native/*', 'react-dom/*', 'expo', 'expo-*', '@expo/*'],
              message: '@marzi/ui-core must stay platform-free.',
            },
          ],
        },
      ],
    },
  },
];
