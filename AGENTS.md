# AGENTS.md — `marzi-redesign` (SocietyOS)

The short version, plus the things that will bite you. The full rules are in
[`docs/guidelines/`](docs/guidelines/README.md) — read
[RULEBOOK.md](docs/guidelines/RULEBOOK.md) before writing code,
[ARCHITECTURE.md](docs/guidelines/ARCHITECTURE.md) before touching imports or
data access, and [DESIGN-SYSTEM.md](docs/guidelines/DESIGN-SYSTEM.md) before
writing any visual value.

## What this repo is

A pnpm + turbo monorepo for **Marzi Senior Community**, a multi-tenant society
management product for an audience that is mostly 50+.

| Workspace           | Stack                                             |
| ------------------- | ------------------------------------------------- |
| `apps/admin-web`    | Next.js 15 App Router — society admin console     |
| `apps/resident-app` | Expo 54 / RN 0.81 — residents                     |
| `apps/staff-app`    | Expo 54 / RN 0.81 — guards, housekeeping, doctors |
| `backend`           | NestJS 10 + Prisma 6 + PostgreSQL, 573 routes     |
| `packages/*`        | Shared tokens, lint config, UI, API client        |

## Stop and ask before you do any of these

1. **Anything under `backend/src/common/tenancy/`, `prisma.service.ts`, the
   guards, or any `$transaction`.** Tenant isolation does not show up in tests
   when it breaks. `docs/AUDIT-2026-10.md` lists 13 past near-misses.
2. **Anything in payments** — Razorpay, wallet, maintenance, subscription.
3. **`prisma/schema.prisma` or a migration.** `deploy-backend.yml` runs
   `prisma db push` on every push to `main`, so a schema edit is a production
   DDL change.
4. **A committed snapshot changing.** `.snap` files are the visual contract.
   Never run `jest -u` to make a refactor pass.
5. **A committed generated artefact changing** —
   `backend/contract/routes.snapshot.txt`, `openapi.json`,
   `packages/tokens/generated/**`.
6. **Pushing to `main`.** `main` is a deploy. There is no staging gate.

## Five constraints that are not negotiable

These are properties of the deploy pipeline. Each has already broken something.

1. **`admin-web` must never reach `react-native`.** `amplify.yml` installs only
   `--filter @societyos/admin-web...` because a full-workspace install OOMs
   Next.js's "Collecting build traces". A dependency path from `admin-web` to
   `react-native` breaks the production web deploy.
2. **Tailwind 3 is the ceiling.** `admin-web` is Tailwind 3.4; both Expo apps are
   NativeWind 4.1.23, which requires Tailwind 3.x. The public site's
   `@theme inline` is v4-only — adopt its token _architecture_, not its syntax.
3. **Senior mode swaps the token scale at runtime** via zustand. NativeWind
   compiles classes statically, so native components take sizes from
   `useTokens()` into `StyleSheet`, never from class names.
4. **Generated files are committed**, because Metro cannot run a build step
   mid-Expo-build and a hand-synced mirror always drifts. They are in
   `.prettierignore`, because `lint-staged` reformatting one makes its drift
   gate permanently red.
5. **`strict` is on everywhere except `backend`**, which has `strictNullChecks`
   - `noImplicitAny` only. Write new backend code as if full `strict` were on.

## The ten rules you will actually use

1. Import through the `@/` alias. Relative imports only for siblings.
2. No raw hex colours. Colours come from `@marzi/tokens`. Error in packages,
   warning-ratcheting-to-error in apps.
3. No `console.log`. `warn`/`error` are allowed; CLI scripts under `scripts/`
   are exempt.
4. No empty `catch {}`. An empty catch is how this repo's optional-module loader
   became able to silently disable tenant isolation.
5. Every backend request body is a class-validator DTO. An inline
   `@Body() body: { … }` makes the global `ValidationPipe` a no-op — 52 do this
   today, each an open hole, counted in `backend/eslint-suppressions.json` (may
   only shrink). A new one is a lint error.
6. Every backend route declares its guard. A deliberately public route carries
   `@Public()` **and a comment saying why**.
7. Server Components by default in `admin-web`. `'use client'` goes on the
   smallest component that needs it.
8. Touch targets ≥ 48px, ≥ 56px in senior mode. Every animation honours
   `prefers-reduced-motion`.
9. Tests before implementation where the change is testable: write it, watch it
   fail, then implement.
10. Conventional commits, `<type>(<scope>): <subject>`. Never commit to `main`.

## The review question for a test

> **What change to `src/` would make this test fail?**

If the answer is "none", it is theatre. This repo had 19 backend e2e specs that
asserted against closures defined inside themselves — they would have passed
with tenant isolation deleted entirely, and they had never run in CI. See
[TESTING.md](docs/guidelines/TESTING.md) §6.

## Commands

```bash
pnpm install

# the gate — all of these before a PR is ready
pnpm lint && pnpm typecheck && pnpm test && pnpm knip && pnpm format:check

# per target
pnpm --filter @societyos/backend test                 # 67 unit suites
pnpm --filter @societyos/backend contract:check       # route + openapi drift
pnpm --filter @societyos/backend exec jest --config test/jest-e2e.json
pnpm --filter @societyos/resident-app test            # 69 suites, 9 snapshot
pnpm --filter @societyos/staff-app test               # 27 suites, 3 snapshot
pnpm --filter @societyos/admin-web build              # Amplify SSR packaging
pnpm --filter @marzi/tokens generate                  # then commit the diff
```

The backend e2e suite **truncates every table** and refuses any database whose
name does not end in `_e2e` or `_test`. This machine has ~55 local databases
including the live dev `societyos`. Do not weaken that guard.

## Known-open, verified, unfixed

Pinned by `it.failing` in `backend/test/support/tenancy-gaps.ts`:

```
GET /v1/societies            → 200 with no Authorization header
GET /v1/societies/:id        → 200 with no Authorization header
GET /v1/societies/:id/flats  → 200 with no Authorization header
```

No `@UseGuards` on the handlers, and `Society` is in the tenant extension's
`CROSS_TENANT_MODELS` allow-list, so Prisma does not scope it either. Awaiting a
decision on whether it is hotfixed ahead of the framework work.

## Secrets sitting in the working tree

Untracked, so not in git history, but present and worth rotating:
`tokens.json` (a DigitalOcean API token — **not** design tokens),
`society_os.jks`, `backend/.env`. Separately, `docs/AUDIT-2026-10.md` B-10 is
still open: Android upload-keystore passwords **are** committed, at
`apps/@devamakersverse__Marzi-keystore-credentials.md`, and need a key rotation
plus a history rewrite.
