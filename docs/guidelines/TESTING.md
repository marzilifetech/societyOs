# Testing — `marzi-redesign` (SocietyOS)

A test's job is to fail when behaviour changes. A test that cannot fail is worse
than no test, because it buys confidence it has not earned — this repo had 19 of
those (§6), and they are the reason the framework work started with a safety net
instead of a refactor.

- [1. Runners](#1-runners)
- [2. What must be tested](#2-what-must-be-tested)
- [3. How to write one](#3-how-to-write-one)
- [4. Snapshots are the visual contract](#4-snapshots-are-the-visual-contract)
- [5. Backend e2e](#5-backend-e2e)
- [6. The anti-pattern, named](#6-the-anti-pattern-named)
- [7. The ratchet](#7-the-ratchet)
- [8. What CI runs](#8-what-ci-runs)

---

## 1. Runners

| Target                 | Runner             | Suites today | Notes                                       |
| ---------------------- | ------------------ | ------------ | ------------------------------------------- |
| `backend` unit         | Jest               | 67           | Colocated `*.spec.ts` next to the subject   |
| `backend` e2e          | Jest + supertest   | 21           | Real `AppModule`, real Postgres, real Redis |
| `apps/resident-app`    | Jest + `jest-expo` | 69           | Includes 9 committed snapshot suites        |
| `apps/staff-app`       | Jest + `jest-expo` | 27           | Includes 3 committed snapshot suites        |
| `apps/admin-web`       | Playwright         | 18 e2e       | **No unit runner yet**                      |
| `packages/api-client`  | Jest               | 7            |                                             |
| `packages/mobile-core` | Jest               | 3            |                                             |
| `packages/tokens`      | Jest               | —            | A generator-diff test, not behaviour        |

Two gaps worth naming rather than hiding: `admin-web` has no unit test runner at
all, and `packages/theme` / `packages/ui` have no `test` script, so
`turbo run test` silently skips them.

## 2. What must be tested

Ordered by how much a failure costs, which is the only ordering that matters:

### Tier 1 — a bug here is a security or money incident. No exceptions.

- **Tenant isolation.** Every route that takes an id gets a
  society-A-token-against-society-B-resource assertion. This is generated from
  the route manifest, so it covers routes nobody wrote a test for.
- **Authentication and authorization.** Every route's guards, roles and
  permissions are pinned in `backend/contract/routes.snapshot.txt`, and CI fails
  on a diff.
- **Payments.** Razorpay order creation, webhook signature verification,
  idempotency, ledger arithmetic.
- **SOS and emergency flows.** A missed notification here is a safety event.
- **Consent and audit logging.** Compliance obligations, not features.

### Tier 2 — a bug here is a support ticket from every society.

- Any pure function in `src/utils/` or `src/lib/` — these are the cheapest and
  highest-yield tests in the repo.
- Date, time and timezone handling. `DateField` has a real cross-app
  divergence: `resident-app` implements an Android two-leg `datetime` picker
  chain that `staff-app` lacks, and the two parse YMD differently.
- API error mapping: every error code an app switches on.
- Token refresh: single-in-flight refresh, `[0, 400, 1200]ms` backoff, terminal
  401 handling. `api-client` has these; they must not regress.
- Offline and retry behaviour.

### Tier 3 — a bug here is visible but recoverable.

- Component rendering per `tone` and `size`, via snapshots (§4).
- Senior mode: a component that hardcodes a size has broken an accessibility
  feature, and a snapshot taken in both scales catches it.
- Empty, loading and error states.

### Not tested

- Pure styling with no logic.
- Generated files — the generator's diff gate is the test.
- Third-party library behaviour. Test your use of it, not it.

## 3. How to write one

### 3.1 Tests come before implementation, where the change is testable

Write the test, watch it **fail**, then implement until it passes. A bug fix
starts with a failing test that reproduces the bug. Skip only when there is
genuinely nothing testable (copy, pure styling, config) — and say so in the PR.

A test you wrote after the code, that passed first time, has told you nothing.

### 3.2 Each test file opens with a doc comment saying what it pins

```ts
/**
 * Pins the Android two-leg datetime picker: Android fires the date picker and
 * the time picker as separate dialogs, so a single `datetime` mode silently
 * drops the time. This reproduces the dropped-time bug from #412.
 */
```

Six months later this comment is the difference between fixing a test and
deleting it.

### 3.3 Assert on behaviour, not implementation

Assert the returned value, the rendered text, the request URL, the event name.
Do not assert that a particular internal function was called — that is a test of
your own code structure, and it fails on every refactor while catching nothing.

### 3.4 Name the test as the fact it asserts

```ts
it('refuses a society-B flat for a society-A admin token', …)   // good
it('works', …)                                                   // tells the next reader nothing
```

### 3.5 Mock at the boundary, not inside your own code

Mock the native module, the HTTP layer, the clock. Do not mock your own service
to test your own controller — at that point the only thing under test is the
mock.

### 3.6 No conditionals and no loops over assertions in a test body

A test with an `if` in it has two behaviours and one name. Use `it.each` for
table-driven cases, so a failure names the case.

### 3.7 Timezones

Anything date-shaped runs under at least `UTC` and `Asia/Kolkata`. This product
is Indian; `Asia/Kolkata` is `+05:30`, which is exactly where off-by-one-day
bugs hide.

## 4. Snapshots are the visual contract

`resident-app` has 9 committed snapshot suites (`ThemedButton`, `StatusChip`,
`RadioCard`, `BottomActionBar`, `SeniorModeToggle`, `ErrorCard`, `ScreenHeader`,
`ThemedCard`, `ThemedText`) covering 40 snapshots. `staff-app` had 3 suites and
7 snapshots against 22,129 lines; Phase 2 added `ui-primitives.snapshot.test.tsx`
first, taking it to 32 snapshots across every primitive the migration touches —
`Button` in all three variants plus loading and disabled, `Card` in all four
paddings, `StatusChip` in all six task tones, `EmptyState`, `FilterChips`,
`Skeleton`, `AppHeader` and `Tappable`.

The rules that make them useful rather than noise:

1. **A component swap that keeps the snapshot byte-identical is proof of no
   visual change.** That is what makes the UI library migration safe on an app
   in active App Store review.
2. **A changed snapshot stops the migration for human review.** Never
   `jest -u` to make a refactor pass. If the snapshot changed, either the
   refactor changed the UI (then it is not a refactor) or the change is intended
   (then it belongs in its own commit with a reason).
3. **Snapshot both token scales** for any component whose size depends on them.
4. `staff-app`'s snapshot coverage is extended **before** its components are
   touched. Three suites is not a net. Done: 32 snapshots now, and the Tappable
   extraction left every one of the 72 across both apps byte-identical.

## 5. Backend e2e

The suite boots the **real** `AppModule` against a real Postgres and Redis,
seeds **two complete independent societies**, and drives it with supertest.

```bash
pnpm --filter @societyos/backend exec jest --config test/jest-e2e.json
```

### It is generated, not hand-written

`test/support/routes.ts` parses the committed route manifest, and the suites
under `test/generated/` are derived from it. One generator covers all 573
routes, including the **22 modules that have no specs at all** — which is why
the first run found an unauthenticated cross-tenant exposure that 19
hand-written files had missed.

### The database guard

```ts
if (!/(_e2e|_test)(\?|$)/.test(DB)) {
  throw new Error(`Refusing to run the e2e suite against ${DB} — …`);
}
```

**The suite truncates every table.** This machine has ~55 local databases
including the live `societyos` dev database. The guard refuses any database
whose name does not end in `_e2e` or `_test`. Do not weaken it, and do not pass
`E2E_DATABASE_URL` pointing at a database you care about.

Throttle limits are raised to 1,000,000 in the e2e env because the generated
suite fires one request per route and production's 100/min would produce a wall
of 429s rather than test results.

### Known gaps are allowlisted, and the allowlists only shrink

`test/support/tenancy-gaps.ts` holds `KNOWN_TENANCY_GAPS` (cross-tenant leaks)
and `KNOWN_UNAUTHENTICATED_ROUTES` (missing guard). Entries are pinned with
`it.failing`, so:

- the broken behaviour is **documented and asserted**, not merely known;
- the day it is fixed, the test reports _"Failing test passed even though it was
  supposed to fail"_ and you delete the entry;
- a **new** regression on any other route fails the build normally.

**These lists may only ever shrink.** Adding an entry means documenting a new
hole and needs the same review as the code that opened it.

The two lists are separate on purpose. `GET /v1/societies/:id/flats` is
unauthenticated but _does_ scope correctly cross-tenant; one list would have
mis-pinned it and the `it.failing` would have reported a false alarm. It did,
once. That is how the split was found.

## 6. The anti-pattern, named

`backend/test/` contained 19 `*.e2e-spec.ts` files, 813 lines, that **did not
test the application**. `multi-tenant-isolation.e2e-spec.ts` defined a local
`guarded()` closure and asserted against _that_ — it never built the app, never
touched Prisma, never loaded the tenant extension. **It would pass with tenant
isolation deleted entirely.** And `test:e2e` appeared in no workflow, so none of
it had ever run in CI.

The lesson is a review question, and it is the most useful one in this document:

> **What change to `src/` would make this test fail?**

If the answer is "none", the test is theatre. Delete it or make it real.

## 7. The ratchet

22 of the backend's 47 modules have **zero** specs. A blanket coverage threshold
would make CI red on day one and be switched off within a week, so coverage is a
ratchet instead:

- The threshold starts at today's measured number, per workspace.
- It may only go **up**. A PR that lowers it fails.
- New modules start at a real threshold, because there is no legacy to grandfather.

The same shape applies to the other gates: the annotated-response-route count
(§6 of [ARCHITECTURE.md](ARCHITECTURE.md)) may only increase, and the two
tenancy allowlists may only shrink. A ratchet is the only gate that works on a
codebase with real debt — it makes today's state the floor without pretending
it is the goal.

## 8. What CI runs

| Job               | Covers                                                               |
| ----------------- | -------------------------------------------------------------------- |
| `typecheck`       | every workspace                                                      |
| `typecheck-specs` | backend specs, which `tsconfig.json` excludes (12,051 lines)         |
| `lint`            | all three apps, all packages, backend                                |
| `test`            | backend, api-client, mobile-core, resident-app, **staff-app**        |
| `e2e`             | the generated backend suite, with `postgres:16` + `redis:7` services |
| `contract`        | regenerates `openapi.json` + `routes.snapshot.txt`, fails on a diff  |
| `tokens`          | regenerates `packages/tokens/generated/**`, fails on a diff          |
| `knip`            | dead files, unused and unlisted dependencies, duplicates             |
| `format:check`    | Prettier                                                             |
| `build-admin-web` | proves Amplify's SSR packaging still resolves                        |

Before a PR is ready:

```bash
pnpm lint && pnpm typecheck && pnpm test && pnpm knip && pnpm format:check
```

`staff-app` is newly in the matrix — its 27 suites had never run in CI.
