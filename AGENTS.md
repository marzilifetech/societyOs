# AGENTS.md — `marzi-redesign` (SocietyOS)

The short version, plus the things that will bite you. The full rules are in
[`docs/guidelines/`](docs/guidelines/README.md) — read
[RULEBOOK.md](docs/guidelines/RULEBOOK.md) before writing code,
[ARCHITECTURE.md](docs/guidelines/ARCHITECTURE.md) before touching imports or
data access, [DESIGN-SYSTEM.md](docs/guidelines/DESIGN-SYSTEM.md) before
writing any visual value, [COMPONENTS.md](docs/guidelines/COMPONENTS.md) before
building a screen, and [NOTIFICATIONS.md](docs/guidelines/NOTIFICATIONS.md)
before touching anything that sends one.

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
   Never run `jest -u` to make a refactor pass. An intended visual change, once
   approved, is `jest -u` on one file in a commit of its own named
   `test(<scope>): accept visual change — <Component>`
   ([TESTING.md](docs/guidelines/TESTING.md) §4.1); `pnpm snapshots:check`
   enforces the shape.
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
pnpm --filter @societyos/backend test                 # 74 unit suites
pnpm --filter @societyos/backend contract:check       # route + openapi drift
pnpm --filter @societyos/backend exec jest --config test/jest-e2e.json
pnpm --filter @societyos/resident-app test            # 57 suites, 10 snapshot
pnpm --filter @societyos/staff-app test               # 25 suites, 5 snapshot
pnpm --filter @marzi/ui-native test                   # jest
pnpm --filter @marzi/ui-web test                      # vitest + axe + token-class guard
pnpm --filter @societyos/admin-web build              # Amplify SSR packaging
pnpm --filter @marzi/tokens generate                  # then commit the diff

# repo checks (CI's docs job)
pnpm docs:check          # guideline § references, links, component coverage
pnpm snapshots:check     # the snapshot protocol over origin/main..HEAD
pnpm test:scripts        # the checks' own tests
```

On this machine, jest needs `--no-watchman`, and `node --test` takes files, not
a directory.

The backend e2e suite **truncates every table** and refuses any database whose
name does not end in `_e2e` or `_test`. This machine has ~55 local databases
including the live dev `societyos`. Do not weaken that guard.

## Pitfalls that have already bitten

- **A colour is a ramp and a role.** `primary` is
  `{ DEFAULT, foreground, 50…900 }`. Spreading a semantic string over the ramp
  made every `bg-primary-500` render nothing (`5561d3e`); each Expo app's
  `__tests__/tailwind-config.test.ts` resolves its real config to catch it.
- **`primary` is a fill; `primary-ink` is maroon as text.** It lifts to a light
  rose in dark mode, where `primary` as text fails contrast. Teal is never text
  on a light surface (2.4:1) — use `secondary-ink`.
- **`Constants.isDevice` does not exist** in expo-constants 18. A check on it
  silently skipped push registration on every staff phone. Use `expo-device`;
  `marzi/no-constants-is-device` bans the old one.
- **iOS reads a push's data from `body`.** expo-notifications reads
  `userInfo["body"]`, so a direct APNs payload nests `data` under a top-level
  `body` key, or taps route nowhere. `push-message.ts` does it; a test pins it.
- **Tailwind compiles only what is in `content`.** A package that ships class
  names (`ui-web`, `ui-native`) must be in every consuming app's `content`
  globs, or its classes vanish without an error.
- **`compat.ts` is a bridge, not a source.** Resident's `useTheme()` keys
  (`bgPrimary`, `textSecondary`, …) read the v2 palette through it, so a
  change there repaints every unmigrated screen at once — snapshot-guarded.
  New code reads palette roles via `useDesignSystem()`, never compat keys.
- **NativeWind drops a `Pressable`'s function `style`.**
  `style={({ pressed }) => …}` is never applied under NativeWind 4.1. Use
  `Tappable` from `@marzi/ui-native`.
- **NativeWind drops a `ref` on a phone, not in Jest.** Its JSX wrapper turns
  `ref` into `undefined` on RN 0.81's `TextInput`, `ScrollView`, `View`, `Text`
  and the Touchables, so `ref.current?.focus()` silently does nothing — the
  PIN keyboard never came back. Put `cssInterop={false}` on the element and
  style it with `style`; `marzi/ref-needs-css-interop-off` enforces it.
- **`next dev` caches Tailwind output and routes.** After changing
  `tailwind.config.ts` or adding a route, restart it (and clear
  `apps/admin-web/.next/cache` if the CSS looks stale) before trusting a
  screenshot.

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
