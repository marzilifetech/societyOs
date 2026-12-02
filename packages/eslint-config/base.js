// @marzi/eslint-config/base — TypeScript, no framework, no type information.
//
// Why no type information by default: `projectService` + strict-type-checked is
// the right target, but turning it on across 91k lines of app code in one step
// produces thousands of errors and a gate nobody can land. So:
//
//   base.js               syntax-only rules. Every workspace, today.
//   base-type-checked.js  adds the type-aware rules. New packages from day one,
//                         legacy workspaces as each is migrated.
//
// That is the ratchet at the config level rather than per-rule, which keeps the
// rule list honest: a rule is either on for a workspace or it is not.

const tsParser = require('@typescript-eslint/parser');
const tsPlugin = require('@typescript-eslint/eslint-plugin');
const importPlugin = require('eslint-plugin-import');
const prettierConfig = require('eslint-config-prettier');

const { airbnbCore, typescript, imports, prettierCompat } = require('./lib/rules');

/** Paths no target should ever lint. */
const IGNORES = [
  '**/node_modules/**',
  '**/dist/**',
  '**/build/**',
  '**/coverage/**',
  '**/.next/**',
  '**/.expo/**',
  '**/.turbo/**',
  '**/generated/**',
  '**/*.generated.*',
  '**/android/**',
  '**/ios/**',
];

/**
 * @param {{ tsconfigRootDir?: string, ignores?: string[] }} [options]
 * @returns {import('eslint').Linter.Config[]}
 */
function base(options = {}) {
  const { ignores = [] } = options;

  return [
    { ignores: [...IGNORES, ...ignores] },
    {
      files: ['**/*.{ts,tsx,mts,cts}'],
      languageOptions: {
        parser: tsParser,
        parserOptions: { sourceType: 'module', ecmaVersion: 2022 },
      },
      plugins: { '@typescript-eslint': tsPlugin, import: importPlugin },
      settings: {
        'import/resolver': {
          typescript: {
            // alwaysTryTypes is deliberately OFF. With it on, the resolver maps
            // `express` to node_modules/@types/express, and
            // import/no-extraneous-dependencies then reports every Express import
            // as "should be listed in dependencies, not devDependencies" — 8 false
            // positives in the backend, including two that import real values
            // (json, raw, urlencoded). A package that genuinely ships no types is
            // caught by tsc, which is the right gate for resolution.
            alwaysTryTypes: false,
            project: options.tsconfigRootDir ?? '.',
          },
          node: { extensions: ['.ts', '.tsx', '.js', '.jsx', '.json'] },
        },
        'import/parsers': { '@typescript-eslint/parser': ['.ts', '.tsx'] },
      },
      rules: {
        ...airbnbCore,
        ...typescript,
        ...imports,
        ...prettierCompat,
      },
    },
    {
      // Tests may reach for devDependencies, may use `any` to build a fixture,
      // and routinely import their subject through a relative path.
      files: [
        '**/*.{test,spec}.{ts,tsx}',
        '**/__tests__/**/*.{ts,tsx}',
        '**/__mocks__/**/*.{ts,tsx}',
        '**/test/**/*.{ts,tsx}',
      ],
      rules: {
        '@typescript-eslint/no-explicit-any': 'off',
        'no-restricted-imports': 'off',
        'import/no-extraneous-dependencies': 'off',
        // A spec routinely re-`require`s its subject to reset module state,
        // which shadows the top-level import of the same name.
        '@typescript-eslint/no-shadow': 'off',
        '@typescript-eslint/no-require-imports': 'off',
        // `await new Promise((r) => setTimeout(r, 0))` is how a test flushes
        // the microtask queue. There is no clearer way to write it.
        'no-promise-executor-return': 'off',
        // Awaiting in a loop is the point when a test drives N requests in
        // sequence to prove ordering.
        'no-await-in-loop': 'off',
        // `jest.mock(...)` deliberately sits above the imports it replaces —
        // it reads as "this module is faked, here is what the test then
        // imports", and babel-plugin-jest-hoist hoists the call above every
        // import anyway, so the placement is documentation rather than
        // mechanism. Enforcing import/first here would churn 30 test files to
        // make them read worse.
        'import/first': 'off',
        // Same reason: a jest.mock between two imports splits them into
        // "groups" the rule then wants merged and alphabetised, which would
        // move each import away from the mock that explains it.
        'import/order': 'off',
      },
    },
    {
      // CLI tools. stdout is their interface.
      files: ['**/scripts/**/*.{ts,js,mjs,cjs}', '**/*.config.{ts,js,mjs,cjs}'],
      rules: {
        'no-console': 'off',
        'import/no-extraneous-dependencies': 'off',
        'import/no-anonymous-default-export': 'off',
      },
    },
    // Prettier owns formatting. Last, so it wins every stylistic conflict.
    prettierConfig,
  ];
}

module.exports = base;
module.exports.IGNORES = IGNORES;
