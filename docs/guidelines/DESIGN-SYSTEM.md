# Marzi Design System — `marzi-redesign` (SocietyOS)

**This file is the source of truth for every visual value in this repo.** Where
it disagrees with `docs/design-prompt.md`, this file wins — `design-prompt.md`
is the screen catalogue (154 screens, still valuable) and its §2 token block is
one brand generation out of date.

- [1. The audience](#1-the-audience)
- [2. Brand](#2-brand)
- [3. Colour](#3-colour)
- [4. Typography](#4-typography)
- [5. Space, radius, elevation](#5-space-radius-elevation)
- [6. Runtime scale — senior mode](#6-runtime-scale--senior-mode)
- [7. Motion charter](#7-motion-charter)
- [8. Accessibility charter](#8-accessibility-charter)
- [9. The component contract](#9-the-component-contract)
- [10. Variant vocabulary](#10-variant-vocabulary)
- [11. Where tokens come from, physically](#11-where-tokens-come-from-physically)
- [12. The drift this replaces](#12-the-drift-this-replaces)

---

## 1. The audience

Marzi Senior Community is used by residents who are mostly **50+**, by security
guards reading a phone at a gate in daylight, and by society admins on a desktop
in an office. Every decision below follows from that and not from a trend:

- Large or fast movement triggers motion sickness, so motion is short, soft and
  small in travel (§7).
- Reduced dexterity means **48px minimum** touch targets, **56px** in senior
  mode (§6).
- Reduced contrast sensitivity means text contrast is a floor, not a goal (§8).
- Reading glasses mean the base body size is 16px and senior mode raises it —
  but only modestly, because a title that wraps to three lines is _worse_ for a
  slow reader than a slightly smaller one.

## 2. Brand

| Role               | Hex       | HSL triplet         | Name        |
| ------------------ | --------- | ------------------- | ----------- |
| Primary            | `#67003D` | `324.5 100% 20.2%`  | Deep Maroon |
| Secondary / accent | `#51B7A2` | `167.6 41.5% 51.8%` | Teal        |

Taken from the public website (`marzi-web-next`, Oct 2026 refresh), which is the
most current expression of the brand. It supersedes Brandbook V4's Burgundy Plum
`#821A52` / Aqua Green `#49CDAD`, and it supersedes the indigo `#3B3FBF` in
`docs/design-prompt.md`, which is two generations old.

**Why the triplets carry a decimal.** The public site writes
`--primary: 324 100% 20%`, which renders as `#66003D` — one step of red away
from the brand hex. The decimal triplets above round-trip to `#67003D` and
`#51B7A2` exactly. The hex is the brand value; the triplet is derived from it by
the generator, never typed by hand.

**Why HSL triplets rather than hex in CSS.** It is the only form that lets
`bg-primary/90` compose an alpha, and it is what makes the derived-border trick
work:

```css
--primary-border: hsl(
  from hsl(var(--primary)) h s calc(l + var(--opaque-button-border-intensity)) / alpha
);
```

One variable (`--opaque-button-border-intensity`: `-8` light, `9` dark) gives
every solid button a correctly-toned border in both themes without a second
colour being defined anywhere.

## 3. Colour

### 3.1 Ramps

Generated from the brand hex by varying lightness and saturation along a fixed
hue. The `500` stop is the brand colour itself, which is **dark** (20%
lightness) — so `600`–`900` are pressed/hover states and text-on-light, while
`50`–`400` are surfaces and tints.

| Stop    | Primary       | Secondary     |
| ------- | ------------- | ------------- |
| 50      | `#F8F2F5`     | `#EDF8F6`     |
| 100     | `#F0DBE7`     | `#D3EEE8`     |
| 200     | `#E2B1CE`     | `#AFDED5`     |
| 300     | `#D57BB1`     | `#8CCFC1`     |
| 400     | `#B62079`     | `#6FC3B2`     |
| **500** | **`#67003D`** | **`#51B7A2`** |
| 600     | `#570033`     | `#3D9986`     |
| 700     | `#47002A`     | `#2F796A`     |
| 800     | `#33001E`     | `#22584D`     |
| 900     | `#240015`     | `#173A33`     |

This table is a reading aid. `packages/tokens/src/brand.ts` is authoritative,
and a test asserts every stop round-trips through HSL unchanged — so if the two
ever disagree, the code is right. Note the hue is `324.5`, not `324`: deriving
from the exact brand hex is what keeps `500` equal to `#67003D`.

### 3.2 Semantic names are what you use

Never reference a ramp stop in a component. Reference the semantic name, because
the semantic name is what dark mode and senior mode re-point:

| Token                                      | Means                          |
| ------------------------------------------ | ------------------------------ |
| `background` / `foreground`                | Page surface and its text      |
| `card` / `card-foreground` / `card-border` | A raised surface               |
| `popover` / `popover-foreground`           | Sheets, menus, dialogs         |
| `primary` / `primary-foreground`           | The brand action               |
| `secondary` / `secondary-foreground`       | The supporting action          |
| `muted` / `muted-foreground`               | De-emphasised surface and text |
| `accent` / `accent-foreground`             | Highlight, selection           |
| `destructive` / `destructive-foreground`   | Irreversible or dangerous      |
| `border` / `input` / `ring`                | Edges and focus                |

### 3.3 Status tones

One `status → tone` map, in `@marzi/ui-core`. Not four, which is what exists
today. A tone is a `{ surface, ink, border }` triple resolved from semantic
tokens, and it is keyed by **domain status**, not by colour — call sites say
`tone="pending"`, never `tone="blue"`.

| Tone       | Used for                                |
| ---------- | --------------------------------------- |
| `info`     | Pending, submitted, awaiting            |
| `progress` | In progress, assigned, under review     |
| `success`  | Completed, resolved, acknowledged, paid |
| `warning`  | Due soon, action needed                 |
| `danger`   | Rejected, disputed, overdue, SOS        |
| `neutral`  | Cancelled, closed, archived             |

The tone inks are contrast-tested, not eyeballed. `#15803D` — Tailwind's
green-700, and what both apps use for "success" today — measures **4.43:1** on
the success chip surface, under AA's 4.5 for body text. The test caught it, and
the ink is now `#146C34` at 5.75:1. For an audience that is mostly 50+, contrast
is a floor.

**`danger` has exactly one value.** Today `resident-app` alone has three
(`#C42847`, `#dc2626`, `#B91C1C`) and `staff-app` maps both `REJECTED` and
`DISPUTED` to Tailwind `red-100/red-700`. The canonical destructive is
`destructive` = `0 65% 50%`, matching the public site.

### 3.4 Elevation is an overlay, not a recoloured background

Hover and press states apply `--elevate-1` (3% black, 4% white in dark) or
`--elevate-2` (8% / 9%) through an `::after` overlay on web and an overlay view
on native. The element's own background is never recomputed, so a card with a
tint, an image or a gradient behind it elevates correctly without each case
needing its own hover colour.

### 3.5 `admin-web`'s black primary is a real decision, not drift

`admin-web`'s primary CTA is `gray-950`, with the comment _"Platform-level
black: signals gravity vs. magenta brand actions."_ That is intentional: in the
admin console, maroon marks _brand_ actions and black marks _platform_ actions
like "Delete society".

The library expresses it as an explicit `tone="platform"` variant. It is not
flattened into `primary`, and it is not left as an accident.

## 4. Typography

| Role                                | Family                           | Why                                                              |
| ----------------------------------- | -------------------------------- | ---------------------------------------------------------------- |
| Headings                            | **Montserrat** 600 / 700         | Brandbook V4; wide apertures read well at distance               |
| Body                                | **Lato** 400 / 700               | Tall x-height, which is what matters at 16px for an older reader |
| Display (selected redesign screens) | **Playfair Display** 500/600/700 | The 2026 Figma redesign's serif voice                            |
| `admin-web` UI                      | **Plus Jakarta Sans**            | Dense data UI; loaded via `next/font`                            |

Scale (default → senior, in px):

| Token      | Default | Senior |
| ---------- | ------- | ------ |
| `fontXs`   | 12      | 13     |
| `fontSm`   | 14      | 15     |
| `fontBase` | 16      | 17     |
| `fontLg`   | 18      | 19     |
| `fontXl`   | 20      | 22     |
| `font2xl`  | 22      | 24     |
| `font3xl`  | 26      | 28     |
| `font4xl`  | 32      | 34     |

Line height: `tight` 1.2 (1.25 senior), `base` 1.4 (1.45), `relaxed` 1.6.

**Inputs are `text-base` (16px) on mobile web**, stepping down to `text-sm` only
at `md:` and above. Anything under 16px makes iOS Safari zoom the viewport on
focus, which strands the user mid-form.

## 5. Space, radius, elevation

Spacing: `xs` 4, `sm` 8, `md` 12, `base` 16, `lg` 20, `xl` 24, `2xl` 28,
`3xl` 32, `4xl` 40, `5xl` 48.

Radius: `sm` 8, `md` 12, `lg` 16, `xl` 20, `2xl` 24, `full` 9999.

Radii are **the same in both scales**. Senior mode is bigger text and higher
contrast, not different shapes — changing geometry as well would make the two
modes feel like two apps.

Padding: `cardPadding` 16 → 18, `cardPaddingLg` 20 → 22, `sectionGap` 16 → 18,
`screenPadding` 20 in both (the screen edge is a physical constraint, not a
reading-comfort one).

## 6. Runtime scale — senior mode

> **This is the constraint that shapes `@marzi/ui-native`.**

`resident-app` exposes a senior mode the user toggles at runtime.
`useTheme()` reads `useAccessibilityStore(s => s.seniorMode)` and returns
`seniorTokens` or `defaultTokens` — different font sizes, different touch
targets, different contrast on borders and secondary text.

NativeWind 4.1 compiles class names **statically**. It cannot express "this
`text-base` means 16 or 17 depending on a store value".

Therefore:

- **`@marzi/ui-native` components read numbers from `useTokens()` into
  `StyleSheet` objects.** Not from class names.
- `className` is used freely for **colour and layout**, which do not change
  between scales. It may **never carry a size** — `text-base`, `h-12`, `px-4`,
  `gap-3` and friends are a lint error in `@marzi/ui-native`, because a size in
  a statically-compiled class name freezes at the default scale and silently
  stops honouring this setting.
- Any native component that hardcodes a font size or a touch target has broken
  senior mode. That is the review question to ask.

Touch targets: `touchTargetSm` 40 → 48, `touchTarget` 48 → 56,
`touchTargetLg` 56 → 64.

## 7. Motion charter

One easing curve, taken verbatim in spirit from `marzi-web-next/lib/motion.ts`:

```ts
export const EASE_OUT = [0.22, 1, 0.36, 1]; // ease-out, long gentle settle, no overshoot
export const DURATION = { reveal: 0.5 }; // seconds
export const REVEAL_DISTANCE = 20; // px a revealed block rises
export const REVEAL_STAGGER = 0.08; // seconds between siblings
```

The rules:

1. **Nothing animates for longer than 0.7s.** A slow animation on a slow phone
   reads as a hang.
2. **No overshoot, no bounce, no spring.** Playful motion reads as instability
   to this audience.
3. **Travel is small** — 20px for a reveal. Large movement is what triggers
   motion sickness; this is the single most important number here.
4. **Stagger is 0.08s** between siblings, so a row of cards reads as one
   gesture rather than six.
5. **Every keyframe has a `prefers-reduced-motion` escape.** On native,
   `useReducedMotion()` already exists — use it. A reduced-motion user gets the
   end state immediately, never a shortened animation.
6. **Never animate a layout-affecting property** where `transform` and
   `opacity` will do. On Android in particular, animating `height` drops frames.

## 8. Accessibility charter

Non-negotiable, because this product's users are exactly the ones these rules
exist for:

| Rule                                      | Floor                                                               |
| ----------------------------------------- | ------------------------------------------------------------------- |
| Body text contrast                        | WCAG AA — 4.5:1                                                     |
| Large text (≥ 18.66px bold / 24px)        | 3:1                                                                 |
| Non-text UI (borders, icons, focus rings) | 3:1                                                                 |
| Touch target                              | 48px, 56px in senior mode                                           |
| Focus indicator                           | Always visible on web. Never `outline: none` without a replacement. |

Plus:

- Every interactive element has an accessible name. On native that is
  `accessibilityLabel`; an icon-only button without one is invisible to a
  screen reader.
- Every input has a programmatically associated label. A placeholder is not a
  label — it disappears exactly when the user needs it.
- State is never conveyed by colour alone. A status chip carries its text; a
  required field carries more than a red border.
- Form errors are announced, not just shown, and they say what to do rather
  than what went wrong.
- `accessibilityRole` is set on anything that is semantically a button, link,
  header or image that carries meaning.

## 9. The component contract

Every component in the library has **one** contract, declared once in
`@marzi/ui-core` as `ComponentContract<P>`, which both renderers must satisfy.
A type-level conformance test fails the build when one side drifts.

```ts
// in @marzi/ui-core
export interface ButtonProps {
  children: React.ReactNode; // never `label`
  onPress: () => void; // never `onClick` — one name across platforms
  tone?: Tone; // 'primary' | 'secondary' | 'platform' | 'destructive' | 'ghost'
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  disabled?: boolean;
  accessibilityLabel?: string; // required when children is not text
  testID?: string;
}
```

Naming rules that resolve today's four-way divergence:

| Concept          | The name             | Not                                      |
| ---------------- | -------------------- | ---------------------------------------- |
| Content          | `children`           | `label`, `title`, `text`                 |
| Activation       | `onPress`            | `onClick`, `onTap`                       |
| Visual intent    | `tone`               | `variant`, `type`, `color`, `kind`       |
| Dangerous intent | `tone="destructive"` | `danger`, `error`, `warn`                |
| Scale            | `size`               | `small`/`large` booleans                 |
| Busy             | `loading`            | `isLoading`, `busy`, `pending`           |
| Test hook        | `testID`             | `data-testid` (the web renderer maps it) |

`onPress` wins over `onClick` on web because there is exactly one of the two
platforms where the other name is wrong, and sharing the contract is worth more
than matching DOM convention. The web renderer maps `onPress` → `onClick` and
`testID` → `data-testid` internally.

Every component also:

- forwards its ref,
- spreads no unknown props (an explicit prop list, not `...rest`, so the
  contract is the contract),
- renders nothing platform-specific in `ui-core`.

## 10. Variant vocabulary

`tone` values and what each means:

| Tone          | Meaning                                | Primary CTA surface     |
| ------------- | -------------------------------------- | ----------------------- |
| `primary`     | The main brand action                  | `primary` (`#67003D`)   |
| `secondary`   | Supporting action                      | `secondary` (`#51B7A2`) |
| `platform`    | Platform-level gravity (admin console) | `gray-950`              |
| `destructive` | Irreversible or dangerous              | `destructive`           |
| `ghost`       | Tertiary, low-emphasis                 | transparent             |

`resident-app` carries two coexisting visual languages — the `rd` redesign kit
(rounded, white-surface, Playfair headings, black `#141414` pill CTA) and the
flat "paper" primitives (`ThemedButton`/`ThemedCard`). **That is a product
decision, not a technical one.** The library models both as named variant sets;
which screens use which is left alone and flagged for product.

## 11. Where tokens come from, physically

```
packages/tokens/
  src/
    color.ts        hex ↔ HSL, WCAG luminance and contrast. No design values.
    brand.ts        the two brand hexes + the derived ramps
    semantic.ts     the semantic names (light and dark), status tones, elevation
    typography.ts   families, weights, the default and senior scales
    space.ts        spacing, radius, touch targets, icon sizes, both scales
    motion.ts       easing, durations, reveal distance and stagger
    legacy.ts       the FROZEN Brandbook-V4 surface. Shrinks; never grows.
    index.ts
  build/
    emit.ts         the generator, and its --check drift gate
  generated/        COMMITTED; CI regenerates and fails on a diff
    tokens.css      :root / .dark HSL custom properties      → admin-web
    tailwind.cjs    a Tailwind 3 theme.extend                → all three apps
    native.ts       plain values for RN StyleSheet           → ui-native
    legacy.cjs      the frozen surface, as CJS               → packages/theme
```

Rules:

1. **A colour, size, radius or duration is added in `src/`, never in
   `generated/`, never in an app.**
2. `pnpm --filter @marzi/tokens generate` after any change, and commit the
   result. CI runs the generator and fails on a diff.
3. `generated/` files carry a "generated — do not edit" header and are listed in
   `.prettierignore`, because `lint-staged` reformatting a generated file is
   enough to make the drift gate permanently red. (This has already happened
   once, to `backend/contract/openapi.json`.)

### `packages/theme` and the brand migration

`packages/theme` is now a thin re-export of **`@marzi/tokens/legacy`** — not of
`@marzi/tokens`. That distinction is the whole migration strategy.

`legacy.ts` holds the frozen Brandbook-V4 surface (burgundy `#821A52`, aqua
`#49CDAD`, the `defaultTokens`/`seniorTokens` pair) byte-for-byte, because
**`#821A52` appears 9 times inside `resident-app`'s committed snapshots.**
Pointing `packages/theme` at the canonical brand would be an unguarded visual
change to two shipped apps _and_ would break the visual contract that makes the
Phase 2 UI migration safe on an app in active App Store review.

So nothing moves today: `staff-app`'s 23 import sites and `resident-app`'s shim
resolve exactly the values they resolved before, and all 47 committed snapshots
still pass. The brand migration then happens per screen in Phase 2, behind those
snapshots, swapping `@marzi/tokens/legacy` for `@marzi/tokens` one directory at
a time. `legacy.ts` is deleted when the last call site is migrated, and its
shrinking size is the progress metric.

`packages/theme/src/{colors,fonts,spacing,tokens}.ts` are gone — their values
moved verbatim into `legacy.ts`. `packages/theme/tailwind.js` survives as a
re-export of `generated/legacy.cjs`: it was a hand-maintained CommonJS mirror
whose own header said _"Keep in sync with packages/theme/src/…"_ and which had
already grown a `semantic` block the TypeScript source never had. There is now
nothing left to keep in sync.

## 12. The drift this replaces

For the record, so nobody reintroduces a piece of it:

| Source                                             | What it was                                                                                                                                                                            |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/theme/src/*.ts`                          | Burgundy `#821A52` / Aqua `#49CDAD`                                                                                                                                                    |
| `packages/theme/tailwind.js`                       | A hand-synced CJS mirror of the above, already drifted                                                                                                                                 |
| `apps/admin-web/tailwind.config.ts`                | Its own magenta ramp, matching `packages/theme` at the `500` stop only (`100`: `#F4C7DB` vs `#F4D2E4`; `600`: `#6E1645` vs `#6E1546`)                                                  |
| `apps/resident-app/src/components/ui/redesign.tsx` | A fourth palette (`rd`) inside a 416-line parallel kit                                                                                                                                 |
| `apps/staff-app/src/lib/status-theme.ts`           | Status colours as raw Tailwind class pairs                                                                                                                                             |
| `docs/design-prompt.md` §2                         | Indigo `#3B3FBF` + Inter — two generations old                                                                                                                                         |
| `.replace-purple.js`                               | A regex rebrand script, hardcoded to another machine's path, that collapsed `Inter_500Medium` → `Lato_400Regular` and missed `#7C3AED`, which still appears 18 times in `resident-app` |

Counted hex literals before migration: `resident-app` **1,117 / 126 distinct**,
`staff-app` 294 / 55, `admin-web` 35 / 18. Four different primary CTA surfaces
across three apps.

The migration is per-screen, behind the committed UI snapshot suites — never
another find-and-replace script.
