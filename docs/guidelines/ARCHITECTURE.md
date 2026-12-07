# Architecture — `marzi-redesign` (SocietyOS)

This answers **what may import what, and why**. For _where a file goes_, see
[STRUCTURE.md](STRUCTURE.md).

- [1. The package graph](#1-the-package-graph)
- [2. Why the UI library is split in four](#2-why-the-ui-library-is-split-in-four)
- [3. Hard constraints you cannot design around](#3-hard-constraints-you-cannot-design-around)
- [4. Backend bounded contexts](#4-backend-bounded-contexts)
- [5. Tenancy — read before touching data access](#5-tenancy--read-before-touching-data-access)
- [6. The API contract](#6-the-api-contract)
- [7. Known boundary violations](#7-known-boundary-violations)
- [8. Performance — measure first; when Rust would be justified](#8-performance--measure-first-when-rust-would-be-justified)

---

## 1. The package graph

Dependencies point **downward only**. There are no cycles and there is no "just
this once".

```
         apps/admin-web      apps/resident-app      apps/staff-app
               │                 │        │              │   │
               │                 │        └──────┬───────┘   │
               ▼                 ▼               ▼           ▼
         @marzi/ui-web     @marzi/ui-native  @societyos/  @societyos/
               │                 │           mobile-core  api-client
               └────────┬────────┘                             │
                        ▼                                       │
                  @marzi/ui-core ◄──────────────────────────────┘
                        │                                 (types only)
                        ▼
                   @marzi/tokens
                        │
                   (zero deps)
```

### The allowed-dependency matrix

Rows import columns. `·` = forbidden.

| ↓ imports →              | tokens | ui-core |  ui-web  |  ui-native  | api-client | mobile-core | apps  | backend |
| ------------------------ | :----: | :-----: | :------: | :---------: | :--------: | :---------: | :---: | :-----: |
| `@marzi/tokens`          |   —    |    ·    |    ·     |      ·      |     ·      |      ·      |   ·   |    ·    |
| `@marzi/ui-core`         |   ✅   |    —    |    ·     |      ·      |   types    |      ·      |   ·   |    ·    |
| `@marzi/ui-web`          |   ✅   |   ✅    |    —     |    **·**    |     ·      |      ·      |   ·   |    ·    |
| `@marzi/ui-native`       |   ✅   |   ✅    |  **·**   |      —      |     ·      |      ·      |   ·   |    ·    |
| `@societyos/api-client`  |   ·    |    ·    |    ·     |      ·      |     —      |      ·      |   ·   |    ·    |
| `@societyos/mobile-core` |   ✅   |   ✅    |    ·     |     ✅      |     ✅     |      —      |   ·   |    ·    |
| `apps/*`                 |   ✅   |   ✅    | web only | native only |     ✅     |  Expo only  | **·** |    ·    |
| `backend`                |   ·    |    ·    |    ·     |      ·      |     ·      |      ·      |   ·   |    —    |

The two bolded cells are the ones that break production rather than merely
offending taste — see §3.

### Why `ui-core` holds no platform import

`ui-core` is the only place a component's **behaviour** is written once. It
holds hooks, state machines, accessibility prop builders, the `status → tone`
map and formatters. It imports neither `react-dom` nor `react-native`, which
makes it unit-testable in plain Node and — critically — safe for `admin-web`'s
dependency closure to contain.

Prop contracts live there too, as `ComponentContract<P>` types that both
renderers must satisfy. Each renderer's tests assign its components to their
contracts, so a prop renamed on one side only fails the typecheck gate. That is
the entire point of the exercise: `Button` once existed in four places with
`children` vs `label`, `onClick` vs `onPress` and `danger` vs `destructive`, and
nothing caught it. The app-local copies remain until their screens migrate.

---

## 2. Why the UI library is split in four

One combined `ui` package would be simpler to read and impossible to build
here. The split is forced:

1. **`tokens` is separate from `ui-core`** because the backend, the Tailwind
   configs and the Metro configs all need tokens and none of them want React.
2. **`ui-core` is separate from the renderers** because `admin-web`'s build
   must never see `react-native` (§3.1).
3. **`ui-web` and `ui-native` are separate from each other** for the same
   reason, and because they genuinely cannot share an implementation:
   `react-native-web` was considered and rejected — it would make the admin
   console's bundle pay for a native abstraction it never uses, and it would
   make every web styling decision a negotiation with RN's layout model.

Identical **prop contracts** is the goal. Identical class strings is not, and
cannot be (§3.3).

---

## 3. Hard constraints you cannot design around

These are properties of the deploy pipeline, not opinions. Each one has already
broken something.

### 3.1 `admin-web` must never reach `react-native`

`amplify.yml` installs with:

```
pnpm install --frozen-lockfile --filter @societyos/admin-web...
```

— only `admin-web`'s dependency closure, with the comment _"A full-workspace
install makes node_modules so large that Next.js 'Collecting build traces' OOMs
the build container."_

So **any dependency path from `admin-web` to `react-native` breaks the
production web deploy.** Not slowly, not subtly: the build container runs out of
memory. This is why `ui-core` is platform-free and why `ui-web` may not import
`ui-native`.

Enforced twice: `@marzi/ui-web`'s lint config bans `react-native`, `expo`,
`nativewind`, `@marzi/ui-native` and `@societyos/mobile-core` imports; and
`scripts/check-admin-closure.mjs` (CI, `build-admin-web`) walks admin-web's
declared dependency closure — through `@marzi/ui-web` and everything it
depends on — and fails on any path to `react-native`.

### 3.2 Tailwind 3 is the common denominator

| Consumer       | Version           | Why it is pinned                              |
| -------------- | ----------------- | --------------------------------------------- |
| `admin-web`    | Tailwind 3.4      | classic `@tailwind base/components/utilities` |
| `resident-app` | NativeWind 4.1.23 | requires Tailwind 3.x                         |
| `staff-app`    | NativeWind 4.1.23 | requires Tailwind 3.x                         |

The public website is Tailwind v4 and uses `@theme inline`, which is v4-only.
We **adopt its token architecture — HSL triplets in CSS custom properties plus
semantic names — and not its syntax**: `@marzi/tokens` emits `:root` custom
properties plus a v3 `theme.extend` that reads them as
`hsl(var(--primary) / <alpha-value>)`. That is the standard pre-v4 shadcn
setup. It gives the same semantic names, the same `/90` opacity behaviour and
the same dark-mode story with no Tailwind migration.

A v4 migration is a separate decision, gated on NativeWind shipping v4 support.

### 3.3 Senior mode swaps the token scale at **runtime**

`resident-app`'s `useTheme()` reads `useAccessibilityStore(s => s.seniorMode)`
and returns `seniorTokens` or `defaultTokens` — different font sizes, different
touch targets, different contrast. NativeWind 4.1 compiles class names
statically and cannot express that.

Therefore **`ui-native` is StyleSheet + `useTokens()`**, with `className` as an
passthrough for colour and layout. This is not a preference — it is the only
design
that keeps an accessibility feature working.

**Corrected after building it:** an earlier draft of this section said
"NativeWind is supported, never required". That was imprecise. `ui-native`
declares `nativewind` as a peer dependency and uses class names freely — for
**colour and layout**, which do not change between scales. The constraint is
narrower and sharper than "no class names":

> A class name in `@marzi/ui-native` may never carry a **size**.

`text-base`, `h-12`, `px-4`, `gap-3`, `leading-tight`, `min-w-*` and the rest
are a lint **error** in that package, enforced by a `no-restricted-syntax`
selector over `className` attributes. Sizes come from `useTokens()` into
`StyleSheet` values. The rule flagged every one of `DateField`'s sizes the first
time it ran, which is the evidence that the distinction needed enforcing rather
than documenting.

### 3.4 Generated files are committed

See [STRUCTURE.md](STRUCTURE.md) §Generated artefacts. Metro cannot run a build
step mid-Expo-build, and the hoisted node_modules layout means a generator in
the install graph is a liability.

### 3.5 `main` is a deploy

`deploy-backend.yml` deploys the backend on push to `main` and runs
`prisma db push`. Amplify deploys `admin-web` on push. There is no staging gate
in between. Hence: never commit to `main`.

### 3.6 The app's Tailwind compiles the library's classes

`@marzi/ui-web` ships class names, not CSS. admin-web's Tailwind compiles them:
its `content` includes `packages/ui-web/src` (minus tests), and its theme
spreads `tailwindThemeExtend` from `@marzi/tokens/tailwind` — role keys only
(`rounded-card`, `text-body`, `shadow-card`), beside Tailwind's own, so not one
existing admin class changed meaning. The console's pre-v2 primary ramp keeps
precedence until its visible switch; bare `bg-primary` (ui-web) reads the token
variables from `@marzi/tokens/css`, imported in the root layout.

A class that is not in the content globs is not compiled, silently: when you add
a package that ships classes, add it to every consuming app's `content`. ui-web's
own gallery test checks that every class it renders exists in the token theme
(TESTING.md §9).

---

## 4. Backend bounded contexts

The backend is **one deployable service** with **declared internal
boundaries**. Those two halves of the sentence are both load-bearing.

### 4.1 The contexts

| Context            | Modules                                                                                  |
| ------------------ | ---------------------------------------------------------------------------------------- |
| `core-identity`    | auth, society, resident, staff, family-member, property, infrastructure, vehicle, upload |
| `service-ops`      | service-request, complaint, help-request, feedback, vendor                               |
| `community-social` | community, staff-community, notice, event, agm, document-request, canteen                |
| `security-gate`    | visitor, sos, package, parking, security                                                 |
| `payments`         | maintenance, wallet, subscription                                                        |
| `home-services`    | housekeeping, laundry, pest-control, domestic-help, concierge, amenity, travel-request   |
| `health-medical`   | medical, health, compliance                                                              |
| `platform-admin`   | admin, admin-access, dev, media, translate, app-policy, notification, notifications      |

Cross-module coupling is genuinely low — **14 import edges across 47 modules**.

`platform-admin` is _allowed to depend on every other context_, because a
back-office façade honestly is cross-cutting. Pretending otherwise is how
`admin.service.ts` reached 3,789 lines and `admin.controller.ts` reached 115
routes: the boundary was undeclared, so everything went there.

### 4.2 These are a declared boundary, not a proven one

`backend/src/lambda/module-groups.ts` defines a `MODULE_GROUPS` map that looks
like evidence of a working per-context deploy. **It is a design sketch.**
Verified:

- `infra/` contains only `aws_lightsail_*` — zero `aws_lambda_function`, zero
  API Gateway. No workflow mentions lambda.
- `MODULE_GROUPS` omits **7 of the 47 modules**: `admin-access`, `app-policy`,
  `dev`, `media`, `notification`, `notifications`, `translate`.
- `core-identity` **cannot boot**: it contains `AdminModule`, whose controller
  uses `PermissionsGuard`, which injects `AdminAccessService`, which is provided
  only by `AdminAccessModule`, which is imported only in `app.module.ts`.
- 8 of the 9 cross-module edge-sets _cross_ a context boundary, so as real npm
  packages `core-identity` would depend on nearly everything.

So the contexts are enforced as **path-alias boundaries in one package**
(`contexts.manifest.ts` + `eslint-plugin-boundaries`), with `MODULE_GROUPS`
**derived** from the manifest rather than hand-maintained. A spec asserts every
directory under `src/modules/` appears in exactly **one** context — which is red
on day one with those 7 orphans, and that is the point.

Eight workspace packages were considered and rejected: the hoisted-tree
constraint (§3.1) makes eight more manifests actively harmful, and for a
single-deploy backend independent versioning is a liability. Promotion to real
packages stays possible later — the manifest already describes the split.

---

## 5. Tenancy — read before touching data access

SocietyOS is multi-tenant on `societyId`. Three mechanisms run concurrently:

1. **`TenantMiddleware`** populates an `AsyncLocalStorage` store from the
   authenticated request.
2. **A Prisma client extension** (`common/tenancy/tenant.extension.ts`) injects
   `where: { societyId }`, applied in `PrismaService` through a `Proxy` over the
   model accessors.
3. **~300 hand-written `@SocietyId()` / `where: { societyId }` scopes** in
   services.

### The extension fails _open_, in five documented ways

| #   | Behaviour                                                                                        | Consequence                                                                                                                                                                                                                                                                                                                  |
| --- | ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | `if (!societyId) return query(args)`                                                             | No tenant context ⇒ **no scoping at all**. The store is populated only by `TenantMiddleware`, registered only by `TenancyModule.configure()`, and `TenancyModule` loads through a best-effort `tryAdd()` with a bare `catch {}`. If that import ever fails, every query runs across all societies, with no error and no log. |
| 2   | `findUnique`, `findUniqueOrThrow`, `update`, `delete`, `upsert` are excluded from auto-injection | Exactly audit defect B-05. The one reported instance was fixed; the class is open.                                                                                                                                                                                                                                           |
| 3   | `DIRECT_TENANT_SCOPED` lists ~38 of **88** models                                                | Anything unlisted falls straight through. `AdminRole` and `SocietyAdmin` have a `societyId` column and are in **neither** allow-list — that is unscoped _authorization_ data, i.e. privilege escalation, not just a leak. Same for `GuestParkingLog`, `NotificationLog`, `RecurringNotification`.                            |
| 4   | `$transaction` is in the `PrismaService` `Proxy` passthrough                                     | It returns the **un-extended** client, so every query inside the ~20 `$transaction` call sites runs unscoped.                                                                                                                                                                                                                |
| 5   | `create-lambda-app.ts` imports neither `TenancyModule` nor `AuditModule`                         | On that path `getTenantContext()` is always `undefined`, so case 1 applies to everything.                                                                                                                                                                                                                                    |

Plus: `auditWriter` defaults to a **no-op**, overridden only by
`ComplianceModule` — also a `tryAdd` import — so `CROSS_TENANT_ACCESS` events
can be discarded silently too.

43 of the 88 Prisma models have **no `societyId` column at all**, so the
extension is structurally incapable of scoping them. `Resident` is one of those
43 — it is not a special case, and it must be scoped via `user.societyId`.

### What this means for you

> **The ~300 hand-written scopes are load-bearing, not redundant.** They are
> what actually protects cases 2–5. Do not remove one because "the extension
> handles it".

- New code adds its explicit scope **and** relies on the extension. Defence in
  depth; the extension already throws `CROSS_TENANT_ACCESS` when the two
  disagree, which is a free consistency check.
- Never reach for the un-extended client.
- Any change to `common/tenancy/`, `prisma.service.ts`, the guards or a
  `$transaction` **stops for human review regardless of green CI.** Silent
  isolation loss does not show up in tests, and `docs/AUDIT-2026-10.md` lists 13
  past near-misses.
- Hardening ships behind `TENANCY_ENFORCEMENT=off|shadow|enforce`, default
  `shadow` — the extension logs what it _would_ inject versus what the caller
  supplied, and executes the caller's query unchanged. Rollback is an env var,
  not a revert.

### Open, verified, unfixed

`backend/test/support/tenancy-gaps.ts` holds two **shrink-only** allowlists,
pinned by `it.failing` characterisation tests:

```
GET /v1/societies            → 200 with no Authorization header
GET /v1/societies/:id        → 200 with no Authorization header
GET /v1/societies/:id/flats  → 200 with no Authorization header
```

No `@UseGuards` on the handlers, and `Society` sits in the extension's
`CROSS_TENANT_MODELS` allow-list, so Prisma deliberately does not scope it
either. Those lists may only ever **shrink**. Adding an entry means you are
documenting a new hole, which needs the same review as the code that opened it.

---

## 6. The API contract

44 hand-written types cover **573 routes**. The contract is made mechanical in
two layers rather than one, because codegen cannot yet do the job:

`@ApiResponse`, `@ApiOkResponse`, `@ApiCreatedResponse` and `@ApiQuery` are
**zero** across all 50 controllers. The 509 `@ApiProperty` /
`@ApiPropertyOptional` decorators sit on **request** DTOs. The Nest CLI plugin
annotates DTO classes; it does not infer response schemas from handler return
types. So an emitted spec describes every path, method, param and request body
accurately and gives all 573 routes an **empty response schema** — while the 44
hand-written types are precisely the response shapes.

**Layer 1 (ships now).** Emit and commit `openapi.json`, generate `paths.d.ts`
with `openapi-typescript` (types only, zero runtime), and derive a 573-member
`ApiRoute` union. App wrappers type their path argument as `ApiRoute`, so a
typo'd or deleted route becomes a compile error _in the app_. That mechanically
replaces hand-checking 548 call sites. The 44 types move verbatim into
`packages/api-contract/src/responses/` — relocated, not yet generated.

**Layer 2 (a ratchet).** A `@Returns(dto, { paginated })` decorator, applied per
context in app-facing order. CI fails only when the annotated-route **count
decreases**, so it starts at 0/573 without going red. When a context reaches
100%, its `responses/*.ts` flips from hand-written to generated under the **same
exported name** — so the apps never change.

`ApiClient` **keeps** its hand-written refresh-rotation logic. It has real tests
for single-in-flight refresh, `[0, 400, 1200]ms` backoff and terminal 401 codes.
Nothing may own the transport except `ApiClient`, which is why `orval` and
`swagger-typescript-api` were both rejected — they want to generate the client,
not just the types.

### `routes.snapshot.txt` is the refactor gate

```
GET    /v1/societies | guards=NONE | roles=- | perms=-
DELETE /v1/admin/residents/:id | guards=JwtAuthGuard,PermissionsGuard | roles=ADMIN,SUPER_ADMIN | perms=residents:write
```

One sorted line per route, read from the decorator metadata rather than the
Express router, so guard information sits next to the path. **Byte-identical
before and after** proves in a single diff that a refactor moved no route and
dropped no guard. That, plus the generated two-society cross-tenant suite, is
the binding gate for every backend refactor.

`guards=NONE` means no guard _decorator_. Ten routes are in that state and six
are legitimately public (health, readyz, auth/refresh, care-handoff,
version-policy, and `notifications/devices/release`, which proves possession via
the push token and is rate-limited). The other four are §5's open finding.

---

## 7. Known boundary violations

Recorded so they are debt, not precedent. This table is the only record: none
is marked in code (an earlier version of this page said each was a
`// TODO(arch)`; none ever was). Fixing one in `common/tenancy` or
`common/auth` is a stop-and-ask change.

| Violation                                                                                                                                                                                      | Why it is wrong                                                                                 | Status             |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ------------------ |
| `common/guards/permissions.guard.ts` imports `AdminAccessService` from `modules/admin-access`                                                                                                  | Platform code depending upward on a feature module. It is also why `core-identity` cannot boot. | Phase 3a           |
| `common/auth/jwt-core.module.ts` and `common/tenancy/tenant.middleware.ts` import `modules/auth`                                                                                               | Platform code depending upward on a feature module — found December 2026                        | Phase 3a           |
| `$transaction` returns the un-extended Prisma client                                                                                                                                           | Defeats tenancy for ~20 call sites                                                              | Phase 3a           |
| `modules/admin` cross-injects `ServiceRequestService`                                                                                                                                          | Crosses a context boundary                                                                      | Phase 3d           |
| `admin.service.ts` is 4,047 lines; `admin.controller.ts` has 115 routes                                                                                                                        | Not a boundary, a bucket                                                                        | Phase 3d           |
| Notifications live in three places: `modules/notification/` (one `notifyUser`), `modules/notifications/` (devices, inbox, preferences, the push doctor), `common/notification/` (the pipeline) | The dead `common/push/` was deleted in December 2026; the rest should be one context            | Phase 3b           |
| `AuditInterceptor` is provided and exported but never registered as `APP_INTERCEPTOR`                                                                                                          | Audit logging is not actually global                                                            | Phase 3a           |
| The 4 global providers are duplicated between `app.module.ts` and `lambda/create-lambda-app.ts`                                                                                                | Two bootstraps that must be kept in sync by hand                                                | Phase 3b           |
| 28 ad-hoc `@Query('page'\|'limit'\|'cursor')` across 11 controllers                                                                                                                            | `PaginatedResponse<T>` exists client-side only                                                  | Phase 3b           |
| 52 inline `@Body()` types, counted per file in `backend/eslint-suppressions.json` (may only shrink)                                                                                            | The global `ValidationPipe` is a no-op on them                                                  | Phase 3b           |
| `@societyos/ui` is a declared dependency of `admin-web` and `resident-app` with zero imports, and renders `<div>`/`<button>`                                                                   | Could never have worked in an Expo app                                                          | Deleted in Phase 2 |

---

## 8. Performance — measure first; when Rust would be justified

The backend is database-bound CRUD. Prisma's query engine is already Rust, and
nothing CPU-heavy runs on the request path. The costs that matter are known and
are Node and SQL fixes:

- list queries with no `take` (163 of 214 `findMany` calls);
- over-fetched relations (`include: { user: true }` on hot lists);
- three to five queries per request in the auth chain;
- per-recipient push: `send()` runs its own preference, device and log queries
  for each user, so a caller that loops over recipients pays that per recipient
  (society broadcasts already batch theirs);
- missing indexes on `Visitor`, `MaintenanceBill` and `ServiceRequest`.

**Measure first.** Per-route latency (p50/p95/p99) from the request logs —
each "request completed" line carries its route template, and
`backend/scripts/perf/latency-report.ts` turns a log into the table — the
`runtime` line every minute (event-loop delay p50/p99/max, RSS, heap), slow
queries from the database, and k6
scenarios (resident home, staff gate, admin dashboard, SOS) at 500 virtual users
against a local stack limited to 2 CPUs — never against production
([`backend/scripts/perf/README.md`](../../backend/scripts/perf/README.md) runs
them). Fix in
order of gain against risk: the connection pool, the auth chain, pagination,
`select` over `include`, sockets instead of polling, indexes where measurement
shows a need.

**Rust is justified only when all three hold**, measured after those fixes, at
the target load:

1. more than 60% of on-CPU time is in this app's own JavaScript — not in
   Postgres, Prisma or JSON serialisation;
2. the hot routes spend more than 20 ms of their own CPU time per request, at the
   median;
3. meeting p95 < 1.5 s would take more than four Node processes on the next
   instance size, or the extra infrastructure over twelve months would cost more
   than the rewrite.

Today's load is about a hundredth of that line. Until a measurement crosses it,
a rewrite is a cost with no benefit — and a second language the team has to
operate.
