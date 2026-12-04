# Unbreakable UI — screens that survive real phones, data and networks

A screen is not done when it looks right with good data on a fast phone. It is
done when it still works for the resident with the largest text size, the
longest name, a Hindi phone, a dropped connection and a habit of pressing
twice. This file lists what goes wrong, what to do about each, and which
failures a test can catch and which only a device can.

How it should behave for the person is [UX-50PLUS.md](UX-50PLUS.md); the parts
are [COMPONENTS.md](COMPONENTS.md); the test rules are
[TESTING.md](TESTING.md).

- [1. The state matrix](#1-the-state-matrix)
- [2. Text that survives](#2-text-that-survives)
- [3. Width](#3-width)
- [4. Images](#4-images)
- [5. Pressing twice, and retrying](#5-pressing-twice-and-retrying)
- [6. The network](#6-the-network)
- [7. The keyboard and the screen's edges](#7-the-keyboard-and-the-screens-edges)
- [8. Dark mode](#8-dark-mode)
- [9. Time](#9-time)
- [10. Crashes, updates and launch](#10-crashes-updates-and-launch)
- [11. What tests can prove, and what only a device can](#11-what-tests-can-prove-and-what-only-a-device-can)
- [12. The fixture catalogue](#12-the-fixture-catalogue)
- [13. Definition of done](#13-definition-of-done)

## 1. The state matrix

Every screen that shows data handles **every** row of this table. Resolve the
state with ui-core's `resolveAsyncState(query, { isOffline, isEmpty })` and
render it with `AsyncState`; the rows it does not cover are your screen's job.

| State             | When                                   | Show                                                                       |
| ----------------- | -------------------------------------- | -------------------------------------------------------------------------- |
| loading           | nothing has arrived yet                | a skeleton shaped like the content                                         |
| refreshing        | data on screen, a refresh in flight    | the data — never blank it                                                  |
| error             | nothing arrived, the request failed    | `ErrorState`: what happened in plain words, and Try again                  |
| offline           | nothing arrived, no connection         | `ErrorState offline` — the connection is the reason                        |
| stale             | data on screen, a refresh failed       | the data, under "Couldn't refresh — showing what we had"                   |
| empty             | loaded, and there is genuinely nothing | `EmptyState`: what is missing, and the next step                           |
| ready             | loaded, with content                   | the data                                                                   |
| partial           | some sections loaded, some failed      | each section its own `AsyncState` — one failed card never fails the screen |
| permission denied | the server says no (403)               | who can help: "Only your society office can change this" — not "error"     |
| not found         | a link to something removed (404)      | "This visitor pass is no longer available", and a way back                 |

**A failed load is never an empty list.** Showing "No visitors" when the truth
was "we could not load your visitors" is the single most common way this
product has misled residents (AUDIT-2026-10, R-45). `AsyncState` makes the
right thing the easy thing.

## 2. Text that survives

- **The largest OS text size.** Phones let a reader scale text to 200% and
  beyond. On native every text role caps how far it scales
  (DESIGN-SYSTEM.md §4.1) — body text may double, titles 1.4×. On the web,
  browser zoom to 200% must still fit (WCAG 1.4.4, reflow 1.4.10).
- **Senior mode** adds a step on top (DESIGN-SYSTEM.md §6). Both at once is the
  real worst case: test it.
- **Long strings.** Names, society names and notice titles are longer than the
  design: wrap them. Truncate (`numberOfLines`) only in a list row whose full
  text is one tap away — **never** in a confirmation ("Remove Asha R…?"), a
  detail screen's title, or anything a decision depends on.
- **Indic scripts.** Hindi, Marathi, Kannada, Tamil and Telugu keep the system
  face with 15% taller lines, and are often longer than the English. Nothing
  may assume English widths; no text sits in a fixed-height box.
- **Numbers.** Amounts and counts in columns use tabular digits (`numeric`);
  an amount stays on one line; money is `formatINR`, never string-built.
- **Buttons grow.** A label wraps to two lines before it is cut off; a pair of
  buttons stacks when they no longer fit side by side.

## 3. Width

- **The narrowest screen is 320 points** (a small iPhone, or any iPhone in
  Zoomed display mode); most Android phones are 360dp. Every screen works at 320.
- **No fixed widths** on anything holding text. Rows wrap; chips wrap
  (`ChipGroup`); a table scrolls sideways inside its own region
  (`DataTable`).
- **Side by side only when it fits at 2× text.** Otherwise stack, full width.
- admin-web is checked at 1280 and at phone width; admins open it on phones.

## 4. Images

- **Reserve the space** (`aspect-ratio`, or a fixed box) so the layout does not
  jump when the image arrives.
- **Plan for no image**: a placeholder for a missing photo, initials for a
  person, the card still complete without it.
- **Describe meaningful images** (`MediaCard` requires `imageAlt`); pass `''`
  for decoration so it is skipped.
- **No text inside images** — it cannot be enlarged, read aloud or translated.

## 5. Pressing twice, and retrying

People press twice: the first press seemed to do nothing, or their hand shook.

- **On the client**, pass `loading` to the `Button` while the work runs: it is
  busy and refuses presses (and on the web, a second form submit). Handlers
  that start async work on their own guard against running twice.
- **On the server**, repeating a request must be safe. Today that is decided
  route by route — deactivating a staff member, for one, is written to be
  repeated; push registration de-duplicates on the token. **There is no general
  `Idempotency-Key` middleware yet** (CORS allows the header; nothing reads
  it). A new endpoint that creates something — an SOS, a visitor, a request,
  a payment record — must not create two when called twice.
- **Retry what the person did not ask for, quietly; ask before retrying what
  they did.** Background work (push registration retries at 2, 10 and 30
  seconds) retries itself; a failed save shows Try again.

## 6. The network

- **Say when the app is offline**, once, across the app (each app's
  `NetworkBanner`) — and keep working with what is on screen.
- **Never an endless spinner.** Every request has a timeout, and the words for
  a slow one ("This is taking longer than usual"). Launch says "Please wait,
  still loading…" after 6 seconds (`BootScreen`).
- **Keep what was typed** when a submit fails offline; the person retries, not
  retypes.
- **The gate's network drops.** A guard's entry must not be lost because the
  request failed; say so and let them send it again.

## 7. The keyboard and the screen's edges

- **The focused field and the primary action stay above the keyboard.**
  ui-native's `Screen` does it on both platforms: iOS through
  KeyboardAvoidingView; Android (edge-to-edge since Expo 54, where the window
  no longer resizes) by giving the content the keyboard's height and
  scrolling to the end.
- **The keyboard comes back** when a field that already has focus is tapped
  (`OtpField`'s `focusWithKeyboard`; Android does not reopen it on its own).
- **Respect every edge**: the notch, the home indicator, the Android
  navigation bar. Full-screen states read the safe area themselves
  (`FullScreenMessage` works even above a `SafeAreaProvider`).
- **On the web**, dialogs scroll inside the screen and keep their buttons
  reachable at 200% zoom.

## 8. Dark mode

- **Roles, never hex.** A colour from the tokens re-points for dark; a hex
  stays light-mode forever.
- **A fill is not an ink.** Maroon text is `primary-ink`, not `primary`, which
  is too dim on the dark canvas (DESIGN-SYSTEM.md §3.2). The web gallery
  forbids `text-primary`.
- **Images and logos** need a dark variant or a light backing.
- **Test both.** Guards use staff-app at night; admin-web's `/catalog` has a
  dark switch.

## 9. Time

- **Show times in IST**, whatever zone the phone or the server is in
  (`formatWhen`). A visit must not move an hour because a phone is set to
  Dubai, or because the server runs in UTC — the service-reminder bug was
  exactly that.
- **A date is a local calendar day** (`YYYY-MM-DD` via `localDateString` /
  `parseLocalDate`), never `toISOString().slice(0, 10)`, which is the UTC day
  and is yesterday for anyone in India before 5:30 am.
- `DateField` returns the local date; tests run under `TZ=UTC` as well as
  `Asia/Kolkata` (TESTING.md §3.7).

## 10. Crashes, updates and launch

- **A crash is a screen, not a white screen.** `ErrorBoundary` sits outermost —
  above `SafeAreaProvider` and `TokensProvider` — says what happened in plain
  words, offers Try again, and reports to Sentry.
- **An update never strands anyone.** `AppUpdateGate` blocks only when the
  server says this version can no longer work, and a failed policy fetch never
  blocks.
- **Launch is one continuous surface** (`BootScreen`), and notification setup
  can never break it: the shared onboarding never throws.

## 11. What tests can prove, and what only a device can

| Tool                            | Proves                                                                                | Cannot prove                                                                                     |
| ------------------------------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| jest + Testing Library (native) | roles, names, states, which token a style used, timers, handlers, both scales         | layout and overflow, real glyphs (Indic shaping), the keyboard, native pickers, gestures, speech |
| vitest + jsdom (web)            | roles, names, axe's WCAG rules except contrast, that every class exists in the tokens | layout, the CSS cascade, contrast as drawn, focus rings, Radix's outside-press dismissal         |
| The token contrast matrix       | every role pair at AA, in four palettes                                               | how a screen combines them                                                                       |
| Playwright (admin-web)          | what a page actually looks like — pixel comparisons at zero tolerance                 | phones                                                                                           |
| A device                        | everything else                                                                       | —                                                                                                |

- jsdom never delivers an outside press to Radix (even a plain dialog ignores
  one there), so "a stray click does not answer a confirmation" is a browser
  test, not a unit test. An assertion that would pass with the protection
  removed is worse than none — delete it and write down the gap.
- The v2 wiring of admin-web was proven invisible with Playwright: ten public
  pages photographed before, compared after, at zero pixel tolerance
  (`docs/visual-baseline/2026-12/`).
- **On devices, before each release** (and planned as Maestro screenshot runs
  at OS font scale 1.0 and 2.0): an iPhone SE and a current iPhone; Android 10
  and 15; font scale 1.0 and 2.0; senior mode on and off; staff dark mode;
  Hindi and Tamil; every critical journey walked end to end.

## 12. The fixture catalogue

Use these in screen-state tests and on devices. They are the inputs that broke
something before.

| Kind    | Values                                                                                                                                                      |
| ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Names   | `A` · `Asha Rao` · `Venkatanarasimharajuvaripeta Subrahmanyam Chakravarthy` · `O'Brien-Fernandes` · `श्रीमती अनुराधा कुलकर्णी` · `திருமதி லட்சுமி நாராயணன்` |
| Society | `Green Meadows Senior Living Co-operative Housing Society Ltd., Phase II`                                                                                   |
| Text    | a notice title of 120 characters; a body of 2,000 with blank lines; an emoji                                                                                |
| Money   | `0` · `1` · `99.5` · `1250.5` · `1250000` · `-500` (a refund)                                                                                               |
| Time    | `2026-12-04T18:31:00Z` (5 Dec, 12:01 am IST — the midnight boundary) · a date last year · 31 Dec → 1 Jan                                                    |
| Phones  | `9876543210` · `+919876543210` · `+91 98765 43210` · digits typed in Devanagari                                                                             |
| Flats   | `{ block: 'B', number: '101' }` · `{ number: '101' }` · `{ block: null, number: null }`                                                                     |
| Lists   | empty · one item · 300 items                                                                                                                                |
| Images  | none · a URL that returns 404 · a very tall photo                                                                                                           |
| Network | offline · a 30-second response · 500 · 403 · 404                                                                                                            |

## 13. Definition of done

A screen is done when every line below is true. The PR says so, with
before/after screenshots.

1. **The route only composes.** Data comes from hooks; components render.
2. **Every state in §1 is handled** — loading skeleton, empty with a next step,
   error with retry, offline, stale, refreshing, ready; partial, 403 and 404
   where they can happen.
3. **Values from tokens only**: no hex, no Tailwind palette class, no raw RN
   `Text`/`TextInput`/`Touchable*`, no numeric `fontSize`.
4. **One primary action**; confirmation before anything irreversible; targets
   at least the token; back always visible.
5. **Text roles only**; the long-name and Hindi fixtures (§12) render without
   clipping.
6. **Snapshots at both scales** (the snapshot protocol: TESTING.md §4), and a
   device screenshot at OS font scale 2.0.
7. **Every control has an accessible name.**
8. **Motion from the presets only**, and none under reduced motion.
9. **Plain-language copy** (UX-50PLUS.md §3); ui-core's formatters for money,
   time, phones and flats.
10. **A state-contract test** renders the screen in each state from §1 with the
    fixtures from §12.
11. **The lint ratchet knows it**: the screen's directory moves into the
    "migrated" list, where design-system rules are errors, not warnings
    (planned with the first migrated screen).
12. **Before/after screenshots** — phone at both text sizes, and dark mode
    where the app has it — are in the PR.
