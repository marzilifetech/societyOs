# `@marzi/tokens`

The single source of truth for every visual value in Marzi software. A colour,
size, radius, duration or font is defined here and **nowhere else**.

Prose and rationale: [docs/guidelines/DESIGN-SYSTEM.md](../../docs/guidelines/DESIGN-SYSTEM.md).

## Layout

```
src/
  color.ts       hex ↔ HSL, WCAG luminance and contrast. No design values.
  brand.ts       the two brand hexes, and the ramps derived from them
  semantic.ts    semantic names (light + dark), status tones, elevation
  typography.ts  families, weights, the default and senior scales
  space.ts       spacing, radius, touch targets, icon sizes, both scales
  motion.ts      one easing curve, durations, reveal distance and stagger
  legacy.ts      the FROZEN Brandbook-V4 surface. Shrinks; never grows.
  index.ts
build/
  emit.ts        the generator, and the `--check` drift gate
generated/       COMMITTED. CI regenerates and fails on a diff.
  tokens.css     :root / .dark HSL custom properties      → admin-web
  tailwind.cjs   a Tailwind 3 theme.extend                → all three apps
  native.ts      plain values for RN StyleSheet           → ui-native
  legacy.cjs     the frozen surface, as CJS               → packages/theme
```

## Using it

```ts
// TypeScript, any platform
import { primary, light, duration, EASE_OUT } from '@marzi/tokens';

// React Native StyleSheet
import { defaultTokens, seniorTokens, palette } from '@marzi/tokens/native';

// A Tailwind 3 config (plain require, no transpiler)
const { tailwindThemeExtend } = require('@marzi/tokens/tailwind');

// admin-web's globals.css
@import '@marzi/tokens/css';
```

## Changing a token

```bash
# 1. edit packages/tokens/src/
# 2. regenerate and commit the result
pnpm --filter @marzi/tokens generate
# 3. the tests are a gate, not a formality
pnpm --filter @marzi/tokens test
```

`pnpm --filter @marzi/tokens verify` is what CI runs. It regenerates in memory
and fails if any committed file differs.

## Four decisions worth knowing before you change anything

### Hex is the source; the HSL triplet is derived, with a decimal

A brand hex is what a brand book and a Figma file both give you, and it is
exact. CSS wants an HSL triplet so that `bg-primary/90` can compose an alpha and
so the derived-border trick works. **Rounding the triplet to integers loses the
hex**: the public website writes `--primary: 324 100% 20%`, which renders
`#66003D` — one step of red away from the brand's `#67003D`. One decimal place
round-trips exactly, and a test pins that.

### The `500` stop is the brand colour, even though it is dark

Primary `500` is `#67003D` at 20% lightness, so `600`–`900` are pressed states
and text-on-light while `50`–`400` are surfaces and tints. Renumbering so that
`500` meant "mid-lightness" would silently recolour every existing
`primary-500` call site.

### Tailwind 3 is the ceiling, so we take the architecture and not the syntax

The public site is Tailwind v4 and uses `@theme inline`, which is v4-only.
`admin-web` is Tailwind 3.4 and both Expo apps are NativeWind 4.1.23, which
requires Tailwind 3.x. So the output is `:root` custom properties plus a v3
`theme.extend` reading them as `hsl(var(--primary) / <alpha-value>)` — the
standard pre-v4 shadcn setup. Same semantic names, same `/90` behaviour, same
dark mode, no migration.

### `generated/` is committed, and that is not laziness

`.npmrc` sets `node-linker=hoisted` + `shamefully-hoist=true` (required for
Amplify's SSR packaging of admin-web), Metro cannot run a TypeScript build step
during an Expo build, and a Tailwind config is loaded by plain `require` before
any transpiler is in play. A generator in the install graph would be a liability
in all three. And a hand-synced mirror drifts — `packages/theme/tailwind.js`
proved it, having grown a `semantic` block its own TypeScript source never had.

## `legacy.ts` is the migration, and its size is the metric

The canonical brand is `#67003D` / `#51B7A2`. `packages/theme` still exports
burgundy `#821A52`, because `#821A52` appears **9 times inside resident-app's
committed snapshots** — so changing it would break the visual contract that
makes the Phase 2 UI migration safe on an app in active App Store review.

So `packages/theme` re-exports `legacy.ts` byte-for-byte and nothing moves. The
brand migration then happens per screen in Phase 2, behind those snapshots,
swapping `@marzi/tokens/legacy` for `@marzi/tokens` one directory at a time.
`legacy.ts` and `generated/legacy.cjs` are deleted when the last call site is
migrated.

## The tests are a gate

26 tests, and three of them would have caught a real regression:

- **Round-trip.** Both brand hexes, and every ramp stop, survive hex → HSL →
  hex unchanged. Also asserts that the rounded `324 100% 20%` form is _not_
  equivalent, so nobody "simplifies" it back.
- **WCAG contrast.** Every text-on-surface and label-on-button pair clears AA.
  This caught `#15803D` — Tailwind's green-700, and what both apps use for
  "success" today — measuring **4.43:1** on the success chip surface, under
  AA's 4.5. Darkened one step to 5.75:1. For an audience that is mostly 50+,
  contrast is a floor, not a goal.
- **Scale invariants.** Senior is bigger than default everywhere, and within
  25%, because a title that wraps to a third line is worse for a slow reader
  than a slightly smaller one. Touch targets clear 48px and 56px.
