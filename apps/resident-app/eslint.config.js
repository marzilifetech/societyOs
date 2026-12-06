// The resident app's lint config.
//
// This app had NO eslint config file at all, while declaring
// `"lint": "eslint . --ext .ts,.tsx"` — a script that could not resolve a
// config and so had never run. 39,229 lines, never linted. The ruleset lives in
// @marzi/eslint-config/native; see packages/eslint-config/lib/rules.js, where
// every rule carries its reason.
//
// The RATCHET block below is the honest part. Adopting the full ruleset
// produced 5,285 findings; ~1,640 were auto-fixable (import order, type
// imports, template literals) and have been fixed, and ~735 were config bugs on
// my side rather than findings — see @marzi/eslint-config/native for the two
// that mattered (the `@/` alias is not resolvable by Metro in this app, and
// `const styles = StyleSheet.create(…)` at the foot of the file is the RN
// convention, not a use-before-define error).
//
// What remains is work, not noise, so each rule is downgraded to `warn` with
// today's count recorded and `pnpm lint` runs with `--max-warnings` at that
// baseline. The count may only go DOWN.

const native = require('@marzi/eslint-config/native');

module.exports = [
  ...native({
    tsconfigRootDir: __dirname,
    // 1,117 hex literals across 126 distinct colours in this app — four
    // different values all meaning "danger". A blanket 'error' would be
    // switched off within a day, so it is a capped warning that flips to
    // 'error' per directory as each screen migrates to @marzi/tokens.
    // See docs/guidelines/DESIGN-SYSTEM.md §12.
    colourLiterals: 'warn',
    // …except in the directories already clear of them, where a new one is
    // an error. The list only grows.
    dsMigrated: require('./ds-migrated.json').colourLiterals,
    ignores: ['android/**', 'ios/**', '.expo/**', 'scripts/**/*.js', '**/__snapshots__/**'],
  }),

  {
    files: ['**/*.{ts,tsx}'],
    rules: {
      // ===== RATCHET — counts measured 2026-12-02, may only go down =====
      //
      // Baseline: 3741 → 3736 → 3735. Each Phase 2 extraction deleted duplicated
      // code, so the count fell on its own. Tightened rather than left slack:
      // a baseline with headroom in it stops being a ratchet.

      // 256. Mostly API response shapes, which the generated OpenAPI types
      // replace in Phase 3c.
      '@typescript-eslint/no-explicit-any': 'warn',

      // 105. Status-to-label and status-to-colour chains. They become lookup
      // maps when the status→tone map moves into @marzi/ui-core in Phase 2.
      'no-nested-ternary': 'warn',

      // 46. Unused imports, overwhelmingly. Not auto-removed, because on the
      // backend side exactly this cleanup would have deleted the evidence of a
      // missing authorization decorator — so each one gets looked at.
      '@typescript-eslint/no-unused-vars': 'warn',

      // 5. Animated.Value refs omitted from useEffect deps in three screens
      // (app/health, app/health/vitals, app/settings/notifications). Adding
      // them is correct and changes render behaviour, so it does not belong in
      // a lint commit — and this app is in active App Store review.
      'react-hooks/exhaustive-deps': 'warn',

      // 2. app/community/[id].tsx and app/services/[id].tsx define a component
      // inside render, so React remounts that subtree on every parent render —
      // which loses input state and restarts animations. A real bug, and a real
      // fix rather than a lint fix.
      'react/no-unstable-nested-components': 'warn',

      // 2. src/lib/socket.ts ↔ src/store/auth.store.ts — the same cycle
      // staff-app has: the socket reads the auth token, the auth store closes
      // the socket on logout. Works because it resolves at call time, fragile
      // because it depends on that.
      'import/no-cycle': 'warn',

      // 1. src/theme/tokens.ts is the deliberate one-line re-export shim for
      // @societyos/theme. It is the strangler seam, not a violation — it stops
      // warning when the shim re-exports @marzi/tokens instead.
      'no-restricted-imports': 'warn',

      // 5, 4, 2, 1. Small real cleanups, batched rather than scattered through
      // a framework diff.
      'import/order': 'warn',
      '@typescript-eslint/no-shadow': 'warn',
      '@typescript-eslint/consistent-type-imports': 'warn',
      'no-param-reassign': 'warn',
      'no-promise-executor-return': 'warn',
    },
  },
];
