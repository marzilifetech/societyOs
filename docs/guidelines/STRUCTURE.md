# Repository Structure — `marzi-redesign` (SocietyOS)

This answers one question: **where does this file go?** For _what may import
what_, see [ARCHITECTURE.md](ARCHITECTURE.md).

## The tree

```
marzi-redesign/
├── apps/                      Deployable products. Never imported by anything.
│   ├── admin-web/             Next.js 15 App Router — society admin console
│   ├── resident-app/          Expo 54 / RN 0.81 — the resident app
│   └── staff-app/             Expo 54 / RN 0.81 — guards, housekeeping, doctors
├── backend/                   NestJS 10 + Prisma 6 + PostgreSQL. One service.
├── packages/                  Shared code. Imported; never deployed.
│   ├── tokens/                Brand tokens — the single source  ✅
│   ├── eslint-config/         The lint ruleset                   ✅
│   ├── ui-core/               Headless component logic           ✅
│   ├── ui-web/                Web renderers (admin-web only)     ✅
│   ├── ui-native/             React Native renderers             ✅
│   ├── api-client/            The typed HTTP client. Owns the transport.
│   ├── mobile-core/           Code shared by the two Expo apps only
│   ├── config/                Shared tsconfigs
│   └── theme/                 DEPRECATED — re-exports @marzi/tokens (compat
│                              shape) and its generated Tailwind surface
├── docs/
│   ├── guidelines/            This framework. The rules.
│   ├── visual-baseline/       Screenshots taken before a visible change
│   └── *.md                   Audits, plans, screen catalogue, runbooks
├── infra/                     Terraform — AWS Lightsail
├── scripts/                   Repo checks (CI) and operational scripts
└── .github/workflows/         CI and deploys
```

`pnpm-workspace.yaml` declares exactly three globs: `apps/*`, `packages/*`,
`backend`. A directory outside those is not a workspace and its `package.json`
will be ignored.

## The one-line rule for each tier

| Tier         | Contains                                         | Rule                                                                                       |
| ------------ | ------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| `apps/*`     | Screens, routes, navigation, app-specific wiring | May import any package. **May not import another app.**                                    |
| `packages/*` | Anything two consumers need                      | May import packages below it in the graph. **May never import an app or the backend.**     |
| `backend`    | The API                                          | Imports `packages/*` only for genuinely shared contracts. Owns its own internal structure. |

If you are about to import from one app into another, the code belongs in a
package. If a package needs to know which app it is running in, the abstraction
is wrong — pass it in.

## Inside an app

### `apps/admin-web` (Next.js App Router)

```
src/
├── app/                 Routes. Next's own file names.
│   ├── (authed)/        Route group behind the auth layout
│   ├── (dev)/catalog/   The @marzi/ui-web catalog — 404 in production
│   │                    unless DS_CATALOG=1
│   ├── care/            The in-app resident portal — app look, senior rules
│   ├── layout.tsx       Root layout — next/font, and @marzi/tokens/css
│   ├── providers.tsx    The single client boundary for app-wide providers
│   └── globals.css      Base styles + Tailwind layers
├── components/          Reusable UI for this app
├── lib/                 api.ts (the app's API wrapper), helpers
└── store/               Zustand stores (auth, care auth); server state is
                         React Query, set up in providers.tsx
```

`app/` holds routing and layout. A `page.tsx` that is 400 lines of form logic
should be a thin route importing a component from `components/`.

New shared UI comes from `@marzi/ui-web`; `components/` keeps only what is this
console's own. admin-web's `tailwind.config.ts` must list
`packages/ui-web/src` in `content` — a class missing from the content globs is
silently not compiled ([ARCHITECTURE.md](ARCHITECTURE.md) §3.6).

### `apps/resident-app` and `apps/staff-app` (Expo Router)

```
app/                     Routes only. Kebab-case. Layout + navigation.
├── (auth)/              Unauthenticated group
├── (tabs)/              The tab bar
└── <feature>/           Feature routes, e.g. visitors/[id].tsx
src/
├── components/          Shared-within-this-app UI
├── hooks/               Including every native-module wrapper
├── contexts/            React context providers
├── lib/                 api.ts, platform helpers
├── store/               Zustand stores
├── theme/               Token access (re-exports the token package)
└── utils/               Pure functions. The most testable code in the app.
```

Two differences between the apps, both intentional and both recorded rather than
silently "fixed":

- `resident-app` aliases `@/*` → `./src/*`; `staff-app` aliases `@/*` → `./*`.
  See [RULEBOOK.md](RULEBOOK.md) §4.1.
- `resident-app` sets `preserveSymlinks: true` in its tsconfig; `admin-web` does
  not. `resident-app` needs it because Metro resolves workspace packages through
  pnpm's symlinks and loses module identity without it — which shows up as two
  copies of React. `admin-web` must not set it, because Next's build traces real
  paths.

### `backend/src`

```
src/
├── main.container.ts    The Lightsail/Docker entrypoint. The real one.
├── app.module.ts        The full module graph
├── modules/<domain>/    One directory per bounded domain
│   ├── *.controller.ts  Thin. Validate, delegate, map.
│   ├── *.service.ts     Business logic
│   ├── dto/             class-validator request DTOs
│   └── *.spec.ts        Unit tests, colocated
├── common/              Cross-cutting platform code
│   ├── tenancy/         The Prisma tenant extension + AsyncLocalStorage
│   ├── audit/           Audit logging
│   ├── guards/          JwtAuthGuard, RolesGuard, PermissionsGuard
│   ├── decorators/      @Roles, @RequirePermission, @SocietyId
│   └── …                config, filters, interceptors, logging, storage
├── prisma/              PrismaService (applies the tenant extension)
└── lambda/              An unshipped per-context deploy sketch. See ARCHITECTURE.md.
contract/                Committed API contract. CI fails if it drifts.
├── openapi.json
└── routes.snapshot.txt  573 routes with guards, roles and permissions
test/                    e2e suite. Real app, real Postgres.
├── support/             env guard, app boot, two-society seed
└── generated/           Suites generated from the route manifest
scripts/                 emit-contract.ts, contract-check.sh; ops/ holds one-off
                         SQL that needs approval before it runs
eslint-suppressions.json The inline-@Body() ratchet — may only shrink
```

