// The staff app's lint config.
//
// This app had NO eslint config file and no `lint` script at all — 22,129 lines
// that had never been linted. The ruleset lives in
// @marzi/eslint-config/native; see packages/eslint-config/lib/rules.js, where
// every rule carries its reason.
//
// Note this app aliases `@/*` to `./*` rather than `./src/*`, so `@/src/lib/api`
// and `@/app/(tabs)/index` are both valid here. That is recorded in
// docs/guidelines/RULEBOOK.md §4.1 rather than changed — aligning it is a
// mechanical follow-up, not framework work.
//
// The RATCHET block below is the honest part: counts measured today, and they
// may only go down. `pnpm lint` runs with `--max-warnings` at that baseline.

const native = require('@marzi/eslint-config/native');

module.exports = [
  ...native({
    tsconfigRootDir: __dirname,
    // 294 hex literals across 55 distinct colours.
    colourLiterals: 'warn',
    // …except in the directories already clear of them, where a new one is
    // an error. The list only grows.
    dsMigrated: require('./ds-migrated.json').colourLiterals,
    ignores: ['android/**', 'ios/**', '.expo/**', '**/__snapshots__/**'],
  }),

  {
    files: ['**/*.{ts,tsx}'],
    ignores: ['**/*.spec.{ts,tsx}', '**/*.test.{ts,tsx}', '**/__tests__/**/*.{ts,tsx}'],
    rules: {
      // ===== RATCHET — counts measured 2026-12-02, may only go down =====
      //
      // Baseline: 808 → 803 → 802. Each Phase 2 extraction deleted duplicated
      // code, so the count fell on its own. Tightened rather than left slack:
      // a baseline with headroom in it stops being a ratchet.

      // 103. Mostly API response shapes, which the generated OpenAPI types
      // replace in Phase 3c.
      '@typescript-eslint/no-explicit-any': 'warn',

      // 66. Status-to-label and status-to-colour chains. They become lookup
      // maps when the status→tone map moves into @marzi/ui-core — this app's
      // src/lib/status-theme.ts is already most of the way there.
      'no-nested-ternary': 'warn',

      // 10, 3, 2, 1, 1. Small real cleanups, batched rather than scattered
      // through a framework diff.
      '@typescript-eslint/no-unused-vars': 'warn',
      '@typescript-eslint/no-shadow': 'warn',
      '@typescript-eslint/consistent-type-imports': 'warn',
      'no-param-reassign': 'warn',
      'react/function-component-definition': 'warn',
      'no-promise-executor-return': 'warn',

      // 1. app/leave/holidays.tsx constructs `today` inside a useMemo, so the
      // memo's dependency changes on every render and the memo never hits.
      // A real (if cheap) bug; fixing it changes render behaviour, so it is not
      // done inside a lint commit.
      'react-hooks/exhaustive-deps': 'warn',

      // 2. src/lib/socket.ts ↔ src/store/auth.store.ts. A genuine cycle:
      // the socket reads the auth token and the auth store closes the socket on
      // logout. It works because the cycle resolves at call time rather than
      // module-init time, but it is fragile and it is the kind of thing that
      // breaks on a bundler upgrade. Untangling it needs an event, not an
      // import.
      'import/no-cycle': 'warn',
    },
  },

  {
    // The two ratchet entries that also apply to specs. Kept in its own block
    // so the rest of the ratchet does not undo the exemptions
    // @marzi/eslint-config/base deliberately grants tests.
    files: ['**/*.{spec,test}.{ts,tsx}', '**/__tests__/**/*.{ts,tsx}'],
    rules: {
      '@typescript-eslint/no-unused-vars': 'warn',
      '@typescript-eslint/consistent-type-imports': 'warn',
    },
  },
];
