# Engineering principles — SOLID, the Airbnb rules, and composition

[RULEBOOK.md](RULEBOOK.md) is the rules of form: naming, imports, types,
errors. This file is the principles behind the **shape** of the code — how
responsibilities are split, how things are extended, what may depend on what —
each one shown on this repo's own code, with the example to follow, the
counter-example to stop copying, and what enforces it.

- [1. SOLID, applied here](#1-solid-applied-here)
- [2. The Airbnb style guide, mapped to this repo](#2-the-airbnb-style-guide-mapped-to-this-repo)
- [3. Composition and hooks](#3-composition-and-hooks)
- [4. The backend](#4-the-backend)
- [5. Breaking a principle](#5-breaking-a-principle)

## 1. SOLID, applied here

### 1.1 Single responsibility — one reason to change

**In the apps:** the route file **composes**; hooks **fetch** (React Query);
components **render** props. A screen that fetches, transforms and draws in one
file changes whenever any of the three does, and cannot be tested in parts.

**In the libraries:** `ui-core` decides (contracts, `resolveAsyncState`,
`statusToTone`, formatters), renderers draw. `AsyncState` does not fetch; it
renders whatever state it is given.

**In the backend:** a controller owns the HTTP shape (route, DTO, guard), a
service owns the rules, Prisma owns the data — through the tenant-scoped client.

Counter-examples, to be split — not copied:

| File                                              | Lines | Why it hurts                                                                                                                                                         |
| ------------------------------------------------- | ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `backend/src/modules/admin/admin.service.ts`      | 4,047 | Every admin feature in one class: a change to bulk messaging re-tests billing reports                                                                                |
| `apps/resident-app/app/(tabs)/index.tsx`          | 654   | Home fetches, decides and draws six sections in one component                                                                                                        |
| `backend/src/common/notification/push.service.ts` | 1,527 | Dispatch, quiet hours, retries, the orphan sweep and transport routing together — written in this release, and the next to split (dispatcher, scheduler, transports) |

A file over about 400 lines, or a component with more than one data source, is
not forbidden — it is a question the PR has to answer.

### 1.2 Open/closed — extend by adding, not by editing

- **Tones and variants are maps keyed by a union** (`Record<Tone, string>`).
  A new tone is one entry, and TypeScript fails every map that lacks it.
- **Tokens flow outward.** A new colour role in `semantic.ts` reaches tokens.css,
  Tailwind, NativeWind and `native.ts` through the generator — no renderer is
  edited to know about it.
- **Notification categories are a registry** (`CATEGORY_KEYS`); a new category is
  a registry entry, and an unregistered key is a compile error.
- **Slots over flags.** `children`, `icon`, `footer`, `actions`, `leading`,
  `trailing` let a caller extend a component without the component growing a
  boolean per use.

Counter-example: boolean props that multiply branches (`isDanger`, `small`,
`primary`, `outlined` on one button) — the four Button shapes this repo had.
Each new look became a new flag and a new combination nobody tested.

### 1.3 Liskov substitution — any renderer, any double, same contract

- **Renderers are interchangeable through the contract.** ui-web and ui-native
  both satisfy `ComponentContract<Props>` from `ui-core`; a test file in each
  assigns every component to it, so dropping or renaming a contract prop is a
  compile error.
- **A renderer may add, never take away.** ui-web's `Button` adds `type`,
  `asChild` and DOM pass-through (so a Radix trigger can wrap it); it still
  accepts every contract prop with the contract's meaning.
- **Test doubles honour the real interface.** `MemoryTokenEnvStore` and
  `RedisTokenEnvStore` both implement `TokenEnvStore`; a test using the memory
  one proves what the Redis one does.

Counter-example: the old `label` vs `children`, `onClick` vs `onPress`,
`danger` vs `destructive` — four "Buttons" that could not replace each other.

### 1.4 Interface segregation — ask for exactly what you use

- **Narrow props.** `BaseProps` plus the component's own props; what a reader
  needs is _required_ (`IconButton`'s `accessibilityLabel`, `TextField`'s
  `label`, `MediaCard`'s `imageAlt`), so the type system enforces the
  accessibility charter.
- **Small injected interfaces.** `OnboardingDeps` is six functions;
  `TokenEnvStore` is `get` and `set`. A consumer depends on what it calls, not
  on a client with forty methods.
- **Backend:** inject the narrow service you need (`DevicesService` for
  devices), not the module that happens to contain it.

Counter-example: `AdminService` — a caller wanting one report gets a
dependency on every admin feature.

### 1.5 Dependency inversion — depend inward, inject the rest

- **Packages depend inward**, never outward (the matrix in ARCHITECTURE.md §1):
  `ui-core` ← `ui-native` / `ui-web` ← apps. `ui-core` imports no platform;
  `ui-web` never reaches `react-native` (lint plus
  `scripts/check-admin-closure.mjs`).
- **Libraries take what they need as arguments, never by import.**
  `ErrorBoundary` takes `onError` instead of importing Sentry; `SidebarNav`
  takes `linkComponent` instead of importing Next; `AppUpdateGate` takes the
  `policy` instead of fetching it; notification onboarding takes its platform
  calls (`OnboardingDeps`) instead of importing expo-notifications.
- **Backend:** Nest DI with injection tokens, so a test can swap a transport:
  the APNs sender is injected as `APNS_SENDER` and its token store is an
  interface, so their unit tests pass fakes.
- **`common/` never imports `modules/`** — platform code must not depend on a
  feature. Three known violations: `common/guards/permissions.guard.ts`
  (ARCHITECTURE.md §7), and `common/auth/jwt-core.module.ts` and
  `common/tenancy/tenant.middleware.ts`, which import `modules/auth`. All three
  move with the Phase 3a identity work; do not add a fourth.

## 2. The Airbnb style guide, mapped to this repo

The Airbnb JavaScript and React style guides are encoded as rules in
`packages/eslint-config` (not by extending `eslint-config-airbnb`, which is
eslintrc-only and conflicts with `eslint-config-next`). Each section below is
enforced, handed to Prettier, or deliberately different — with the reason.

### 2.1 JavaScript

| Airbnb section                              | Here                                                                                   | Enforced by                                                                                                                       |
| ------------------------------------------- | -------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| References                                  | `const` by default; no `var`                                                           | `prefer-const`, `no-var`                                                                                                          |
| Objects                                     | Shorthand properties and methods                                                       | `object-shorthand`                                                                                                                |
| Arrays                                      | Callbacks return; spread over `apply`                                                  | `array-callback-return`, `prefer-spread`                                                                                          |
| Destructuring                               | In declarations                                                                        | `prefer-destructuring` — declarations only (see 2.3)                                                                              |
| Strings                                     | Template literals; single quotes                                                       | `prefer-template`, `no-useless-concat`; quotes by Prettier                                                                        |
| Functions                                   | Never reassign a parameter or its properties; rest, not `arguments`                    | `no-param-reassign` (`props: true`), `prefer-rest-params`                                                                         |
| Arrow functions                             | Arrow callbacks                                                                        | `prefer-arrow-callback` (named functions allowed — see 2.3)                                                                       |
| Classes                                     | No duplicate members                                                                   | `@typescript-eslint/no-dupe-class-members`                                                                                        |
| Modules                                     | Imports first, grouped, ordered, no duplicates, no cycles                              | `import/first`, `import/order`, `import/no-duplicates`, `import/no-cycle`, `import/no-self-import`, `import/newline-after-import` |
| Variables                                   | One per declaration; no shadowing; no use before definition                            | `one-var`, `@typescript-eslint/no-shadow`, `@typescript-eslint/no-use-before-define`                                              |
| Comparison                                  | `===` (except `== null`); no nested or needless ternaries                              | `eqeqeq`, `no-nested-ternary`, `no-unneeded-ternary`, `no-lonely-if`                                                              |
| Blocks and control                          | No `else` after `return`; braces on multi-line bodies                                  | `no-else-return`, `curly: multi-line`                                                                                             |
| Comments                                    | FIXME/XXX are visible; exported things carry a doc comment                             | `no-warning-comments` (warn); doc comments by review                                                                              |
| Whitespace, commas, semicolons, line length | Owned by Prettier: width 100, single quotes, trailing commas, semicolons               | Prettier + `eslint-config-prettier`                                                                                               |
| Type casting                                | `parseInt` with a radix                                                                | `radix`                                                                                                                           |
| Naming                                      | camelCase values, PascalCase types and components, UPPER_CASE constants, no `I` prefix | `@typescript-eslint/naming-convention`                                                                                            |
| Errors                                      | Never swallow; throw `Error`s                                                          | `no-empty` (no empty catch), `@typescript-eslint/only-throw-error` (type-checked configs)                                         |
| Debugging                                   | No `console.log`, `debugger` or `alert`                                                | `no-console` (warn/error allowed), `no-debugger`, `no-alert`                                                                      |
| Bug classes                                 | Promise executors, `await` in loops, unmodified loop conditions                        | `no-promise-executor-return`, `no-await-in-loop` (warn), `no-unmodified-loop-condition`, `require-atomic-updates` (warn)          |
| TypeScript (beyond Airbnb)                  | No `any`; explicit type imports; floating promises are errors                          | `@typescript-eslint/no-explicit-any`, `consistent-type-imports`, `no-floating-promises` (type-checked configs)                    |

### 2.2 React and JSX

| Airbnb section               | Here                                                                | Enforced by                                                                       |
| ---------------------------- | ------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Class vs function            | Function components, as named function declarations                 | `react/function-component-definition`                                             |
| Naming                       | PascalCase; one exported component per file                         | naming-convention; RULEBOOK.md §3.1                                               |
| Props                        | Boolean props without `={true}`; types, not propTypes               | `react/jsx-boolean-value`; `react/prop-types` off (TypeScript)                    |
| Keys                         | Every list item keyed; not by array index                           | `react/jsx-key`, `react/no-array-index-key` (warn)                                |
| Tags                         | Self-closing when empty; fragments as `<>`; no useless fragments    | `react/self-closing-comp`, `react/jsx-fragments`, `react/jsx-no-useless-fragment` |
| Components inside components | Never define one inside another's render                            | `react/no-unstable-nested-components`                                             |
| Context                      | Provider values are stable                                          | `react/jsx-no-constructed-context-values`                                         |
| Hooks                        | Rules of hooks; complete dependency lists (an error, not a warning) | `react-hooks/rules-of-hooks`, `react-hooks/exhaustive-deps`                       |
| Accessibility                | Names, roles, labels; on the web the DOM-only rules too             | `jsx-a11y/*` (and DESIGN-SYSTEM.md §8)                                            |

### 2.3 Where this repo differs, and why

| Airbnb                                      | Here                                    | Why                                                                                                                    |
| ------------------------------------------- | --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `import/prefer-default-export`              | Named exports                           | Rename-safe and greppable; one name per thing across re-exports. Next.js pages and configs keep their required default |
| `no-restricted-syntax` on `for…of`          | `for…of` allowed                        | Reads plainly, allows `await` in sequence and an early exit; array methods where they read better                      |
| `prefer-destructuring` on assignments       | Declarations only                       | `({ code } = o)` on a conditional assignment is uglier and assigns `undefined` instead of keeping the old value        |
| `prefer-arrow-callback` strictly            | Named functions allowed                 | A named function is how a `forwardRef` component gets its display name                                                 |
| `no-underscore-dangle`                      | `_unused` and `__resetForTests` allowed | The double underscore marks a test-only seam; a single one an unused parameter                                         |
| `no-plusplus`                               | Not enforced                            | Its reason is automatic-semicolon hazards; Prettier always writes semicolons                                           |
| `class-methods-use-this`                    | Not enforced                            | NestJS services and interface implementations have methods that need no `this`                                         |
| `react/jsx-props-no-spreading`              | Spreading allowed in wrappers           | A wrapper must pass DOM props through — Radix triggers depend on it                                                    |
| `react/require-default-props`, `prop-types` | Off                                     | TypeScript and default parameters do both jobs                                                                         |
| `no-await-in-loop` as an error              | A warning                               | Sometimes sequential is the point (batches, rate limits); the warning makes it a decision                              |

## 3. Composition and hooks

**Screens**

- The route file composes: header, `AsyncState`, the content components, the
  footer action. It holds no business logic.
- Data comes from hooks over React Query, kept in the app's `hooks/`; the
  `ui-*` packages never fetch.
- Formatting goes through `ui-core` (`formatINR`, `formatWhen`, …), never inline
  `Date` arithmetic in a component.

**Hooks**

- One concern per hook, named `useX`, returning an object (so adding a field
  does not break callers).
- Complete dependency lists are a lint error. If one must be left out, disable
  the rule on that line with a comment saying why — or read the value through a
  ref (`useNotificationOnboarding` keeps its `deps` in a ref so a new object per
  render does not re-run onboarding).
- Every effect cleans up what it starts: timers, subscriptions, listeners.
  Tests check it (`BootScreen` leaves no timers behind).
- Derived values are computed during render, not copied into state.

**State**

- Keep it where it is used; lift it only when two siblings need it.
- App-wide state (the session, settings) is a zustand store; cross-cutting
  rendering context is React context (`TokensProvider`, `ToastHost`) — not a
  store.
- Data down, events up: `value` and `onChange`, `onPress`. Before reaching for
  context to avoid passing a prop through two levels, try composition —
  `children` and slots.

**Errors**

- Never swallow one (RULEBOOK.md §6.1): no empty `catch {}`, and a
  fire-and-forget call logs its failure. 17 `.catch(() => undefined)`
  callbacks remain in `backend/src`; each must log or say in a comment why
  silence is right. A lint rule for them is open work.
- A library component never lets a callback's throw escape: `ErrorBoundary`
  contains its own `onError`, onboarding never throws.

## 4. The backend

The rules that keep a multi-tenant NestJS backend safe; the detail is in
RULEBOOK.md and ARCHITECTURE.md.

- **Every request body is a class-validator DTO.** An inline
  `@Body() body: { … }` makes the global `ValidationPipe` a no-op. A new one is
  a lint error; the 52 that predate the working rule are counted in
  `backend/eslint-suppressions.json`, which may only shrink.
- **Every route declares its guard**; a deliberately public route carries
  `@Public()` and a comment saying why.
- **Tenant data goes through the tenant-scoped Prisma client** — never the raw
  client, never `$queryRaw` for tenant data (ARCHITECTURE.md §5).
- **Controllers are thin**: route, DTO, guard, one service call.
- **Long or retryable work goes to a queue** (BullMQ), not into the request.
- **Every outside call has a timeout**, and its failure is a value the caller
  handles — `PushService.send` and `sendToSociety` never reject.
- **Stop and ask** before touching tenancy, guards, payments, the Prisma schema
  or generated contract files (AGENTS.md).

## 5. Breaking a principle

These are defaults with reasons, not laws. Break one when the reason does not
apply — and write the reason down, in the code where the next reader will look
for it, and in the PR. A principle broken silently is a principle the next
person copies the wrong way.