`common/` is **platform** code: it may not import from `modules/`. Three
violations exist today — `PermissionsGuard` imports `AdminAccessService`, and
`common/auth/jwt-core.module.ts` and `common/tenancy/tenant.middleware.ts`
import from `modules/auth` — and are tracked in
[ARCHITECTURE.md](ARCHITECTURE.md) §7.

### `scripts/` (repo root)

| Script                                       | What it checks or does                                                                     |
| -------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `check-admin-closure.mjs`                    | admin-web's dependency closure never reaches `react-native` (CI, `build-admin-web`)        |
| `check-docs.mjs`                             | `docs/guidelines` section references, links, and a COMPONENTS.md entry per component       |
| `check-snapshot-commits.mjs` (+ `.test.mjs`) | the snapshot protocol, TESTING.md §4.1; `snapshot-commits.allow` lists old exceptions      |
| `push-smoke.sh`                              | fires a dev test push at a running non-production backend; passes if the unread count rose |
| `replace-it-todo.cjs`                        | one-off: rewrote `it.todo` as `it.skip` in the mobile e2e specs                            |

The checks run as `pnpm docs:check`, `pnpm snapshots:check` and
`pnpm test:scripts`.

## Where new code goes — decision table

| You are writing                        | It goes in                                                                                                                                    |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| A screen                               | `apps/<app>/app/<route>/` (routing) + `apps/<app>/src/components/` (logic)                                                                    |
| A screen's loading/empty/error states  | `AsyncState` from the design system — never a hand-rolled spinner or message                                                                  |
| A component only this app uses         | `apps/<app>/src/components/`                                                                                                                  |
| A component two apps use               | `packages/ui-native/` or `packages/ui-web/`                                                                                                   |
| A design-system component              | Its props contract in `packages/ui-core/src/contract.ts`, a renderer in `ui-native` and/or `ui-web` with tests, and an entry in COMPONENTS.md |
| Component behaviour with no rendering  | `packages/ui-core/`                                                                                                                           |
| A colour, size, radius, duration       | `packages/tokens/src/` — nowhere else                                                                                                         |
| A lint rule                            | `packages/eslint-config/`                                                                                                                     |
| An HTTP call                           | `packages/api-client/` (transport) + the app's `src/lib/api.ts` (copy and error mapping)                                                      |
| Code for both Expo apps that is not UI | `packages/mobile-core/`                                                                                                                       |
| A new API endpoint                     | `backend/src/modules/<domain>/`                                                                                                               |
| Something cross-cutting in the backend | `backend/src/common/<concern>/`                                                                                                               |
| A repo-wide check for CI               | `scripts/*.mjs`, plus a `*.test.mjs` beside it when it has logic to pin                                                                       |
| A one-off operational script           | `scripts/` (repo) or `backend/scripts/`                                                                                                       |
| A rule, decision or standard           | `docs/guidelines/`                                                                                                                            |
| An audit, plan or report               | `docs/`                                                                                                                                       |

## Generated and committed artefacts

These files are generated by a script **and committed**, with a CI job that
regenerates and fails on any diff:

| Artefact                               | Generated by                                     |
| -------------------------------------- | ------------------------------------------------ |
| `backend/contract/openapi.json`        | `pnpm --filter @societyos/backend contract:emit` |
| `backend/contract/routes.snapshot.txt` | same                                             |
| `packages/tokens/generated/**`         | `pnpm --filter @marzi/tokens generate`           |

They are committed rather than built on demand for three concrete reasons:
`.npmrc` sets `node-linker=hoisted` + `shamefully-hoist=true` (required for
Amplify's SSR packaging), Metro cannot run a TypeScript build step during an
Expo build, and a hand-synced mirror always drifts —
`packages/theme/tailwind.js` was the proof, having grown a `semantic` block its
own TypeScript source did not have. It now re-exports the generated file.

Every one of them carries a "generated — do not edit" header, and
`.prettierignore` excludes them, because `lint-staged` formatting a generated
file is enough to make its drift gate permanently red.

Two more committed files are written by a tool but gated differently:

- `backend/eslint-suppressions.json` — written by ESLint's
  `--suppress-rule`/`--prune-suppressions`. Lint fails when it lists a
  suppression that no longer occurs, so after fixing one, prune and commit the
  smaller file. Also in `.prettierignore`.
- `docs/visual-baseline/<yyyy-mm>/` — screenshots taken before a visible change.
  Never regenerated: a PR that changes what users see compares against them.

## Things in the root that should not be

Recorded so nobody assumes they are load-bearing:

| Path                                            | What it is                                                                        |
| ----------------------------------------------- | --------------------------------------------------------------------------------- |
| `tokens.json`                                   | **Not design tokens.** A DigitalOcean API token. Untracked; rotate and delete it. |
| `society_os.jks`                                | An Android keystore. Untracked. Belongs in a secret store.                        |
| `latest.json`, `release-builds/`, `screenshot/` | Release scratch output.                                                           |
