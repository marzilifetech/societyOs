# Marzi Engineering Rulebook — `marzi-redesign` (SocietyOS)

Every rule here carries its reason. A rule you cannot justify is a rule people
route around, so if the rationale below stops being true, change the rule — do
not quietly ignore it.

**Status key.** Rules are marked `[enforced]` when a lint rule, type check or CI
job fails on a violation today, and `[convention]` when they are agreed but not
yet machine-checked. A convention that stays a convention for long is a rule
nobody believes in; the goal is to move everything to `[enforced]`.

- [1. Scope](#1-scope)
- [2. Naming](#2-naming)
- [3. File layout](#3-file-layout)
- [4. Imports and path aliases](#4-imports-and-path-aliases)
- [5. TypeScript](#5-typescript)
- [6. Error handling](#6-error-handling)
- [7. Logging](#7-logging)
- [8. Environment variables](#8-environment-variables)
- [9. Styling and tokens](#9-styling-and-tokens)
- [10. Next.js App Router (`admin-web`)](#10-nextjs-app-router-admin-web)
- [11. Expo Router (`resident-app`, `staff-app`)](#11-expo-router-resident-app-staff-app)
- [12. NestJS (`backend`)](#12-nestjs-backend)
- [13. Dependencies](#13-dependencies)
- [14. Commits and branches](#14-commits-and-branches)
- [15. Changing this rulebook](#15-changing-this-rulebook)

---

## 1. Scope

This rulebook governs `marzi-redesign` — the SocietyOS monorepo. It does **not**
govern `marzi-web-next` (the public website), which lives in a different GitHub
org and has its own `RULEBOOK.md`. Where the two agree, it is because the
practice earned its place in both, not because one imports the other.

Companion documents:

| Document                             | Answers                                  |
| ------------------------------------ | ---------------------------------------- |
| [STRUCTURE.md](STRUCTURE.md)         | Where does this file go?                 |
| [ARCHITECTURE.md](ARCHITECTURE.md)   | What is allowed to import what?          |
| [DESIGN-SYSTEM.md](DESIGN-SYSTEM.md) | What colour, size, radius, easing?       |
| [TESTING.md](TESTING.md)             | What must I test, and with which runner? |

---

## 2. Naming

### 2.1 Files `[convention]`

| Kind                  | Convention             | Example                              |
| --------------------- | ---------------------- | ------------------------------------ |
| React component       | `PascalCase.tsx`       | `StatusChip.tsx`                     |
| Hook                  | `useCamelCase.ts`      | `useReducedMotion.ts`                |
| Non-component module  | `kebab-case.ts`        | `status-theme.ts`                    |
| Expo Router route     | `kebab-case.tsx`       | `help-requests/[id].tsx`             |
| Next.js route segment | Next's own names       | `page.tsx`, `layout.tsx`, `route.ts` |
| NestJS artefact       | `kebab-case.<role>.ts` | `visitor.controller.ts`              |
| Test                  | mirrors its subject    | `date.ts` → `date.test.ts`           |

Routes are kebab-case because they become URLs and deep links, and a URL that
differs from its file name by casing is a bug that only reproduces on
case-sensitive filesystems — i.e. on CI and on Android, never on the Mac where
it was written.

### 2.2 Symbols `[enforced]`

- Types, interfaces, enums, React components: `PascalCase`.
- Values and functions: `camelCase`.
- Module-level constants that are genuinely constant: `SCREAMING_SNAKE_CASE`.
- Do **not** prefix interfaces with `I`, and do not suffix types with `Type`.
  The name should say what it is, and `IUser`/`UserType` say only that someone
  was unsure.
- Booleans read as assertions: `isLoading`, `hasConsent`, `canEditSociety`.

### 2.3 Domain vocabulary `[convention]`

SocietyOS has one tenancy word and it is **society**. Not "building", not
"community", not "org", not "property" (a `Property` is a distinct model). The
same applies to `Resident`, `StaffMember`, `Flat`, `Visitor` — these are Prisma
model names and they are the words used in UI copy, API paths and variable
names. Synonyms in code are how a schema and a product drift apart.

---

## 3. File layout

### 3.1 One exported component per file `[convention]`

A file exports one component plus the types and small helpers that only that
component uses. If a second component is big enough to want its own test, it is
big enough to want its own file.

### 3.2 Order inside a file `[convention]`

1. Imports (ordered by the rule in §4).
2. Types and interfaces.
3. Module constants.
4. The exported component or function.
5. Local helpers used only below.

Readers scan top-down for "what does this file give me"; helpers first buries
the answer.

### 3.3 Barrel files `[convention]`

Allowed only at a **package** boundary (`packages/*/src/index.ts`). Not inside
an app. Inside an app a barrel adds an indirection that defeats
jump-to-definition and, in Metro, pulls unrelated modules into the bundle
because React Native has no tree-shaking worth relying on.

---

## 4. Imports and path aliases

### 4.1 Always import through the alias `[enforced]`

Every app defines `@/*`. Use it. `../../components/Foo` breaks the moment the
file moves and hides cross-feature coupling behind a count of dots.

The alias roots differ, and that is deliberate because the two Expo apps place
their source differently:

| Package             | Alias | Resolves to |
| ------------------- | ----- | ----------- |
| `apps/admin-web`    | `@/*` | `./src/*`   |
| `apps/resident-app` | `@/*` | `./src/*`   |
| `apps/staff-app`    | `@/*` | `./*`       |

**`staff-app` is the odd one out** and it is not being changed in this work: its
routes live at `app/` and its code at `src/`, both under the alias root, so
`@/src/lib/api` and `@/app/(tabs)/index` are both valid there. New code in
`staff-app` imports `@/src/...`. Aligning it to `./src/*` is a mechanical
follow-up, tracked separately, not worth a thousand-line diff in the middle of a
framework migration.

Relative imports are allowed only for **siblings** (`./Foo`) — a component and
its own sub-parts.

**The backend is exempt**, because it has no alias to use. `backend/tsconfig.json`
defines no `paths`, NestJS convention is relative imports, and the generated
Prisma client plus the Nest CLI both assume them. Applying the ban there flagged
533 call sites for a rule the workspace cannot satisfy, so `@marzi/eslint-config/nest`
does not include it. Introducing an `@/` alias in the backend is a Phase 3
question, not a lint rule.

### 4.2 Import order `[enforced]`

Three groups, blank line between, alphabetised within each:

1. Node builtins and external packages.
2. Workspace packages (`@societyos/*`, `@marzi/*`) and the `@/` alias.
3. Relative siblings.

Auto-fixable, so it costs no review time and ends the "where do I put this
import" question permanently.

### 4.3 Type-only imports are explicit `[enforced]`

```ts
import type { Resident } from '@societyos/api-client';
```

Type imports are erased at build time. Making them explicit keeps accidental
value imports out of client bundles — which on `admin-web` means a smaller
first load, and on the Expo apps means a module does not get pulled into the
Hermes bundle for the sake of an interface.

### 4.4 No deep imports into another package `[enforced]`

`import { x } from '@societyos/api-client/src/internal/foo'` is banned. A
package's public surface is what its `exports` map says it is; anything else is
a private detail you have just made someone else's problem to keep stable.

---

## 5. TypeScript

### 5.1 `strict` everywhere `[enforced, with one exception]`

All three apps and every package run `strict: true`. **`backend` does not yet** —
its `tsconfig.json` enables `strictNullChecks` and `noImplicitAny` but not the
full set. Turning on full `strict` in the backend is a Phase 3 deliverable with
its own ratchet; until then, new backend files are written as if `strict` were
on, because they will have to compile under it.

### 5.2 `any` is a last resort `[enforced as error in new code]`

Prefer `unknown` plus a narrowing check. `any` disables the compiler exactly
where you were least sure, which is exactly where you needed it. Where a third
party genuinely gives you no type, write `any` with a one-line comment naming
the library and why.

### 5.3 No non-null assertion on data you did not create `[convention]`

`foo!.bar` on a value that came from the network, the database or a route param
is a crash with extra steps. Narrow it, or give it a default, or throw with a
message a reader can act on.

### 5.4 Return types on exported functions `[convention]`

Inferred return types are fine inside a file. Exported functions declare theirs,
so that changing an implementation detail cannot silently change a package's
public contract.

### 5.5 Prefer `type` for object shapes, `interface` for extension points `[convention]`

Not a style war — `interface` declaration-merges, which is a feature when you
mean to extend a library's types and a trap when you did not.

---

## 6. Error handling

### 6.1 Never swallow an error silently `[enforced]`

```ts
try {
  risky();
} catch {
  /* ignore */
} // banned
```

An empty catch is how `app.module.ts`'s optional-module loader came to be able
to disable tenant isolation without a single log line. If a failure is genuinely
survivable, catch it, **log it at `warn` with enough context to find it**, and
say in a comment what the fallback behaviour is.

### 6.2 Throw typed errors, not strings `[convention]`

Backend: the Nest HTTP exceptions (`BadRequestException`, `ForbiddenException`,
…). Apps: an `Error` subclass carrying a code the UI can switch on. Error
messages are a contract with the next person to read a Sentry issue — write them
for that reader, with the identifier that would let them reproduce it.

### 6.3 User-facing messages are mapped, not raw `[convention]`

Never render a backend error string directly. Each app maps error codes to copy
in its own `src/lib/api.ts`, because the same `403` reads differently to a
resident, a guard and an admin.

---

## 7. Logging

### 7.1 `no-console` is an error, `warn`/`error` allowed `[enforced]`

Backend uses the Nest `Logger`. Apps use their own logger module. Bare
`console.log` survives into production bundles, where it costs a bridge crossing
on every call in React Native and leaks state into a browser console on web.

`warn` and `error` stay available because some conditions must surface in
production, and CLI scripts under `scripts/` are exempt — stdout is their
interface.

### 7.2 Never log a secret or a resident's PII `[enforced by review]`

No phone numbers, no OTPs, no tokens, no medical records, no full addresses.
Log the id and look it up. This is a legal exposure in a senior-care product,
not a style preference.

---

## 8. Environment variables

### 8.1 Naming `[convention]`

- Backend: `SCREAMING_SNAKE_CASE`, no prefix.
- `admin-web`: anything the browser needs is `NEXT_PUBLIC_*`. Anything without
  that prefix must never be referenced in a client component.
- Expo apps: `EXPO_PUBLIC_*`.

**Everything with a `PUBLIC` prefix is shipped to the user's device in
plaintext.** There is no such thing as a secret in an Expo or Next.js client
bundle.

### 8.2 Validated at boot, read once `[enforced in backend]`

Backend validates its env with Joi at startup and fails to boot on a missing
required var — a process that dies at 09:00:01 is better than one that serves
500s all morning. Access goes through `ConfigService`, never `process.env`
scattered through the code, so the validation schema is the single list of what
this service needs.

### 8.3 Never commit a real value `[enforced]`

`.env*` is gitignored. Example files carry placeholders only. If a credential
reaches a commit, rotating it comes first and rewriting history second — the
commit is already on someone's laptop.

---

## 9. Styling and tokens

### 9.1 No raw colour literals `[enforced in packages, ratcheted in apps]`

A hex literal in a component is a token that escaped. Today `resident-app`
carries 1,117 hex literals across 126 distinct colours — four different values
all meaning "danger". Colours come from `@marzi/tokens`, full stop.

The rule is an **error** in `packages/ui-*` from day one and a **warning** in
the apps, flipping to error per-directory as each is migrated, because a blanket
error would make lint red on 1,117 lines and get switched off within a day.

### 9.2 No inline style objects for anything a token covers `[convention]`

Spacing, radius, font size, colour and elevation come from tokens. Inline styles
are for genuinely computed values — a measured height, an animated interpolation.

### 9.3 Tailwind on web, `useTokens()` on native

See [DESIGN-SYSTEM.md](DESIGN-SYSTEM.md) §Runtime scale for why native cannot
use NativeWind for sizing: senior mode swaps the whole token scale at runtime,
and NativeWind compiles class names statically.

---

## 10. Next.js App Router (`admin-web`)

- **Server Components by default.** `'use client'` is added to the smallest
  component that genuinely needs state, an effect, or a browser API — never to a
  layout or a page "to make it work". Every client boundary is bundle weight
  shipped to an admin on a desk in an Indian society office.
- **Data fetching happens in Server Components or RTK Query**, not in
  `useEffect`. A `useEffect` fetch is a waterfall plus a loading flash.
- **`next/font` only.** No `@import url(...)` from a CDN in CSS — it is
  render-blocking and it silently overrides what `next/font` loaded. (This is a
  real bug in `src/app/globals.css` today; Phase 1 fixes it.)
- **`next/image`** for anything that is not an inline SVG icon.
- Every public page exports `metadata`.

## 11. Expo Router (`resident-app`, `staff-app`)

- Routes live under `app/`, are kebab-case, and contain **routing and layout
  only**. Screen logic lives in `src/` and is imported by the route.
- Anything touching a native module is behind a hook in `src/hooks/`, so the
  Jest suite can mock one module rather than twenty call sites.
- **Touch targets are ≥ 48px, and ≥ 56px under senior mode.** This product is
  used by people with reduced dexterity and eyesight; the token scale already
  encodes both numbers (`touchTarget`), so use it.
- Every animation respects `prefers-reduced-motion`. There is a
  `useReducedMotion()` hook; there is no excuse.
- **No new dependency without checking it builds under the Expo SDK in use.** A
  package that needs a config plugin or a prebuild change is a release-cycle
  cost, and `resident-app` is in active App Store review cycles.

## 12. NestJS (`backend`)

- **One module per bounded domain**, listed in `contexts.manifest.ts` (see
  [ARCHITECTURE.md](ARCHITECTURE.md)). Modules do not reach across contexts
  except along a declared edge.
- **Controllers are thin.** Validate, delegate, map the response. Business logic
  lives in services; a controller with a query in it cannot be unit-tested
  without HTTP.
- **Every request body is a class-validator DTO.** Inline
  `@Body() body: { a: string }` makes the global `ValidationPipe` a no-op —
  nothing is validated, because there is no class to validate against. 52
  parameters do this today, each an open hole, counted per file in
  `backend/eslint-suppressions.json` — a list that may only shrink; a new one is
  a lint error. (The lint rule meant to catch them matched nothing until
  December 2026; its RuleTester cases now pin it.)
- **Every route declares its guard explicitly.** `@UseGuards(JwtAuthGuard)` plus
  `@Roles(...)` / `@RequirePermission(...)` as needed. A route that is
  deliberately public carries `@Public()` **and a comment saying why**, so that
  "no guard decorator" never again means "nobody checked". The committed route
  snapshot (`backend/contract/routes.snapshot.txt`) records the guards on all
  573 routes, and CI fails when it drifts.
- **Never bypass tenant scoping.** Do not reach for the un-extended Prisma
  client. Do not add a `$transaction` that writes across societies. See
  [ARCHITECTURE.md](ARCHITECTURE.md) §Tenancy for what the extension does and
  does not cover — the hand-written `where: { societyId }` scopes are currently
  load-bearing, so do not remove one because "the extension handles it".
- **Prisma schema and migrations are out of scope for automated refactors.**
  `deploy-backend.yml` runs `prisma db push` on every push to `main`, which
  means a schema edit is a production DDL change.

---

## 13. Dependencies

- **Add nothing you can write in 30 lines.** Every dependency is a supply-chain
  surface, an install-time cost in a hoisted node_modules that already OOMs the
  Amplify build container, and something to upgrade forever.
- **Declare what you import** `[enforced]`. An import that resolves only because
  pnpm hoisted it is a build that breaks on someone else's machine.
- **Remove what you stopped using** `[enforced]`. `knip` runs in CI.
- The `pnpm.overrides` block in the root `package.json` pins React and a few
  transitive packages across the whole workspace. Changing a pin there affects
  three apps and a backend — call it out in the PR description.

---

## 14. Commits and branches

### 14.1 Conventional commits `[convention]`

```
<type>(<scope>): <subject>

<body — what changed and why, not how>
```

Types: `feat`, `fix`, `refactor`, `test`, `docs`, `chore`, `perf`, `build`,
`ci`. Scope is the workspace: `backend`, `admin-web`, `resident-app`,
`staff-app`, `tokens`, `repo`.

The subject says what a reader would want to find six months later when
bisecting. "fix stuff" costs the next person an hour.

### 14.2 Branches

`<area>/<short-description>` — e.g. `framework/phase-1-guidelines`,
`fix/visitor-approval-race`.

**Never commit to `main`.** `deploy-backend.yml` deploys on push to `main`, and
Amplify deploys `admin-web` on push. A commit to `main` is a deploy.

### 14.3 What must be green before a PR is ready

```bash
pnpm lint && pnpm typecheck && pnpm test && pnpm knip && pnpm format:check
```

---

## 15. Changing this rulebook

A rule changes by PR, with the rationale updated in the same diff. If you find
yourself writing "we always do X except…", the exception belongs here — an
undocumented exception is just the rule being wrong.
