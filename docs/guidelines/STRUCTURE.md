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
│   ├── ui-core/               Headless component logic           (Phase 2)
│   ├── ui-web/                Web renderers                      (Phase 2)
│   ├── ui-native/             React Native renderers             (Phase 2)
│   ├── api-client/            The typed HTTP client. Owns the transport.
│   ├── mobile-core/           Code shared by the two Expo apps only
│   ├── config/                Shared tsconfigs
│   ├── theme/                 DEPRECATED — re-exports @marzi/tokens
│   └── ui/                    DEPRECATED — zero importers, deleted in Phase 2
├── docs/
│   ├── guidelines/            This framework. The rules.
│   └── *.md                   Audits, plans, screen catalogue, runbooks
├── infra/                     Terraform — AWS Lightsail
├── scripts/                   Repo-level operational scripts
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
│   ├── layout.tsx       Root layout — loads fonts via next/font
│   ├── providers.tsx    The single client boundary for app-wide providers
│   └── globals.css      Token CSS custom properties + Tailwind layers
├── components/          Reusable UI for this app
├── lib/                 api.ts (the app's API wrapper), helpers
└── store/               Redux + RTK Query
```

`app/` holds routing and layout. A `page.tsx` that is 400 lines of form logic
should be a thin route importing a component from `components/`.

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
scripts/                 emit-contract.ts, contract-check.sh
```

`common/` is **platform** code: it may not import from `modules/`. One violation
exists today (`PermissionsGuard` imports `AdminAccessService`) and is tracked in
[ARCHITECTURE.md](ARCHITECTURE.md).

## Where new code goes — decision table

| You are writing                        | It goes in                                                                               |
| -------------------------------------- | ---------------------------------------------------------------------------------------- |
| A screen                               | `apps/<app>/app/<route>/` (routing) + `apps/<app>/src/components/` (logic)               |
| A component only this app uses         | `apps/<app>/src/components/`                                                             |
| A component two apps use               | `packages/ui-native/` or `packages/ui-web/`                                              |
| Component behaviour with no rendering  | `packages/ui-core/`                                                                      |
| A colour, size, radius, duration       | `packages/tokens/src/` — nowhere else                                                    |
| A lint rule                            | `packages/eslint-config/`                                                                |
| An HTTP call                           | `packages/api-client/` (transport) + the app's `src/lib/api.ts` (copy and error mapping) |
| Code for both Expo apps that is not UI | `packages/mobile-core/`                                                                  |
| A new API endpoint                     | `backend/src/modules/<domain>/`                                                          |
| Something cross-cutting in the backend | `backend/src/common/<concern>/`                                                          |
| A one-off operational script           | `scripts/` (repo) or `backend/scripts/`                                                  |
| A rule, decision or standard           | `docs/guidelines/`                                                                       |
| An audit, plan or report               | `docs/`                                                                                  |

## Generated and committed artefacts

These files are generated by a script **and committed**, with a CI job that
regenerates and fails on any diff:

| Artefact                               | Generated by                                     |
| -------------------------------------- | ------------------------------------------------ |
| `backend/contract/openapi.json`        | `pnpm --filter @societyos/backend contract:emit` |
| `backend/contract/routes.snapshot.txt` | same                                             |
| `packages/tokens/generated/**`         | `pnpm --filter @marzi/tokens generate`           |
| `packages/tokens/generated/legacy.cjs` | same — the frozen Brandbook-V4 surface           |

They are committed rather than built on demand for three concrete reasons:
`.npmrc` sets `node-linker=hoisted` + `shamefully-hoist=true` (required for
Amplify's SSR packaging), Metro cannot run a TypeScript build step during an
Expo build, and a hand-synced mirror always drifts —
`packages/theme/tailwind.js` is the proof, having grown a `semantic` block its
own TypeScript source does not have.

Every one of them carries a "generated — do not edit" header, and
`.prettierignore` excludes them, because `lint-staged` formatting a generated
file is enough to make its drift gate permanently red.

## Things in the root that should not be

Recorded so nobody assumes they are load-bearing:

| Path                                            | What it is                                                                                                  |
| ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `.replace-purple.js`                            | A one-shot rebrand regex script, hardcoded to a path on a machine that is not this one. Deleted in Phase 2. |
| `tokens.json`                                   | **Not design tokens.** A DigitalOcean API token. Untracked; rotate and delete it.                           |
| `society_os.jks`                                | An Android keystore. Untracked. Belongs in a secret store.                                                  |
| `latest.json`, `release-builds/`, `screenshot/` | Release scratch output.                                                                                     |
