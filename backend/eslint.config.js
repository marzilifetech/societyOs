// The backend's lint config.
//
// The ruleset lives in @marzi/eslint-config/nest — see
// packages/eslint-config/lib/rules.js, where every rule carries its reason.
// This replaces the three warn-only rules that were here before.
//
// The RATCHET block below is the honest part. Adopting the full ruleset on
// 46k lines of existing NestJS produced 2,573 findings. ~2,100 were
// auto-fixable (import order, template literals, duplicate imports) and have
// been fixed. What remains is work, not noise — so each rule is downgraded to
// `warn` with today's count recorded, and `pnpm lint` runs with
// `--max-warnings` at the measured baseline. The count may only go DOWN.
//
// A gate that is red on day one gets switched off. A ratchet does not.
//
// The second ratchet is eslint-suppressions.json (ESLint's bulk suppressions,
// read automatically): the 52 inline `@Body()` types that existed when the
// rule against them first actually matched (2026-12-04 — its selector had
// matched nothing). Each file's count may only go down; a new one in any file
// is an error. After fixing some, run `eslint . --prune-suppressions` and
// commit the smaller file.

const nest = require('@marzi/eslint-config/nest');

module.exports = [
  ...nest({ tsconfigRootDir: __dirname }),

  {
    files: ['**/*.ts'],
    // Not tests. @marzi/eslint-config/base already turns several of these off
    // for specs, and a flat-config block is last-wins — without this the
    // ratchet would switch no-explicit-any back on across 358 spec sites that
    // base had deliberately exempted.
    ignores: [
      '**/*.spec.ts',
      '**/*.test.ts',
      'test/**/*.ts',
      '**/__tests__/**/*.ts',
      '**/__mocks__/**/*.ts',
    ],
    rules: {
      // ===== RATCHET — counts measured 2026-12-02, may only go down =====

      // 353. Was already 'warn' in the config this replaces, so this is the
      // status quo rather than a relaxation. Most are Prisma `where` builders
      // and `catch (e: any)`; the former wants generated types (Phase 3c), the
      // latter wants `unknown` + narrowing.
      '@typescript-eslint/no-explicit-any': 'warn',

      // 34. Status-to-label and status-to-colour chains, mostly. They become
      // lookup maps when the status→tone map moves into the UI layer.
      'no-nested-ternary': 'warn',

      // 31. Almost all `new Promise((r) => setTimeout(r, ms))`. Harmless, and
      // a one-line fix each; batched rather than scattered through this diff.
      'no-promise-executor-return': 'warn',

      // 26. All but three are unused imports. NOT auto-removed, because two of
      // them are evidence rather than litter: upload.controller.ts imports
      // `Roles`/`UserRole` and applies neither, which is why
      // POST /v1/upload/presign accepts any authenticated caller. Deleting the
      // import would have erased the finding. See the TODO(security) there.
      '@typescript-eslint/no-unused-vars': 'warn',

      // 11. Mostly accumulator mutation in reduce callbacks, which is the one
      // place the pattern is defensible.
      'no-param-reassign': 'warn',
    },
  },

  {
    ignores: ['dist/**', 'node_modules/**', 'contract/**', 'prisma/migrations/**'],
  },
];
