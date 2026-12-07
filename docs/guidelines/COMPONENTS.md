# Components — which one, and how

Every component in `@marzi/ui-web` (admin-web, `/care`) and `@marzi/ui-native`
(resident-app, staff-app), what it is for, and the rules it carries so screens
do not have to. Values come from [DESIGN-SYSTEM.md](DESIGN-SYSTEM.md); the
props of every shared component are declared once in
`packages/ui-core/src/contract.ts`.

`scripts/check-docs.mjs` fails CI when either package exports a component with
no entry here.

- [1. Which component?](#1-which-component)
- [2. Foundations](#2-foundations)
- [3. Actions](#3-actions)
- [4. Surfaces and layout](#4-surfaces-and-layout)
- [5. Status and feedback](#5-status-and-feedback)
- [6. Screen states](#6-screen-states)
- [7. Forms](#7-forms)
- [8. Overlays](#8-overlays)
- [9. The admin console (web)](#9-the-admin-console-web)
- [10. The app shell (native)](#10-the-app-shell-native)
- [11. Screen patterns](#11-screen-patterns)
- [12. Adding a component](#12-adding-a-component)

## 1. Which component?

| I need to…                             | Use                                               | Not                                      |
| -------------------------------------- | ------------------------------------------------- | ---------------------------------------- |
| Write any text                         | `Text` with a `variant`                           | RN `Text`, `<p className="text-sm">`     |
| Title a page or section                | `Heading` (web), `ScreenHeader` / `Hero` (native) | a bold `Text`                            |
| Let someone do the main thing          | `Button` (`primary`), once per screen             | two maroon buttons                       |
| Offer the action next to it            | `Button tone="outline"`                           | a second `primary`                       |
| Act on a maroon band                   | `Button tone="inverse"`                           | `primary` on maroon                      |
| Do something irreversible              | `Button tone="destructive"` + `ConfirmDialog`     | `Alert.alert`                            |
| Act with an icon only                  | `IconButton` (a name is required)                 | an icon inside a `Pressable`             |
| Go somewhere, in text                  | `TextLink` (`chevron` for "Explore →")            | a `Button` styled as a link              |
| Group content on a surface             | `Card`                                            | a `View` with a border                   |
| Show browsable content with a photo    | `MediaCard`                                       | a hand-built image card                  |
| A tappable row in a list               | `ListRow`                                         | `TouchableOpacity` + three `Text`s       |
| A status ("Pending", "Paid")           | `StatusChip` with `statusToTone()`                | a coloured dot alone                     |
| A label on a card or photo             | `Badge`                                           | a `StatusChip`                           |
| Say something about the whole screen   | `Banner`                                          | a bespoke strip                          |
| Confirm that something worked          | `useToast().show()`                               | `Alert.alert("Success")`                 |
| Show data that loads                   | `AsyncState` around it                            | `isLoading ? <Spinner/> : …`             |
| Let someone type                       | `TextField` (label required)                      | RN `TextInput`, a placeholder-only input |
| Choose one of a few (2–4)              | `SegmentedControl`                                | tabs, radios                             |
| Choose one or several filters          | `ChipGroup`                                       | checkboxes in a row                      |
| Choose one of many                     | `Select` (web) / a `BottomSheet` list (native)    | a custom dropdown                        |
| A setting that applies at once         | `SwitchRow`                                       | a checkbox                               |
| A yes/no inside a form                 | `Checkbox` (web)                                  | a switch                                 |
| Ask before something irreversible      | `ConfirmDialog`                                   | `Alert.alert`, `window.confirm`          |
| A task that needs the page's attention | `Dialog` (web)                                    | a new route for one field                |
| Pick from a list on a phone            | `BottomSheet`                                     | a full-screen modal                      |
| Space things evenly                    | `Stack` / `Inline` (native), `flex gap-*` (web)   | numeric margins on every child           |

## 2. Foundations

### Text — web · native

Text in a **role** (`variant`: `display`, `title1`–`title3`, `headline`, `body`,
`bodyStrong`, `label`, `caption`, `overline`, `numeric`) and an optional `tone`
(`muted`, `primary`, `emphasis`, `inverse`, `link`, `destructive`, `success`).

- Never a size. A screen that needs 13px has found a missing role; add it to
  the tokens.
- **Web:** a `<p>` unless `as="span"` (or `label`, `li`, …). Without a `tone` it
  takes the colour around it, so text on a maroon band reads.
- **Native:** a drop-in for RN `Text` — every RN prop works. It maps the weight
  to its Bricolage file once fonts load, keeps the system face for Indic
  scripts, caps OS font scaling per role, and, with a `variant`, colours itself
  `foreground` (native has no colour inheritance).
- **Native, without a `variant`, it has no size of its own** — RN's default —
  so it does not grow with senior mode. That is right only where a migrated
  call site keeps its old style; new design-system text always names a role.
- `numberOfLines` clamps what is shown; all of the text stays readable to a
  screen reader.

### Heading — web · native

A heading at its `level` (1–3), sized by `title1`–`title3`; `underline` draws
the website's maroon accent bar as decoration. One `level={1}` per page (web:
`PageHeader` provides it). Announced as a heading on both platforms.

### Stack, Inline and Divider — native

`Stack` (vertical) and `Inline` (horizontal, wraps) space children by a token
`gap` (`xs` … `5xl`, default `base`); `Divider` is a hairline. They replace
per-child margins. On the web, use `flex flex-col gap-4` — the 4px grid is
Tailwind's own.

### Tappable — native

The press primitive under every native control: `style` plus a `pressedStyle`
layered on while held. It exists because NativeWind's css-interop drops
`Pressable`'s function `style`, which is how buttons once rendered invisible.
Screens use `Button`, `ListRow` and `Card onPress`; reach for `Tappable` only
inside a new library component.

## 3. Actions

### Button — web · native

The one button: a bold pill. `tone` (see DESIGN-SYSTEM.md §10), `size`
(`sm` / `md` / `lg`), `loading`, `disabled`, `fullWidth`, `icon`.

- **One `primary` per screen.** Everything else is `outline`, `ghost` or
  `secondary`.
- Every size keeps the touch target: 48px (56px large), 56/64 in senior mode.
  `size` changes padding and type, never the hit area.
- **`loading`**: busy, and refuses presses. On the web it also refuses a second
  form submit, yet stays enabled and focused, so a keyboard user does not lose
  their place mid-save.
- **Web:** `type="button"` unless you pass `type="submit"`, so a button inside a
  form never submits by accident. `asChild` gives a Next `<Link>` the look:
  `<Button asChild><Link href="/residents">Residents</Link></Button>`. DOM props
  and `ref` pass through, so Radix triggers can wrap it.
- Labels on outline, ghost and inverse use `primary-ink`, which stays readable
  in dark mode.

Replaces: `ThemedButton`, `rd.PillButton`, `AuthButton`, staff and admin
`Button`. Tested by `ui-web/src/primitives.test.tsx`,
`ui-native/src/Button.test.tsx`.

### IconButton — web · native

An icon-only button. `accessibilityLabel` is **required by the contract** — an
icon says nothing to a screen reader. The glyph is hidden from it; the target
is 48px (56px large) however small the glyph. Default tone `ghost`.
Web: `icon` is a node (lucide); native: an Ionicons name.

### TextLink — web · native

Bold maroon text that goes somewhere; `chevron` adds the website's
"Explore →" with a 4px nudge on hover. **Web:** with `href` it is a link; with
only `onPress` it is a real button (a link that goes nowhere cannot be reached
by keyboard); `external` opens a new tab safely and says so to a screen reader;
`asChild` for a Next `<Link>`.

## 4. Surfaces and layout

### Card — web · native

The website's card: white, rounded 16, a faint maroon edge, a soft shadow.
`variant`: `elevated` (default), `flat`, `tinted` (+ `tint`, a status tone).
`padding`: `none` … `lg`. With `onPress` the whole card is **one button** —
name it with `accessibilityLabel` when its text does not say what it does, and
put no other control inside it.

### MediaCard — native

Browsable content: a 3:2 photo, an optional maroon `badge` over it, a bold
title, a maroon `tagline`, an optional body and "Explore →". `imageAlt` is
required ("" when the photo is decorative). Events, amenities, canteen.

### Section — native

A band of the screen: `surface` `canvas`, `band` (cream), `band-subtle`,
`primary` (maroon, with `primary-band-foreground` text) or `emphasis`; an
optional `title` and `action`. Alternate canvas and cream to give a long screen
the website's rhythm; use one `primary` band for a call to action, with
`Button tone="inverse"`.

### Hero — native

The top of a journey screen (sign-in, onboarding): the brand gradient (or a
`band` / `primary` surface), title, subtitle, an optional `step`
(`{ current, total }`) and back. `compact` collapses it while the keyboard is
open. Content below overlaps it by `HERO_OVERLAP`.

### Screen — native

The frame of every screen: `header` (a `Hero` or `ScreenHeader`), scrolling
content, an optional sticky `footer` for the primary action. Keeps the focused
field and the footer above the keyboard on both platforms (Android's
edge-to-edge window does not resize). `onRefresh` gives pull to refresh.

### ScreenHeader — native

Title, subtitle, back and actions for an ordinary screen (`variant`: `large`,
`compact`, `onBand`). **Back is always visible** beyond the top level.

### PageHeader — web

The page's one `h1`, a description, `actions` (primary first) and a `back` slot
for a `TextLink`. Every admin page starts with it.

### ListRow — native

A tappable row: `title`, `subtitle`, `meta`, `leading` (an icon or avatar),
`trailing` (`'chevron'` or a node). At least `listRowMinHeight` (56/64), one
button with one name.

## 5. Status and feedback

### Badge and StatusChip — web · native

- **StatusChip**: a domain status in its tone _and_ its word — resolve both with
  ui-core's `statusToTone()` / `statusLabel()`. Never colour alone.
- **Badge**: a small label (`tone`: a status tone or `primary`); `onMedia` is
  the website's solid maroon pill over a photo ("Free entry").

### Banner — web · native

A message across a screen or section: the tone's surface and ink, an icon per
tone, an optional `action` and a named dismiss. Announced politely. On the web
**danger interrupts** (`role="alert"`), because it is the one a reader must not
miss.

### OfflineBanner — web · native

The "No internet connection" strip above the navigator, in the warning tone
with an icon, padded under the status bar, never animated (a fade never
reached a view mounted after the first render). It has no state: each app's
`NetworkBanner` shows it from NetInfo when `isConnected === false` — `null`
("not known yet", normal at cold start) counts as online, or the strip flashes
at everyone on launch.

On the web it is a polite `role="status"`, shown when ui-web's
`useOnlineStatus()` is false; a server render counts as online for the same
reason. admin-web mounts it **once**, in the root layout — a second mount in a
nested layout stacks two strips and announces the change twice.

### Toast — web · native

`useToast().show({ message, tone?, action?, durationMs? })` after an action
worked. On screen **at least 4 s, longer for longer text** (ui-core's
`toastDurationMs`), announced, never the only copy of something important.
Mount `ToastHost` once at the root (web: sonner underneath, with a 48px close;
`showToast()` for code outside components). Replaces success `Alert.alert`.

### Spinner — web

A wait the reader is told about (`role="status"`, `label`). Prefer a `Skeleton`
shaped like the content; a spinner says nothing about what is coming.

## 6. Screen states

### AsyncState — web · native

Wrap anything that loads. Give it `state` from ui-core's
`resolveAsyncState(query)`, an `empty` description and `onRetry`:

| State        | Shows                                                 |
| ------------ | ----------------------------------------------------- |
| `loading`    | your `loading` skeleton, or a spinner and "Loading"   |
| `error`      | `ErrorState` with Try again — **never an empty list** |
| `offline`    | `ErrorState` in offline words                         |
| `empty`      | `EmptyState` with your next step                      |
| `stale`      | the last good data, under a "Couldn't refresh" banner |
| `refreshing` | the data — never blanked                              |
| `ready`      | the data                                              |

Every change is announced from one status region that stays in the page (web:
outside the `aria-busy` content, which a reader may ignore while busy).

### EmptyState — web · native

What is missing and what to do about it: `title`, `body`, `icon`, and an
`action` whenever there is a next step ("Invite a guest").

### ErrorState — web · native

A failed load in plain words, with Try again. `offline` says the connection is
the reason. Default words are ui-core's `STATE_COPY`; pass the screen's own
(translated) `title` and `body` when it has them.

### Skeleton — web · native

A placeholder shaped like the content (`width`, `height`, `radius`); pulses
gently, stops under reduced motion, hidden from screen readers.

## 7. Forms

The rules every field follows: a **visible label** that names it; hint, error
and a prefix like "+91" as its description; an error marks it invalid, turns
its edge destructive **and** says what to do, read out from a region that stays
in the page; 48px tall (56 senior); 16px text so phones do not zoom.

### TextField — web · native

`label` (required), `value`, `onChangeText`, `hint`, `error`, `prefix`,
`keyboardType` (`phone-pad` → phone keypad, `number-pad`, `email-address`),
`secureTextEntry`, `maxLength`. **Web** adds `multiline` for notices and
messages. Validate on blur, not per keystroke.

### Select — web

One choice from a list, as the browser's own `<select>` — on a phone in `/care`
that is the system picker a resident already knows, at their text size. `value`
is `null` until chosen (the `placeholder` shows). Same label/hint/error rules.

### DateField — web · native

A date, time or both (`mode`; on the web also a month), through the platform
picker. `mode="date"` returns the **local** calendar date as `YYYY-MM-DD` —
never a UTC instant that shifts the day across midnight. `timeAsHHMM` stores
`HH:MM` (medication reminders).

On the web it is the browser's own `date` / `time` / `datetime-local` input,
with TextField's label, edge, hint and error. `value` is the browser's string
as it is (`''` when empty); `min`/`max` bound the picker. A `datetime` value is
wall-clock time in the reader's zone — convert it with
`fromDateTimeLocalValue` before it reaches the API.

### OtpField — native

The one-time code: **one** input behind the boxes, so autofill, paste and
backspace just work; regional numerals are converted; after a wrong code the
boxes turn destructive and the next box is ringed, and the field stays
editable. `focusWithKeyboard()` brings the keyboard back on Android when the
field is already focused.

### SegmentedControl — web · native

Two to four choices that filter a view ("Today / This week"). The website's
white track with a maroon selected pill. Web: real radios underneath, so the
arrow keys work and a reader hears "2 of 3". `accessibilityLabel` names the
group.

### ChipGroup — web · native

Filter chips: one choice (radios) or `multiple` (checkboxes), each at least
48px tall. A selected chip is maroon **and** carries a tick.

### SwitchRow — web · native

A setting that applies at once ("Visitor alerts"): visible label and
description; the switch is named by the label alone; the **whole row** toggles
it — the system switch alone is under the 48px target.

### Checkbox — web

A yes/no that belongs to a form ("I agree to the society rules"): the browser's
own checkbox in the brand colour, the row as its target. A setting that applies
at once is a `SwitchRow`.

## 8. Overlays

Every overlay is named by its title, moves focus in and back out, closes on
Escape (Android back on native), hides the page from screen readers while open,
and **always has a visible, named way out**.

### Dialog — web

A task that needs the page's attention (edit a notice): `title`, `description`,
content, `footer` actions (primary first; stacked on a phone, a right-aligned
row on desktop), `size`. Content scrolls inside the screen. Replaces admin's
hand-rolled `Modal`.

### ConfirmDialog — web · native

Ask before anything irreversible: `title`, `body`, `confirmLabel`,
`destructive`. Only its buttons (or Escape / Android back, which cancel) answer
it — a stray tap outside does not. On the web it opens with focus on
**Cancel**, the safe choice; on native both buttons are full width, Confirm
first. Replaces `Alert.alert` (227 calls), which ignores senior mode.

### BottomSheet — web · native

A list or short task from the bottom of the screen: a heading and a **visible
close** (`closeLabel`), because a swipe or a tap outside is not something every
reader knows to try.

### Popover — web

A small panel attached to its trigger (filters). Never anything a reader must
not miss — that is a `Dialog`.

### Tooltip — web

A hint on hover **and keyboard focus**, describing its trigger. Supplementary
only: touch screens never hover, so anything a reader needs belongs in visible
text.

## 9. The admin console (web)

### AppShell — web

The console's frame: "Skip to content" first, the content as `main`, the
`sidebar` inline on a wide screen and one Menu button away (a drawer) on a
phone. Choosing a link in the drawer closes it. `contentPadding="none"` leaves
spacing to pages that already pad themselves (admin-web's, until each page
moves to `PageHeader` + the shell's padding), so the two do not add up.

### SidebarNav — web

The navigation: titled `sections` of links, 48px rows, the current page
announced (`aria-current`) and bold, a count's meaning in the link's name
("Residents 3 waiting for approval"). Takes the app's `linkComponent` (Next's
`Link`). What to show — permissions, counts — is the app's decision.

### TopBar — web

The strip across the top: the active society, and `end` actions.

### Stat — web

One number with its label (a description list); a trend in words ("Up 4% vs
last month") with an arrow, coloured by whether that direction is good
(`goodDirection`).

### DataTable — web

A real table: `caption` (its name), `columns` (`numeric` right-aligns with
tabular digits; `sortable`; `hideHeader` for an actions column), `rows`,
`rowKey`, controlled `sort`. Sort is announced on the header; a wide table
scrolls sideways in a keyboard-focusable region; `empty` spans the table.
`density="compact"` for dense admin lists only. **A row never acts as a
button** — put a link or a `Button size="sm" tone="ghost"` in a cell. Replaces
`Table`/`THead`/`TH`/`TR`/`TD` and `@tanstack/react-table`.

### Pagination — web

Previous / "Page 2 of 9" (announced) / Next. No row of tiny numbered buttons —
they are the hardest thing on a page to hit.

### Tabs — web

Sections of one page (a flat's Details / Members / Bills). Arrow keys move
between tabs; the active tab is bold with a maroon bar. To filter a list, use a
`SegmentedControl`.

## 10. The app shell (native)

### ErrorBoundary — native

Mount outermost, above `SafeAreaProvider`. A crash becomes a plain-language
screen with Try again; the technical message is one tap away ("Show details");
reporting is injected (`onError`, `onReport` → the app's Sentry) and
acknowledged — or says it could not be sent.

### AppUpdateGate and AppUpdateBanner — native

`AppUpdateGate` takes the app's update `policy`: `none`/unknown → the app;
`flexible` → `AppUpdateBanner` (dismissible for the session) above it;
`immediate` → a one-action blocker naming the app, which says what to do by hand
if the store will not open. A failed policy fetch never blocks.

### BootScreen — native

The continuation of the native splash: the same colour (light-palette primary
by default — the splash cannot follow dark mode), the logo, a spinner after
1.2 s and words after 6 s, `onShown` to hand over from the native splash.

### FullScreenMessage — native

The layout behind the crash and update screens: an icon in a circle, a title, a
body, full-width actions. It reads the safe-area context directly, so it works
above a `SafeAreaProvider` too.

### NotificationSelfTest — native

"Test my notifications": the run button (busy while the test runs), the outcome
as a `Banner`, then one line per phone — its name, its result in words beside a
`StatusChip`, the advice in full (never clamped: it is the sentence that says
what to do) and the provider's code, small, for support. A screen reader hears
each phone as one sentence. It holds no copy: feed it
`describeSelfTest(usePushSelfTest(…).result, …)` from `@societyos/mobile-core`,
which runs the real push through `POST /v1/notifications/test`
([NOTIFICATIONS.md](NOTIFICATIONS.md)). Never a local notification — that
proves only that the phone can draw one.

## 11. Screen patterns

**A list screen.** `Screen` → `ScreenHeader` (or `PageHeader`) → filters
(`SegmentedControl` / `ChipGroup`) → `AsyncState` around the list (`ListRow`s,
or `DataTable` on the web) with a `Skeleton` list as `loading` and an
`EmptyState` with the next step.

**A detail screen.** Header with back → a `Card` of facts (`Text variant="caption"`
labels over `bodyStrong` values) → the status as a `StatusChip` → one primary
action in the sticky footer, with `ConfirmDialog` if it is irreversible.

**A form.** One column. `TextField`s with visible labels, validation on blur,
the primary action in the sticky footer (`Screen footer`), disabled only while
saving (`loading`), success as a toast and the next screen — never a blocking
alert.

**A gate approval** (staff and resident). One `Card` with the visitor's photo
(`MediaCard`-style), name and purpose in `headline`, the expiry in words, two
**equal-size** buttons — Approve (`primary`) and Deny (`outline`), never a
destructive red for an everyday answer — and the outcome confirmed by a toast.

**A call to action.** A `Section surface="primary"` with a cream title
(`primary-band-foreground`) and one `Button tone="inverse"`.

## 12. Adding a component

1. **Contract first**: add its props to `packages/ui-core/src/contract.ts`, with
   anything a reader needs (a name, a label) **required**, and a type test in
   `contract.types.test.ts` if a wrong use should not compile.
2. **Renderer(s)**: values from tokens only. Native: sizes from
   `useDesignSystem()`, press through `Tappable`. Web: token classes through
   `cn()`, `'use client'` only if it attaches handlers or uses hooks.
3. **Tests**, written before the component:
   - its renderer's test assigns it to `ComponentContract<Props>`;
   - behaviour: the name, the states, the keyboard, at both scales where sizes
     are involved;
   - web: add it to the gallery in `design-system.test.tsx`, which checks every
     class against the tokens and runs axe on every state.
4. **This file**: an entry, or `node scripts/check-docs.mjs` fails.
5. **The catalog**: add it to admin-web's `/catalog` page (web).
