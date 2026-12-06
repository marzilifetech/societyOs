# Marzi Design System v2 — `marzi-redesign` (SocietyOS)

**This file is the source of truth for every visual value in this repo.** The
values themselves live in `packages/tokens/src/`; this file says what they are
for. Where a table here and the code disagree, the code is right and this file
has a bug.

v2 takes its look from the public website (`marzi-web-next`, Oct 2026 home
redesign): warm ivory and cream surfaces, white cards, Bricolage Grotesque, bold
maroon pills. Only the look — none of the website's code style. What changed
from v1 is in [§14](#14-v1--v2).

- [1. The audience](#1-the-audience)
- [2. Brand](#2-brand)
- [3. Colour](#3-colour)
- [4. Typography](#4-typography)
- [5. Space, radius, elevation](#5-space-radius-elevation)
- [6. Runtime scale — senior mode](#6-runtime-scale--senior-mode)
- [7. Motion charter](#7-motion-charter)
- [8. Accessibility charter](#8-accessibility-charter)
- [9. The component contract](#9-the-component-contract)
- [10. Tone vocabulary](#10-tone-vocabulary)
- [11. Where tokens come from, physically](#11-where-tokens-come-from-physically)
- [12. The drift this replaces](#12-the-drift-this-replaces)
- [13. Platform rules](#13-platform-rules)
- [14. v1 → v2](#14-v1--v2)

Which component to use, and how, is in [COMPONENTS.md](COMPONENTS.md).

---

## 1. The audience

Marzi Senior Community is used by residents who are mostly **50+** — on their
phones, and inside the app's `/care` web portal — by security guards and
housekeeping staff reading a phone at a gate in daylight, in six languages
(English, Hindi, Kannada, Tamil, Telugu, Marathi), and by society admins on a
desktop in an office, and sometimes on their phones. Every decision below
follows from that and not from a trend:

- Large or fast movement triggers motion sickness, so motion is short, soft and
  small in travel (§7).
- Reduced dexterity means **48px minimum** touch targets, **56px** in senior
  mode (§6).
- Reduced contrast sensitivity means text contrast is a floor, tested in code,
  not eyeballed (§8).
- Reading glasses mean body text is 16px and senior mode raises it — modestly,
  because a title that wraps to three lines is _worse_ for a slow reader than a
  slightly smaller one.

## 2. Brand

| Role               | Hex       | Name        | Use                                              |
| ------------------ | --------- | ----------- | ------------------------------------------------ |
| Primary            | `#67003D` | Deep Maroon | The brand action, the brand band                 |
| Secondary / accent | `#51B7A2` | Teal        | Supporting fills — **never text on light**       |
| Rose               | `#A31C50` | Rose        | The website's hover and press tint               |
| Ivory              | `#FEF9F1` | —           | The canvas                                       |
| Cream              | `#F4E7CD` | —           | Section bands; headings on a maroon band         |
| Parchment          | `#F9F2E4` | —           | Quieter section bands                            |
| Sand               | `#F2E7DA` | —           | Muted fills: chips, skeletons, inactive controls |
| Platform           | `#0A0A0A` | —           | admin-web's platform actions (§3.5)              |

From the public website, the most current expression of the brand. It
supersedes Brandbook V4's Burgundy Plum `#821A52` / Aqua Green `#49CDAD`, and
the indigo `#3B3FBF` in `docs/design-prompt.md`, which is two generations old.

**Teal is never text on a light surface.** It measures about 2.4:1 on white.
Teal text uses `secondary-ink` (`#22584D` light, `#8CCFC1` dark).

**The brand gradient** (`brandGradient`, for full-bleed headers) is derived, not
picked: three stops at +7.4, 0 and −9 lightness around the primary — the same
offsets the pre-rebrand gradient used, so headers keep their depth.

**Why CSS gets HSL triplets with a decimal.** HSL is the form that lets
`bg-primary/90` compose an alpha. The decimal is what keeps it exact: the
website writes `--primary: 324 100% 20%`, which renders `#66003D` — one step off
the brand. `324.5 100% 20.2%` round-trips to `#67003D`. The generator derives
the triplet; nobody types one.

## 3. Colour

### 3.1 Ramps

`packages/tokens/src/brand.ts` builds three ramps along a fixed hue: `primary`
and `secondary` from the brand hexes, and `neutral` — warm greys at the maroon's
hue and 6–12% saturation, so text and dividers sit naturally on ivory instead of
reading cold blue-grey. The `500` stop of `primary` is the brand itself, which
is **dark** (20% lightness): `600`–`900` are pressed states, `50`–`400` tints.

A component never names a ramp stop. It names a role (§3.2), because the role is
what dark mode and senior mode re-point. `bg-primary-500` in a component is a
review comment; ui-web's design-system test fails on it.

### 3.2 Semantic roles are what you use

| Role                                   | Light                 | Dark                  | Means                                                     |
| -------------------------------------- | --------------------- | --------------------- | --------------------------------------------------------- |
| `background`                           | `#FEF9F1`             | `#1D161A`             | The canvas (ivory)                                        |
| `foreground`                           | `#1D161A`             | `#F8F6F8`             | Body text                                                 |
| `card` / `card-foreground`             | `#FFFFFF`             | `#30272C`             | A raised surface and its text                             |
| `card-border`                          | `#F0E6EC`             | `#483D43`             | A card's edge — maroon at 10% over white. Decorative only |
| `band` / `band-foreground`             | `#F4E7CD`             | `#30272C`             | A section band (cream)                                    |
| `band-subtle`                          | `#F9F2E4`             | `#271F23`             | A quieter band (parchment); table headers                 |
| `popover` (+ `-foreground`, `-border`) | `#FFFFFF`             | `#30272C`             | Dialogs, sheets, menus                                    |
| `muted` / `muted-foreground`           | `#F2E7DA` / `#5D5158` | `#3C3238` / `#C2B7BE` | Muted fills; secondary text                               |
| `skeleton`                             | `#F2E7DA`             | `#483D43`             | Loading placeholders                                      |
| `border`                               | `#DFD8DC`             | `#483D43`             | Dividers. Decorative — never the only edge of a control   |
| `border-strong` = `input`              | `#776971`             | `#9B8C95`             | The edge of a control. **≥ 3:1 on every surface**         |
| `ring`                                 | `#67003D`             | `#D57BB1`             | The focus ring. ≥ 3:1                                     |
| `primary` / `primary-foreground`       | `#67003D` / `#FFFFFF` | `#C32281` / `#FFFFFF` | The brand **fill** and its label                          |
| `primary-ink`                          | `#67003D`             | `#D57BB1`             | Maroon as **text or an icon** on a surface                |
| `primary-band-foreground`              | `#F4E7CD`             | `#FFFFFF`             | Text on a maroon band (the website's cream-on-maroon)     |
| `emphasis`                             | `#A31C50`             | `#D57BB1`             | Rose: hover on the primary pill                           |
| `link` / `link-hover`                  | `#67003D` / `#A31C50` | `#D57BB1` / `#E2B1CE` | Links                                                     |
| `secondary` / `secondary-ink`          | `#51B7A2` / `#22584D` | `#51B7A2` / `#8CCFC1` | Teal fill / teal text                                     |
| `platform`                             | `#0A0A0A`             | `#FFFFFF`             | admin-web's platform actions                              |
| `destructive`                          | `#DC2626`             | `#DC2626`             | Irreversible or dangerous                                 |
| `scrim`                                | `#1D161A`             | `#000000`             | Behind dialogs and sheets, at 50%                         |

**A fill is not an ink.** `primary` is lifted in dark mode (`#C32281`) to carry
a white label at AA, which leaves it near 3:1 on the dark canvas — fine behind a
label, too dim to _be_ one. Maroon words use `primary-ink`. The same split
exists for teal (`secondary` / `secondary-ink`) for the same reason. ui-web's
design-system test fails on `text-primary`; use `text-primary-ink`.

### 3.3 Status tones

One `status → tone` map, in `@marzi/ui-core` (`statusToTone`, `statusLabel`).
A tone is a `{ surface, ink, border }` triple keyed by **domain status**, never
by colour — a call site says `tone="warning"`, never `tone="amber"`.

| Tone       | Used for                                | Light surface / ink   | Dark surface / ink    |
| ---------- | --------------------------------------- | --------------------- | --------------------- |
| `info`     | Pending, submitted, awaiting            | `#E8F0FE` / `#1D4ED8` | `#13233D` / `#93B4FD` |
| `progress` | In progress, assigned, under review     | `#FBF1D9` / `#8A5A00` | `#302409` / `#F5C86B` |
| `success`  | Completed, resolved, acknowledged, paid | `#E7F4EC` / `#146C34` | `#10281A` / `#7CD6A0` |
| `warning`  | Due soon, action needed                 | `#FEF3C7` / `#92400E` | `#2E2208` / `#F6C96B` |
| `danger`   | Rejected, disputed, overdue, SOS        | `#FCE9EE` / `#B91C1C` | `#2E1114` / `#F49A9A` |
| `neutral`  | Cancelled, closed, archived             | `#F2F2F3` / `#525252` | `#1C1C1E` / `#A3A3A3` |

Tone inks are readable on their own surface, on a card and on the canvas — all
tested. Tailwind's green-700 (`#15803D`), which both apps used for "success",
measured 4.43:1 on the success surface; the test caught it and the ink is
`#146C34` (5.75:1). In Tailwind the classes are `bg-tone-success`,
`text-tone-success-ink`, `border-tone-success-border`.

### 3.4 Four palettes

`light`, `lightSenior`, `dark`, `darkSenior` (`palettes` in `semantic.ts`).
Senior mode keeps the same surfaces and strengthens what a reader with low
contrast sensitivity misses first: secondary text (`muted-foreground`
`#5D5158` → `#483D43` in light) and control edges (`border-strong` `#776971` →
`#5D5158`). A test asserts senior is never lower-contrast than the default.

On native, `TokensProvider` picks the palette from `scheme` × `scale`. On the
web, `tokens.css` re-points the variables under `.dark` and
`[data-scale="senior"]` (the `/care` portal sets the attribute).

### 3.5 `admin-web`'s black primary is a real decision, not drift

admin-web's old primary CTA was near-black, with the comment _"Platform-level
black: signals gravity vs. magenta brand actions."_ In the admin console maroon
marks _brand_ actions and black marks _platform_ actions like "Delete society".
The library keeps that as `tone="platform"`, not as an accident.

### 3.6 Contrast is a test, not a review comment

`packages/tokens/src/v2.test.ts` checks every text/surface pair a screen can
produce, in all four palettes:

| Pair                                                                       | Floor |
| -------------------------------------------------------------------------- | ----- |
| `foreground`, `muted-foreground` on every surface                          | 4.5:1 |
| `link`, `link-hover`, `primary-ink`, `secondary-ink` on canvas, card, band | 4.5:1 |
| Every label on its fill (`primary-foreground` on `primary`, …)             | 4.5:1 |
| `border-strong`, `input`, `ring` on canvas, card, band                     | 3:1   |
| Tone inks on their surface, a card and the canvas                          | 4.5:1 |

A colour change that fails AA for this audience fails CI, not a resident's
phone.

## 4. Typography

**Bricolage Grotesque, everywhere** — resident-app, staff-app, admin-web and
`/care` — as on the website. Weights 400–800; nothing lighter, because thin
strokes are what fails an older reader first.

On native each weight is its own font file (`BricolageGrotesque_400Regular` …
`_800ExtraBold`); `fontForWeight()` maps a weight to its file and picks the
nearest for 300 or 900. On the web it is one variable font through `next/font`
(`--font-sans`).

### 4.1 Text roles

A screen names a **role**, never a size. Sizes are default → senior, in px.

| Role (`variant`) | Web class         | Size    | Weight | Line height | Max OS scale |
| ---------------- | ----------------- | ------- | ------ | ----------- | ------------ |
| `display`        | `text-display`    | 32 → 34 | 800    | 1.15        | 1.4×         |
| `title1`         | `text-title-1`    | 26 → 28 | 700    | 1.2         | 1.4×         |
| `title2`         | `text-title-2`    | 22 → 24 | 700    | 1.25        | 1.4×         |
| `title3`         | `text-title-3`    | 20 → 22 | 600    | 1.3         | 1.6×         |
| `headline`       | `text-headline`   | 18 → 19 | 600    | 1.35        | 1.6×         |
| `body`           | `text-body`       | 16 → 17 | 400    | 1.5         | 2×           |
| `bodyStrong`     | `text-bodyStrong` | 16 → 17 | 600    | 1.5         | 2×           |
| `label`          | `text-label`      | 16 → 17 | 700    | 1.3         | 1.6×         |
| `caption`        | `text-caption`    | 14 → 15 | 400    | 1.45        | 2×           |
| `overline`       | `text-overline`   | 12 → 13 | 700    | 1.3         | 1.6×         |
| `numeric`        | `text-numeric`    | 16 → 17 | 600    | 1.4         | 1.6×         |

- Nothing is below 12px, in either scale (tested).
- **Max OS scale** (native) caps how far the phone's own text-size setting can
  enlarge a role. Body text may double; a display title only 1.4×, because a
  title that wraps to four lines helps nobody. A text without a role is capped
  at 2×. On the web, the browser's zoom applies and nothing is capped.
- `numeric` uses tabular digits, so amounts line up in a column.
- Web inputs are at least 16px: anything smaller makes iOS Safari zoom the page
  when the field is focused, stranding the reader mid-form.

### 4.2 Scripts Bricolage does not cover

Bricolage has no Indic glyphs. For Hindi, Marathi, Kannada, Tamil and Telugu
(`scriptTypography`), text keeps the **system face** with line height × 1.15, so
matras and conjuncts are not clipped. ui-native's `Text` does this by itself
from `TokensProvider`'s `language`.

### 4.3 Before the fonts load

ui-native's `Text` uses the system face with the real `fontWeight` until
`fontsReady`, then swaps to the Bricolage file for that weight (and resets
`fontWeight`, so Android does not double-bold an already-bold file). Nothing is
ever drawn in a missing face.

## 5. Space, radius, elevation

### 5.1 Sizes

Default → senior, in px (`defaultTokens` / `seniorTokens` in `space.ts`):

| Token                         | Default           | Senior            | For                                           |
| ----------------------------- | ----------------- | ----------------- | --------------------------------------------- |
| `touchTarget`                 | 48                | 56                | Every tappable thing                          |
| `touchTargetLg`               | 56                | 64                | Large buttons                                 |
| `controlHeight`               | 48                | 56                | Text fields, selects                          |
| `listRowMinHeight`            | 56                | 64                | A tappable row                                |
| `bandPaddingY`                | 32                | 36                | Top and bottom of a section band              |
| `cardPadding`                 | 16                | 18                |                                               |
| `cardPaddingLg`               | 20                | 22                |                                               |
| `sectionGap`                  | 16                | 18                | Between sections of a screen                  |
| `screenPadding`               | 20                | 20                | The screen edge is physical; it does not grow |
| `iconSm` / `Md` / `Lg` / `Xl` | 18 / 22 / 28 / 36 | 20 / 24 / 32 / 42 |                                               |

Spacing follows a 4px grid. On the web that is Tailwind's own scale (`p-4` =
16px); the token names (`xs` 4 … `5xl` 48) exist for native StyleSheets.

### 5.2 Radius, by role

| Role            | px   | For                               |
| --------------- | ---- | --------------------------------- |
| `control`       | 12   | Text fields, selects, small boxes |
| `card`          | 16   | Cards (the website's rounded-2xl) |
| `media`         | 12   | Images inside a card              |
| `panel`         | 24   | Dialogs                           |
| `sheet`         | 24   | Bottom sheets (top corners)       |
| `badge`, `pill` | full | Pills: buttons, chips, badges     |

Radii are the same in both scales. Senior mode is bigger text and stronger
contrast, not different shapes — changing geometry too would make the two modes
feel like two apps.

On the web these are **role keys only** (`rounded-card`, `rounded-pill`).
Tailwind's own `rounded-lg` is left alone: redefining it would silently change
over a thousand existing admin-web classes.

### 5.3 Elevation

Four shadows, each defined once with a web `box-shadow` and a native
shadow/elevation (`shadow` in `elevation.ts`):

| Shadow       | For                                                       |
| ------------ | --------------------------------------------------------- |
| `card`       | A card at rest                                            |
| `cardRaised` | A pressable card on hover or press (`shadow-card-raised`) |
| `cta`        | A primary or inverse button                               |
| `sheet`      | Dialogs and sheets                                        |

## 6. Runtime scale — senior mode

> **This is the constraint that shapes `@marzi/ui-native`.**

resident-app has a senior mode the user switches on at runtime. It swaps the
whole size scale (§5.1, §4.1) and the palette (§3.4).

NativeWind 4.1 compiles class names **statically**. It cannot express "this
`text-base` means 16 or 17 depending on a store value". Therefore:

- **`@marzi/ui-native` components read sizes from `useDesignSystem()` /
  `useTokens()` into `StyleSheet` objects, never from class names.**
- `className` is for **colour and layout**, which do not change between scales.
  It may **never carry a size** — `text-base`, `h-12`, `px-4`, `gap-3` are a
  lint error in `@marzi/ui-native`, because a size in a statically compiled
  class freezes at the default scale and silently stops honouring the setting.
- A native component that hardcodes a font size or a touch target has broken
  senior mode. That is the review question to ask.

`TokensProvider` takes four inputs — `scale` (`default` | `senior`), `scheme`
(`light` | `dark`), `language` (Indic switches the face, §4.2) and `fontsReady`
— and every ui-native component reads the result. Without a provider,
components render at the default scale, light, system face: adopting a
component changes nothing until the app opts in.

**On the web** the senior palette is `data-scale="senior"` (§3.4). Every size in
ui-web is in `rem`, so `/care` can grow them all by raising the root font size
— one rule, not a second set of classes. (Planned with `/care`'s migration; the
palette half works today.)

## 7. Motion charter

One easing curve, from the website: `cubic-bezier(0.22, 1, 0.36, 1)` — a long,
gentle settle with no overshoot (`ease-out-marzi` on the web).

| Token                      | Value     |
| -------------------------- | --------- |
| `durationMs.instant`       | 120       |
| `durationMs.fast`          | 200       |
| `durationMs.base`          | 300       |
| `durationMs.reveal`        | 500       |
| `durationMs.max`           | 700       |
| `revealDistance`           | 20px      |
| `revealStaggerMs`          | 80        |
| `pressScale`               | 0.98      |
| `hoverScaleWeb`            | 1.02      |
| `chevronNudgePx`           | 4         |
| `sheetEnter` / `sheetExit` | 300 / 200 |
| `toast`                    | 200       |

On the web: `duration-fast` / `-base` / `-reveal`, `active:scale-press`,
`hover:scale-hover`, `group-hover:translate-x-1` (the chevron's 4px).

The rules:

1. **Nothing animates for longer than 0.7s.** A slow animation on a slow phone
   reads as a hang. (Tested for every motion preset.)
2. **No overshoot, no bounce, no spring.** Playful motion reads as instability
   to this audience.
3. **Travel is small** — 20px for a reveal, 4px for a nudge, 2% for a press.
   Large movement is what triggers motion sickness; this is the single most
   important number here.
4. **Stagger is 80ms** between siblings, so a row of cards reads as one gesture
   rather than six.
5. **Every animation has a reduced-motion escape.** On the web, `tokens.css`
   ends every animation and transition at once under `prefers-reduced-motion`,
   and ui-web puts press and hover scaling behind `motion-safe:`. On native,
   `useReducedMotion()` reports **reduced until the OS answers**, so the first
   frame never animates for someone who asked it not to. A reduced-motion
   reader gets the end state immediately — never a shorter animation.
6. **Never animate a layout property** where `transform` and `opacity` will do.
   On Android in particular, animating `height` drops frames.

## 8. Accessibility charter

Non-negotiable, because this product's users are exactly the ones these rules
exist for:

| Rule                                      | Floor                                            |
| ----------------------------------------- | ------------------------------------------------ |
| Body text contrast                        | WCAG AA — 4.5:1 (tested, §3.6)                   |
| Non-text UI (control edges, focus, icons) | 3:1 (tested)                                     |
| Touch target                              | 48px, 56px in senior mode — at every button size |
| Focus indicator                           | Always visible on the web: the `ring` at 2px     |
| Minimum text                              | 12px                                             |
| A message on screen                       | At least 4 s, longer for longer text (toasts)    |

Plus:

- **Every control has an accessible name** — a visible label, or
  `accessibilityLabel` for an icon. The contract makes it required where there
  is no text (`IconButtonProps`), so it is a compile error, not a review note.
- **Every input has a visible label.** A placeholder is not a label: it
  disappears exactly when the reader needs it. `TextFieldProps.label` is
  required.
- **State is never colour alone.** A status chip carries its word; a selected
  chip carries a tick; the current nav page is bold and announced; a trend says
  "Up" or "Down".
- **Errors are announced and say what to do** ("Enter all 10 digits."), from a
  live region that stays in the page — a freshly inserted one is not reliably
  read out.
- **Every screen state is announced** — loading, error, offline, empty — by
  `AsyncState`, from one persistent status region.
- **A question about something irreversible starts on the safe answer.**
  `ConfirmDialog` focuses Cancel; a stray tap outside does not answer it.
- **There is always a visible way out** of an overlay — a named close button,
  not only a swipe or Escape.
- On the web, a **"Skip to content"** link comes first on every console page.

## 9. The component contract

Every component has **one** contract, declared once in `@marzi/ui-core`
(`contract.ts`) and satisfied by both renderers. Each renderer's test file
assigns its components to `ComponentContract<Props>`, so a prop renamed on one
side only is a **compile error** in the typecheck gate.

```ts
// @marzi/ui-core
export type ButtonProps = BaseProps & {
  children: ReactNode; // never `label`
  onPress: () => void; // never `onClick` — one name on both platforms
  tone?: Tone;
  size?: Size; // 'sm' | 'md' | 'lg'
  loading?: boolean;
  disabled?: boolean;
  accessibilityLabel?: string; // required when children is not readable text
};
```

| Concept          | The name                  | Not                                |
| ---------------- | ------------------------- | ---------------------------------- |
| Content          | `children`                | `label`, `title`, `text`           |
| Activation       | `onPress`                 | `onClick`, `onTap`                 |
| Visual intent    | `tone`                    | `variant`, `type`, `color`, `kind` |
| Dangerous intent | `tone="destructive"`      | `danger`, `error`, `warn`          |
| Scale            | `size`                    | `small` / `large` booleans         |
| Busy             | `loading`                 | `isLoading`, `busy`, `pending`     |
| On / off         | `value` / `onValueChange` | `checked`, `isOn`, `toggle`        |
| Test hook        | `testID`                  | `data-testid` (ui-web maps it)     |

A renderer may **add** platform props but must accept the contract's:

- **ui-web** adds what the DOM needs — `type`, `href`, `asChild` (give a Next
  `<Link>` the look), `ref` — and its interactive primitives (`Button`,
  `IconButton`) pass other DOM props through, so a Radix trigger can wrap them.
  The contract's `ref` is `Ref<never>`: it makes no claim about the instance, so
  each renderer can type its own (`Ref<HTMLButtonElement>`).
- **ui-native** takes explicit props only; where the contract types a glyph as
  `unknown`, native reads an Ionicons name and the web a React node.

`ui-core` itself renders nothing and imports no platform: no `react-native`, no
`react-dom` (lint-enforced).

## 10. Tone vocabulary

`tone` on a Button (and IconButton):

| Tone          | Looks like                              | For                                          |
| ------------- | --------------------------------------- | -------------------------------------------- |
| `primary`     | Maroon pill, white label, rose on hover | The one main action on a screen              |
| `secondary`   | Teal pill, dark label                   | A supporting action                          |
| `outline`     | Maroon edge and label, no fill          | The action next to a primary                 |
| `inverse`     | Ivory pill, maroon label                | An action on a maroon band                   |
| `platform`    | Black pill (white in dark)              | admin-web platform actions                   |
| `destructive` | Red pill, white label                   | Irreversible or dangerous                    |
| `ghost`       | Maroon label only                       | Tertiary, low emphasis; a table row's action |

Status components take a `StatusTone` instead (§3.3): `info`, `progress`,
`success`, `warning`, `danger`, `neutral`.

## 11. Where tokens come from, physically

```
packages/tokens/
  src/
    color.ts        hex ↔ HSL, WCAG luminance and contrast, mix(). No values.
    brand.ts        the brand hexes, warm surfaces, the three ramps, gradient
    semantic.ts     the four palettes, the status tones
    typography.ts   Bricolage, fontForWeight, text roles, the two size scales
    space.ts        spacing, sizes, radius roles — both scales
    elevation.ts    the four shadows, web and native
    motion.ts       easing, durations, motion presets
    compat.ts       the BRIDGE: v1's key shape for the apps' useTheme() (below)
  build/
    emit.ts         the generator, and its --check drift gate
  generated/        COMMITTED; CI regenerates and fails on a diff
    tokens.css      :root / .dark / [data-scale="senior"] variables   → admin-web
    tailwind.cjs    Tailwind 3 theme: tailwindThemeExtend (web),
                    nativewindThemeExtend (the Expo apps)
    native.ts       plain values for StyleSheet                        → ui-native
  tailwind.d.ts     types for tailwind.cjs (a test pins its keys)
```

Rules:

1. **A colour, size, radius or duration is added in `src/`** — never in
   `generated/`, never in an app or a component.
2. `pnpm --filter @marzi/tokens generate` after any change, and commit the
   result. CI re-runs the generator and fails on a diff.
3. `generated/` files carry a "generated — do not edit" header and are in
   `.prettierignore`: `lint-staged` reformatting one is enough to make the drift
   gate permanently red.

**Who reads what.** admin-web's `tailwind.config.ts` spreads
`tailwindThemeExtend` (role keys only, beside Tailwind's own) and compiles
ui-web's classes; its root layout imports `@marzi/tokens/css`. The Expo apps
read `nativewindThemeExtend`. ui-native reads `@marzi/tokens/native`.

**`compat.ts` and `packages/theme`.** The apps' 56 `useTheme()` call sites and
staff-app's `colors` import still read v1's key shape (`accentPrimary`,
`bgCard`, …) through `packages/theme`. Since the colour switch, `compat.ts`
serves that shape from the v2 palette — `bgPrimary` is the ivory `background`,
`bgCard` the white `card`, `textPrimary` the warm `foreground`, and both
secondary text keys the AA-safe `muted-foreground` (senior mode reads
`lightSenior`) — so unmigrated screens wear the new look. A snapshot guards
the rest of the bridge. New code reads palette roles through
`useDesignSystem()`, never compat keys; compat is deleted when the last call
site moves (plan §4.7).

## 12. The drift this replaces

For the record, so nobody reintroduces a piece of it:

| Source                                                  | What it was                                                                                                              |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `packages/theme/src/*.ts`, `packages/theme/tailwind.js` | Burgundy `#821A52` / Aqua `#49CDAD`, and a hand-synced CJS mirror that had already drifted                               |
| `apps/admin-web/tailwind.config.ts`                     | Its own magenta ramp, matching `packages/theme` at `500` only. Kept as `LEGACY_PRIMARY` until admin-web's visible switch |
| `apps/resident-app/src/components/ui/redesign.tsx`      | A fourth palette (`rd`) inside a 416-line parallel kit                                                                   |
| `apps/staff-app/src/lib/status-theme.ts`                | Status colours as raw Tailwind class pairs — one of five status-chip variants                                            |
| admin-web `components/primitives/*`                     | A fifth Button and a Modal that trapped no focus and left the page readable behind it                                    |
| `docs/design-prompt.md` §2                              | Indigo `#3B3FBF` + Inter — two generations old                                                                           |
| `.replace-purple.js`                                    | A regex rebrand script, hardcoded to another machine's path, that missed `#7C3AED` (still 18 times in resident-app)      |
| `@marzi/tokens` v1 `spread semantic over ramps`         | Replaced `primary: {50…900}` with one string, so 504 `bg-primary-500` classes compiled to nothing                        |

Counted hex literals before migration: resident-app **1,117 / 126 distinct**,
staff-app 294 / 55, admin-web 35 / 18. Four different primary CTA surfaces
across three apps. The migration is per screen, behind the committed snapshot
suites — never another find-and-replace script.

**The ratchet.** A colour literal is a capped warning app-wide (`--max-warnings`)
and an **error** in every directory listed in the app's `ds-migrated.json`
(`apps/resident-app/ds-migrated.json`, `apps/staff-app/ds-migrated.json`). A
directory goes on the list in the commit that removes its last literal, and
never comes off, so a migrated screen cannot drift back.
`packages/eslint-config/lib/ds-migrated.test.js` pins the wiring.

## 13. Platform rules

### 13.1 Web (`@marzi/ui-web`, admin-web, `/care`)

- **Styles are token classes**, compiled by the app's Tailwind. The app's
  `content` must include `packages/ui-web/src` (admin-web's does, excluding
  tests).
- **A component's classes are checked, not trusted.** ui-web's gallery test
  renders every component in every tone, size and state and compiles each class
  under a theme holding _only_ the tokens: a Tailwind palette colour
  (`bg-gray-100`), a default size where a role exists (`text-sm`,
  `rounded-lg`), a typed-in value (`text-[13px]`) or a typo fails it. It also
  runs axe (WCAG 2.2 A/AA) on the same render.
- `cn()` is clsx + tailwind-merge **taught the token roles**. Stock
  tailwind-merge reads `text-body` as a colour and drops it beside
  `text-primary-foreground`.
- **Server components by default.** Components that attach handlers or use
  hooks carry `'use client'` themselves (Button, IconButton, TextLink, the
  forms, overlays, Toast); the rest render on the server.
- **No framework imports.** A Next `<Link>` comes in through `asChild` (Button,
  TextLink) or `linkComponent` (SidebarNav).
- **Never `react-native`**, directly or through a dependency: admin-web's
  closure is what `amplify.yml` installs (`scripts/check-admin-closure.mjs`).

### 13.2 Native (`@marzi/ui-native`, resident-app, staff-app)

- Sizes from `useDesignSystem()` into `StyleSheet` (§6); `className` for colour
  and layout only.
- Press feedback through `Tappable`, not `Pressable`'s function `style`:
  NativeWind's css-interop drops function styles, which is how buttons went
  invisible.
- Text through ui-native's `Text`, which maps weights to Bricolage files and
  swaps the face for Indic scripts (§4.2–4.3).
- No `Constants.isDevice` (expo-constants 18 removed it; the check silently
  failed on every real phone) — lint-enforced.

## 14. v1 → v2

| Area          | v1                                                  | v2                                                    |
| ------------- | --------------------------------------------------- | ----------------------------------------------------- |
| Typeface      | Montserrat / Lato / Playfair; Plus Jakarta on admin | Bricolage Grotesque everywhere                        |
| Canvas        | White                                               | Ivory `#FEF9F1`, with cream and parchment bands       |
| Cards         | Various                                             | White, rounded 16, maroon/10 edge, soft shadow        |
| Primary CTA   | Four different surfaces                             | One maroon pill; black only as `tone="platform"`      |
| Control edges | Light grey borders                                  | `border-strong`, ≥ 3:1, tested                        |
| Dark primary  | `#67003D` on near-black, ~1.6:1                     | A lifted fill (`#C32281`) plus `primary-ink` for text |
| Sizes         | `text-sm`-style sizes per screen                    | Eleven text roles, each with an OS-scale cap          |
| Radius        | `sm`…`2xl`                                          | Roles: control, card, media, panel, sheet, pill       |
| Shadows       | Per component                                       | Four, defined once for web and native                 |
| Status colour | Five status-chip variants                           | One tone map keyed by domain status                   |
| Contracts     | Four Button shapes                                  | One contract per component, compile-checked           |
