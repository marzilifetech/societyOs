// @marzi/eslint-config/base-type-checked — base plus the rules that need the
// type checker.
//
// These are the rules that actually catch bugs rather than style: a floating
// promise, an `await` on a non-thenable, a template literal interpolating
// `[object Object]`. They need `projectService`, which means lint time scales
// with the project's type-check time — acceptable for a package, measured
// before turning on for a 39k-line app.
//
// New packages use this from day one. There is no legacy to grandfather in a
// package that does not exist yet, and starting strict is the only time it is
// free.

const tsPlugin = require('@typescript-eslint/eslint-plugin');

const base = require('./base');

/**
 * @param {{ tsconfigRootDir: string, ignores?: string[] }} options
 * @returns {import('eslint').Linter.Config[]}
 */
function baseTypeChecked(options) {
  if (!options || !options.tsconfigRootDir) {
    throw new Error(
      '@marzi/eslint-config/base-type-checked requires { tsconfigRootDir } — pass __dirname.',
    );
  }

  return [
    ...base(options),
    {
      files: ['**/*.{ts,tsx,mts,cts}'],
      languageOptions: {
        parserOptions: {
          projectService: true,
          tsconfigRootDir: options.tsconfigRootDir,
        },
      },
      plugins: { '@typescript-eslint': tsPlugin },
      rules: {
        // An unhandled rejection is a silent failure plus, in Node 20, a
        // process that may exit non-zero much later with no stack.
        '@typescript-eslint/no-floating-promises': 'error',
        '@typescript-eslint/no-misused-promises': [
          'error',
          { checksVoidReturn: { attributes: false } },
        ],
        '@typescript-eslint/await-thenable': 'error',
        '@typescript-eslint/require-await': 'error',

        // `${obj}` renders "[object Object]" to a user. This rule is the only
        // thing that catches it before they see it.
        '@typescript-eslint/restrict-template-expressions': [
          'error',
          { allowNumber: true, allowBoolean: true, allowNullish: false },
        ],
        '@typescript-eslint/restrict-plus-operands': 'error',

        // Throwing a non-Error loses the stack trace, which is the only part of
        // an error anyone reads.
        '@typescript-eslint/only-throw-error': 'error',

        '@typescript-eslint/no-unnecessary-condition': 'warn',
        '@typescript-eslint/no-unnecessary-type-assertion': 'error',
        '@typescript-eslint/no-unsafe-argument': 'warn',
        '@typescript-eslint/no-unsafe-assignment': 'warn',
        '@typescript-eslint/no-unsafe-call': 'warn',
        '@typescript-eslint/no-unsafe-member-access': 'warn',
        '@typescript-eslint/no-unsafe-return': 'warn',

        // `foo!.bar` on data from the network, the database or a route param is
        // a crash with extra steps. See RULEBOOK.md §5.3.
        '@typescript-eslint/no-non-null-assertion': 'warn',

        '@typescript-eslint/prefer-nullish-coalescing': 'error',
        '@typescript-eslint/prefer-optional-chain': 'error',
        '@typescript-eslint/prefer-promise-reject-errors': 'error',
        '@typescript-eslint/switch-exhaustiveness-check': 'error',
        '@typescript-eslint/no-array-delete': 'error',
        '@typescript-eslint/no-duplicate-type-constituents': 'error',
        '@typescript-eslint/no-for-in-array': 'error',
        '@typescript-eslint/no-implied-eval': 'error',
        '@typescript-eslint/no-redundant-type-constituents': 'warn',
        '@typescript-eslint/unbound-method': ['error', { ignoreStatic: true }],
      },
    },
    {
      // The type-aware rules are noise in a test: fixtures are deliberately
      // loose, and a mock is `any` by nature.
      files: [
        '**/*.{test,spec}.{ts,tsx}',
        '**/__tests__/**/*.{ts,tsx}',
        '**/__mocks__/**/*.{ts,tsx}',
        '**/test/**/*.{ts,tsx}',
      ],
      rules: {
        '@typescript-eslint/no-unsafe-argument': 'off',
        '@typescript-eslint/no-unsafe-assignment': 'off',
        '@typescript-eslint/no-unsafe-call': 'off',
        '@typescript-eslint/no-unsafe-member-access': 'off',
        '@typescript-eslint/no-unsafe-return': 'off',
        '@typescript-eslint/no-non-null-assertion': 'off',
        '@typescript-eslint/unbound-method': 'off',
        '@typescript-eslint/no-floating-promises': 'off',
      },
    },
  ];
}

module.exports = baseTypeChecked;
