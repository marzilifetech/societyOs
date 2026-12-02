// @marzi/eslint-config/next — the admin console.
//
// `eslint-config-next/core-web-vitals` is loaded through FlatCompat because it
// is still an eslintrc-format config. That is also precisely why this repo does
// not use `eslint-config-airbnb`: two FlatCompat-wrapped configs fighting over
// the same plugin instances is how you get "plugin loaded twice" errors, so the
// Airbnb ruleset is encoded in lib/rules.js instead of extended.

const { FlatCompat } = require('@eslint/eslintrc');
const a11yPlugin = require('eslint-plugin-jsx-a11y');

const react = require('./react');

/**
 * @param {{ tsconfigRootDir: string, ignores?: string[], colourLiterals?: 'error'|'warn'|'off' }} options
 * @returns {import('eslint').Linter.Config[]}
 */
function next(options) {
  if (!options || !options.tsconfigRootDir) {
    throw new Error('@marzi/eslint-config/next requires { tsconfigRootDir } — pass __dirname.');
  }
  const compat = new FlatCompat({ baseDirectory: options.tsconfigRootDir });

  return [
    ...react(options),
    ...compat.extends('next/core-web-vitals'),
    {
      files: ['**/*.{ts,tsx}'],
      plugins: { 'jsx-a11y': a11yPlugin },
      rules: {
        // The DOM-only half of the accessibility charter. A keyboard user and a
        // screen-reader user are both real admins here.
        'jsx-a11y/anchor-is-valid': 'error',
        'jsx-a11y/click-events-have-key-events': 'error',
        'jsx-a11y/no-static-element-interactions': 'error',
        'jsx-a11y/label-has-associated-control': 'error',
        'jsx-a11y/no-autofocus': ['warn', { ignoreNonDOM: true }],
        'jsx-a11y/heading-has-content': 'error',
        'jsx-a11y/interactive-supports-focus': 'error',
        'jsx-a11y/no-noninteractive-element-interactions': 'warn',
        'jsx-a11y/tabindex-no-positive': 'error',

        // `@next/next/no-html-link-for-pages` and friends arrive from
        // core-web-vitals above. These are the ones it does not set.
        '@next/next/no-img-element': 'error',

        // admin-web must never reach react-native: amplify.yml installs only
        // this app's dependency closure because a full-workspace install OOMs
        // Next's "Collecting build traces". A single import here breaks the
        // production web deploy. See docs/guidelines/ARCHITECTURE.md §3.1.
        'no-restricted-imports': [
          'error',
          {
            patterns: [
              {
                // A regex, not a glob, and deliberately so. `_components` /
                // `_lib` are Next's private-folder convention — a folder whose
                // name starts with `_` is excluded from routing precisely so it
                // can be colocated with the routes that use it, and
                // `../../_components` is the idiomatic import for that. The glob
                // form cannot express the exemption: `group: ['../*', '!**/_*']`
                // leaves `../../_components` blocked, because gitignore
                // semantics will not re-include a path whose parent directory is
                // already excluded. This reads as "a parent import, unless it
                // reaches into a private folder".
                regex: '^\\.\\.(?!.*/_)',
                message:
                  'Use the @/ alias instead of a relative parent import (Next private folders like ../_components are exempt).',
              },
              {
                group: [
                  'react-native',
                  'react-native/*',
                  'react-native-web',
                  'nativewind',
                  'expo',
                  'expo-*',
                  '@marzi/ui-native',
                  '@societyos/mobile-core',
                ],
                message:
                  'admin-web must not reach react-native — amplify.yml installs only this app’s dependency closure and a full-workspace install OOMs the build container. See docs/guidelines/ARCHITECTURE.md §3.1.',
              },
              {
                group: ['@societyos/theme', '@societyos/theme/*'],
                message: '@societyos/theme is deprecated — import from @marzi/tokens.',
              },
              {
                group: ['@societyos/ui', '@societyos/ui/*'],
                message: '@societyos/ui was deleted in Phase 2 — use @marzi/ui-web.',
              },
            ],
          },
        ],
      },
    },
    {
      // Server-only modules in the App Router. A `window` reference here is a
      // build error at best and a hydration mismatch at worst.
      files: ['**/app/**/{layout,page,route,template,loading,error,not-found}.{ts,tsx}'],
      rules: {
        // Nothing extra yet — this block exists so the next server-only rule
        // has an obvious home rather than being bolted onto the global block.
      },
    },
  ];
}

module.exports = next;
