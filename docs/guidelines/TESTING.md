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
- [9. The design-system libraries](#9-the-design-system-libraries)
- [10. Visual regression](#10-visual-regression)
- [11. Accessibility](#11-accessibility)
- [12. Planned](#12-planned)

---

## 1. Runners

| Target                   | Runner             | Tests today          | Notes                                                      |
| ------------------------ | ------------------ | -------------------- | ---------------------------------------------------------- |
| `backend` unit           | Jest               | 74 spec files        | Colocated `*.spec.ts` next to the subject                  |
| `backend` e2e            | Jest + supertest   | 21 spec files        | Real `AppModule`, real Postgres, real Redis (§5)           |
| `apps/resident-app`      | Jest + `jest-expo` | 508 (41 snapshots)   |                                                            |
| `apps/staff-app`         | Jest + `jest-expo` | 293 (33 snapshots)   |                                                            |
| `apps/admin-web`         | Playwright         | 18 e2e               | Plus the visual checks in §10. **No unit runner**          |
| `packages/tokens`        | Jest (ts-jest)     | 118                  | The contrast matrix; the generator's drift gate            |
| `packages/ui-core`       | Jest (ts-jest)     | 43                   | Plain Node: contracts, formatters, state machines          |
| `packages/ui-native`     | Jest + `jest-expo` | 96                   | Behaviour at both scales; dark-mode labels                 |
| `packages/ui-web`        | Vitest + jsdom     | 138                  | Behaviour, axe, and every class checked against the tokens |
| `packages/mobile-core`   | Jest (ts-jest)     | 44                   |                                                            |
| `packages/api-client`    | Jest               | 81                   |                                                            |
| `packages/eslint-config` | `node`             | the RuleTester cases | The local lint rules                                       |
| `scripts/`               | `node --test`      | 7                    | The snapshot-protocol check                                |

`admin-web` itself still has no unit runner: its components now come from
`@marzi/ui-web`, which is where the unit tests live.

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

### 3.8 Type-level tests run in `tsc`, not in Jest

A test that says "this must not compile" (`// @ts-expect-error`) or "this
renderer satisfies its contract" (`const x: ComponentContract<P> = Button`) is
enforced by the **typecheck gate**, which includes test files. ts-jest runs with
`isolatedModules` and only transpiles: it would pass those files with the
contract broken. Run `pnpm typecheck` after changing one.

### 3.9 Watch the guard fail

A test that guards a rule — "every class exists in the tokens", "the dialog
opens on Cancel", "no screen-reader-less icon button" — has to be **seen
failing** once: break the code on purpose, watch the test go red, put it back.
This release found two guards that could not fail that way, and deleted or
fixed them:

- a jsdom test that "a stray click outside does not answer a confirmation"
  passed with the protection removed, because jsdom never delivers an outside
  press to Radix — it was deleted and the gap written down (§11);
- a docs check that skipped references to a document it did not know — it now
  fails on them;
- the backend's ban on inline `@Body()` types, whose selector looked for the
  decorator beside the parameter instead of inside it and matched nothing: 52
  inline bodies had passed lint while the rulebook called it an error. RuleTester
  cases now pin the selector, and the 52 are counted in
  `backend/eslint-suppressions.json`.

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

Today: 41 snapshots in resident-app and 33 in staff-app; `packages/tokens` pins
`compat.ts` — the v1-shaped tokens the apps still read — with one more.

### 4.1 Accepting an intended visual change

Design system v2 changes how the apps look, on purpose, one component at a
time. An intended change is accepted like this:

1. **The change ships in its own commit**, containing **only** the updated
   `.snap` files, named `test(<scope>): accept visual change — <Component>`.
2. Update one file at a time: `jest -u <path/to/that.test.tsx>`, never a bare
   `jest -u` across the suite.
3. **The PR shows before/after screenshots** of every changed snapshot —
   a device screenshot, not the snapshot diff alone.
4. **Each component's change is approved** by a person before it merges.

A NEW snapshot, shipped with its new component, may live in the component's
commit.

`scripts/check-snapshot-commits.mjs` (CI, and `pnpm snapshots:check`) fails a
range that changes or deletes a snapshot in a mixed commit, or under any other
subject. Commits from before the protocol are listed, with their reason, in
`scripts/snapshot-commits.allow` — a list that may only shrink.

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

| Job               | Covers                                                                                               |
| ----------------- | ---------------------------------------------------------------------------------------------------- |
| `typecheck`       | every workspace, including the type-level tests (§3.8)                                               |
| `typecheck-specs` | backend specs, which `tsconfig.json` excludes                                                        |
| `lint`            | all three apps, every package, backend                                                               |
| `test`            | backend, api-client, resident-app, staff-app, mobile-core, ui-core, ui-native, ui-web, eslint-config |
| `tokens`          | the token tests; regenerates `packages/tokens/generated/**` and fails on a diff                      |
| `e2e`             | the generated backend suite, with `postgres:16` + `redis:7` services                                 |
| `contract`        | regenerates `openapi.json` + `routes.snapshot.txt`, fails on a diff                                  |
| `docs`            | guideline references, links and component coverage; the snapshot protocol (§4.1); the script tests   |
| `knip`            | dead files, unused and unlisted dependencies, duplicates                                             |
| `format:check`    | Prettier                                                                                             |
| `build-admin-web` | admin-web's closure is free of `react-native`; Amplify's SSR packaging still resolves                |

Before a PR is ready:

```bash
pnpm lint && pnpm typecheck && pnpm test && pnpm knip && pnpm format:check
pnpm docs:check && pnpm snapshots:check
```

## 9. The design-system libraries

Each library suite pins what a screen relies on, so a screen does not have to
re-test it:

- **Contracts** (`ComponentContract<Props>` in each renderer's test file): a prop
  renamed on one side only fails the typecheck gate (§3.8).
- **ui-web's gallery** (`design-system.test.tsx`) renders every component in
  every tone, size and state, and checks three things on that one render:
  every class compiles under a Tailwind theme holding _only_ the tokens (a
  palette colour, a default size where a role exists, or a typo fails); no class
  types in a value (`text-[13px]`); and axe's WCAG 2.2 A/AA rules pass. It also
  forbids the maroon fill as text (`text-primary`). Overlays are checked on
  `<body>`, where their portals render.
- **ui-native** renders at both scales where a size is involved, and in dark
  mode where a colour role differs (maroon labels use `primary-ink`).
- **The token contrast matrix** (`v2.test.ts`) checks every text/surface pair in
  all four palettes — the colours a screen can produce are AA before any screen
  uses them.
- **Behaviour suites** pin the rules from COMPONENTS.md: a button refuses a
  second submit while loading; a confirmation opens on Cancel; a toast stays at
  least 4 s; an error is announced from a region that stays in the page.

## 10. Visual regression

**admin-web, Playwright, zero tolerance.** Before admin-web read the tokens, its
public pages were photographed at desktop and phone size
(`docs/visual-baseline/2026-12/admin-public/`), and the wiring was compared
against them with `toHaveScreenshot({ maxDiffPixels: 0 })` — ten identical, with
the new stylesheet confirmed loaded. Do the same around any change that should
not move pixels.

**The catalog.** admin-web's `/catalog` (development only) shows every ui-web
component in every state, light and dark; it is what a reviewer opens, and what
the visual job photographs.

**Devices.** Before a release, and as Maestro screenshot runs once they exist
(§12): the device list in UNBREAKABLE-UI.md §11.

## 11. Accessibility

- **Web:** axe (WCAG 2.2 A/AA) on every ui-web component and state, in the
  gallery. jsdom cannot measure colour contrast — the token matrix does — and
  cannot deliver an outside press to Radix, so "a stray click does not dismiss a
  confirmation" needs a real browser.
- **Native:** roles, accessible names, states (`selected`, `checked`, `busy`) and
  hints are asserted through Testing Library's role queries; a component found
  by `getByRole('button', { name })` is one a screen reader can name.
- **Both:** contracts make the name a type error to omit (an `IconButton`
  without `accessibilityLabel` does not compile; nor does a `TextField` without
  `label`).

## 12. Planned

Written down so they are not mistaken for done:

- **A screen-state harness** (`apps/*/__tests__/support/render-screen.tsx`):
  render a migrated screen in each state of UNBREAKABLE-UI.md §1 with the
  fixtures of §12 there. Arrives with the first migrated screen.
- **Codemod tests**: each codemod in `scripts/codemods/` ships input/output
  fixtures and a dry-run report before it touches a directory.
- **Query budgets**: e2e tests that count queries — at most one user lookup in
  the auth chain, a bounded number for a 300-recipient push — so a refactor
  cannot quietly add N+1 queries back.
- **A Playwright visual job in CI** over the catalog and the top admin pages,
  at 1440 and 390 wide, and **Maestro** device runs at OS font scale 1.0 and 2.0.
