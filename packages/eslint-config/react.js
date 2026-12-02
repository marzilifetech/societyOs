// @marzi/eslint-config/react — base plus React, hooks and accessibility.
//
// Shared by the web app and both Expo apps. Anything platform-specific lives in
// next.js or native.js, never here.

const reactPlugin = require('eslint-plugin-react');
const hooksPlugin = require('eslint-plugin-react-hooks');
const a11yPlugin = require('eslint-plugin-jsx-a11y');

const base = require('./base');
const { NO_COLOUR_LITERALS, NO_PARENT_IMPORTS, DEPRECATED_PACKAGES } = require('./lib/rules');

/**
 * @param {{ tsconfigRootDir?: string, ignores?: string[], colourLiterals?: 'error'|'warn'|'off' }} [options]
 * @returns {import('eslint').Linter.Config[]}
 */
function react(options = {}) {
  const colourLiterals = options.colourLiterals ?? 'warn';

  return [
    ...base(options),
    {
      files: ['**/*.{ts,tsx}'],
      plugins: {
        react: reactPlugin,
        'react-hooks': hooksPlugin,
        'jsx-a11y': a11yPlugin,
      },
      languageOptions: {
        parserOptions: { ecmaFeatures: { jsx: true } },
      },
      settings: { react: { version: 'detect' } },
      rules: {
        // === Hooks ===
        'react-hooks/rules-of-hooks': 'error',
        // ERROR, not warn. A missing dep is a stale closure: a screen that
        // shows last week's data and a bug nobody can reproduce. If a dep
        // genuinely must be omitted, disable the rule on that line with a
        // comment saying why.
        'react-hooks/exhaustive-deps': 'error',

        // === React ===
        'react/jsx-key': ['error', { checkFragmentShorthand: true }],
        'react/jsx-no-useless-fragment': ['error', { allowExpressions: true }],
        'react/jsx-no-constructed-context-values': 'error',
        'react/jsx-no-target-blank': 'error',
        'react/no-array-index-key': 'warn',
        'react/no-unstable-nested-components': ['error', { allowAsProps: true }],
        'react/self-closing-comp': 'error',
        'react/jsx-boolean-value': ['error', 'never'],
        'react/jsx-fragments': ['error', 'syntax'],
        'react/jsx-curly-brace-presence': ['error', { props: 'never', children: 'never' }],
        'react/function-component-definition': [
          'error',
          { namedComponents: 'function-declaration', unnamedComponents: 'arrow-function' },
        ],
        // The repo is TypeScript. propTypes are a second, weaker type system.
        'react/prop-types': 'off',
        'react/require-default-props': 'off',
        // React 19 + the new JSX transform.
        'react/react-in-jsx-scope': 'off',
        'react/jsx-uses-react': 'off',

        // === Accessibility ===
        // This product's users are 50+, often with reduced vision and
        // dexterity. See docs/guidelines/DESIGN-SYSTEM.md §8. These are the
        // jsx-a11y rules that apply to both DOM and React Native trees; the
        // DOM-only ones are in next.js.
        'jsx-a11y/alt-text': 'error',
        'jsx-a11y/aria-props': 'error',
        'jsx-a11y/aria-role': 'error',
        'jsx-a11y/aria-unsupported-elements': 'error',
        'jsx-a11y/role-has-required-aria-props': 'error',
        'jsx-a11y/role-supports-aria-props': 'error',

        // The apps all define `@/*`, so the alias ban applies here rather than
        // in base — the backend has no alias and is exempt. RULEBOOK.md §4.1.
        'no-restricted-imports': [
          'error',
          { patterns: [NO_PARENT_IMPORTS, ...DEPRECATED_PACKAGES] },
        ],

        // === Design tokens ===
        // See docs/guidelines/DESIGN-SYSTEM.md. `warn` by default so a
        // 1,117-violation app can adopt the config today; apps flip it to
        // `error` per directory as each is migrated, and the ui-* packages
        // pass 'error' from day one.
        'no-restricted-syntax':
          colourLiterals === 'off' ? 'off' : [colourLiterals, ...NO_COLOUR_LITERALS],
      },
    },
  ];
}

module.exports = react;
