// @marzi/eslint-config/nest — the backend.
//
// NestJS is decorator-and-class-heavy in ways that trip several of the base
// rules for no benefit, so this config turns those off deliberately and adds
// the rules that catch the failure modes this codebase has actually had.

const tsPlugin = require('@typescript-eslint/eslint-plugin');

const base = require('./base');
const { INLINE_BODY_SELECTOR } = require('./lib/rules');

/**
 * @param {{ tsconfigRootDir?: string, ignores?: string[] }} [options]
 * @returns {import('eslint').Linter.Config[]}
 */
function nest(options = {}) {
  return [
    ...base(options),
    {
      files: ['**/*.ts'],
      plugins: { '@typescript-eslint': tsPlugin },
      rules: {
        // `constructor(private readonly x: X) {}` is Nest's DI. Banning
        // parameter properties would mean rewriting every service.
        '@typescript-eslint/parameter-properties': 'off',
        // A controller or service class with only a constructor is normal here.
        '@typescript-eslint/no-extraneous-class': 'off',
        // OFF, and it must stay off. backend/tsconfig.json sets
        // `emitDecoratorMetadata: true`, so TypeScript emits `design:paramtypes`
        // from constructor parameter types and Nest reads it to resolve
        // dependencies. A constructor parameter is a *type position*
        // syntactically, so this rule happily rewrites
        //
        //   import { PrismaService } from '../../prisma/prisma.service';
        // to
        //   import { type PrismaService } from '../../prisma/prisma.service';
        //
        // which erases the import, leaves `design:paramtypes` undefined, and
        // breaks DI at runtime with "Nest can't resolve dependencies" — with a
        // clean typecheck. `--fix` applied this to 308 imports across 298 files
        // on the first run, including PrismaService, Reflector, AuditService and
        // every guard's injected services. Without type information the rule
        // cannot tell a decorator-metadata position from an ordinary one, so
        // there is no safe setting other than off.
        '@typescript-eslint/consistent-type-imports': 'off',

        // The Nest Logger is the interface. A bare console.log survives into
        // the container's stdout with no request id, no level and no context.
        'no-console': 'error',

        // === The failure modes this codebase has actually had ===

        // An empty catch is how app.module.ts's best-effort module loader
        // became able to silently disable tenant isolation: `tryAdd()` wraps
        // TenancyModule in a bare `catch {}`, and if that import ever fails,
        // every query runs across all societies with no error and no log.
        // See docs/guidelines/ARCHITECTURE.md §5.
        'no-empty': ['error', { allowEmptyCatch: false }],

        // Guard the tenancy boundary at lint time. These are not style rules;
        // each one is a route to a cross-tenant read.
        'no-restricted-syntax': [
          'error',
          {
            // The global ValidationPipe can only validate a class. An inline
            // body type means nothing is validated — each one is an open hole.
            // See RULEBOOK.md §12. The existing ones are grandfathered, per
            // file, in backend/eslint.config.mjs.
            selector: INLINE_BODY_SELECTOR,
            message:
              'Inline @Body() type makes the global ValidationPipe a no-op. Use a class-validator DTO.',
          },
        ],

        // The un-extended Prisma client bypasses the tenant extension
        // entirely. $transaction is already in PrismaService's Proxy
        // passthrough, so every query inside the ~20 call sites runs unscoped.
        // Flagged, not banned, because fixing it is a Phase 3a change that
        // stops for human review.
        'no-restricted-properties': [
          'warn',
          {
            object: 'prisma',
            property: '$transaction',
            message:
              'Queries inside $transaction run on the UN-EXTENDED client and are not tenant-scoped. Scope every where clause by hand and flag it in review. See docs/guidelines/ARCHITECTURE.md §5.',
          },
        ],
      },
    },
    {
      // Specs are excluded from tsconfig.json today, which is why
      // tsconfig.spec.json and the typecheck:spec gate exist. Lint them anyway.
      files: ['**/*.spec.ts', 'test/**/*.ts'],
      rules: {
        'no-restricted-syntax': 'off',
        'no-restricted-properties': 'off',
      },
    },
    {
      // The contract emitter, the seed scripts and the Lambda smoke runner are
      // CLI tools. stdout is their interface.
      files: ['scripts/**/*.ts', 'prisma/**/*.ts', 'src/lambda/smoke.ts'],
      rules: { 'no-console': 'off' },
    },
  ];
}

module.exports = nest;
