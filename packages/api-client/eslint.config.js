// Ruleset in @marzi/eslint-config — see packages/eslint-config/lib/rules.js,
// where every rule carries its reason.

const base = require('@marzi/eslint-config/base');

module.exports = [
  ...base({ tsconfigRootDir: __dirname }),

  {
    files: ['src/**/*.ts'],
    // Not tests — a flat-config block is last-wins, and without this the
    // ratchet would switch no-explicit-any back on across the 23 spec sites
    // @marzi/eslint-config/base deliberately exempts.
    ignores: ['**/__tests__/**', '**/*.test.ts', '**/*.spec.ts'],
    rules: {
      // ===== RATCHET — counts measured 2026-12-02, may only go down =====

      // 9, all in client.ts, all on response generics. These are exactly what
      // the generated OpenAPI types replace in Phase 3c — 44 hand-written
      // response types covering 573 routes is the reason they exist at all.
      '@typescript-eslint/no-explicit-any': 'warn',

      // 1. `Society_Event` in types.ts mirrors the payload key the backend
      // sends. Renaming it is a breaking change for all three apps for no gain;
      // it disappears when types.ts becomes generated.
      '@typescript-eslint/naming-convention': 'warn',
    },
  },
];
