# `@marzi/ui-native`

React Native renderers for the Marzi component library. Consumed by
`apps/resident-app` and `apps/staff-app`.

Prop contracts live in [`@marzi/ui-core`](../ui-core); visual values live in
[`@marzi/ui-tokens`](../tokens). This package only renders.

## Why this is StyleSheet-based and not NativeWind-based

`resident-app` exposes a senior mode the user toggles at runtime: `useTheme()`
reads `useAccessibilityStore(s => s.seniorMode)` and returns a different font
scale, different touch targets and different contrast.

**NativeWind 4.1 compiles class names statically.** It cannot express "this
`text-base` means 16 or 17 depending on a store value". A component sized by
class name has silently broken that accessibility feature, and nothing in CI
would notice.

So components here read numbers from `useTokens()` into `StyleSheet` objects.
`className` is accepted as an optional passthrough for `staff-app`, which does
use NativeWind for layout and colour — but nothing in this package may _require_
it. Identical **prop contracts** across platforms is the goal; identical class
strings is not, and cannot be.

## The adoption pattern is a one-line shim

An app does not change its call sites. Its existing component file becomes a
re-export:

```ts
// an app's src/components/ui/Tappable.tsx (staff-app's, until its screens
// imported @marzi/ui-native directly and the shim was deleted)
export { Tappable, type TappableProps } from '@marzi/ui-native';
```

Every import in the app keeps working, the diff is one file per component per
app, and reverting is a one-line revert. This is already the house pattern —
`apps/resident-app/src/theme/tokens.ts` has been a one-line re-export of
`@societyos/theme` for months.

The committed snapshot suites are what make it safe: a swap that keeps them
byte-identical has demonstrably changed nothing a user can see.

## Status

| Component                     | State                    | Note                                                                                                                           |
| ----------------------------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| `Tappable`                    | **adopted by both apps** | The two copies differed by 16 lines, all comment text. All 72 snapshots byte-identical after the swap.                         |
| `AppUpdateBanner`             | **adopted by both apps** | 20 changed lines: 16 of comment and 4 colour values. Shared behind a `palette` prop so neither app's pixels moved — see below. |
| `Skeleton`                    | written, **not adopted** | The merge changes pixels in both apps — see below.                                                                             |
| `NetworkBanner`               | **adopted by both apps** | As `OfflineBanner`. Unknown connectivity now counts as online in both — see below.                                             |
| `ErrorBoundary`, `BootScreen` | **adopted by resident**  | Behind thin app wrappers that keep Sentry, the splash colour and the logo app-side. Staff next.                                |
| `AppUpdateGate`               | **adopted by resident**  | Resident's update banner now takes the info tone (approved visual change). Staff keeps its shim for now.                       |
| `EmptyState`, `StatusChip`    | pending                  | The `status → tone` half already landed in `ui-core`.                                                                          |
| `Button`, `Card`              | pending                  | Triplicated; highest value, highest care.                                                                                      |
| `DateField`                   | **adopted by both apps** | 106 changed lines. Fixes a latent Android bug in staff-app — see below.                                                        |

### Why `Skeleton` is written but not adopted

The two apps independently hit and fixed the _same_ NativeWind crash — handing
an animated style to the interop's function-component `View` throws, and because
skeletons render in the loading state it took down whole screens on cold start.
`staff-app` even has a `nativewind-animation-guard.test.ts` for it. Sharing the
component removes a class of bug.

But the two implementations are not equivalent:

|                | `resident-app`                        | `staff-app`                 |
| -------------- | ------------------------------------- | --------------------------- |
| Props          | `width`, `height`, `radius`, `style`  | `style` only                |
| Reduced motion | **honoured** via `useReducedMotion()` | **not honoured**            |
| Dark mode      | no                                    | yes, via `useColorScheme()` |
| Base colour    | `rgba(20,20,20,0.08)`                 | `#F3F4F6` / `#1F2937`       |
| Pulse          | 900ms, rest opacity 1                 | 750ms, rest opacity 0.45    |

The union is clearly better — resident's props and reduced-motion support plus
staff's dark mode — and `staff-app` not honouring reduced motion is a real
charter violation (DESIGN-SYSTEM.md §7 rule 5). But adopting it changes the
rendered output in **both** apps, which changes committed snapshots, which is a
stop-for-review condition. It needs a human to look at the diff, not a loop.

### Why `AppUpdateBanner` takes a `palette` prop

The two copies had diverged by 20 lines: 16 of comment text and **four colour
values** — staff-app's `#DBEAFE` / `#93C5FD` / `#1E3A8A` against resident-app's
`#EAF1FD` / `rgba(29,78,216,0.16)` / `#1D4ED8`. Every piece of logic, every
size, every layout rule was identical.

Unifying on one palette is correct, and it changes pixels in at least one app.
So the colours arrive as a prop with a token-derived default (`info` from
`@marzi/tokens`), each app's shim passes its **current** values explicitly, and
97 lines of duplicated logic collapse to one implementation today with zero
visual change.

Deleting those two overrides is then a four-line, isolated, reviewable pixel
change — a far better thing to put in front of a human than a 97-line
extraction that also happens to recolour a banner.

Both apps gained an `AppUpdateBanner.test.tsx` that reads the four values back
off the rendered tree, so the override cannot be dropped silently.
Negative-tested: removing `palette={PALETTE}` from staff-app's shim fails two
tests by name.

**Done (2026-12).** Both overrides are gone, each as an approved snapshot
change: the banner is the scheme's `info` tone in both apps, so the `palette`
prop went with them. Its row and dismiss became full touch targets in the
same change (they were 44 and 32dp).

### `NetworkBanner`: why it was not extracted at first

This one is not drift. The two copies disagree about something no reviewer would
spot:

```ts
staff-app:     setIsOffline(state.isConnected === false);
resident-app:  setIsOffline(!state.isConnected);
```

`isConnected` is `boolean | null`, and `null` means "NetInfo does not know yet" —
the normal state for the first moments after a cold start. **staff-app treats
unknown as online and stays quiet; resident-app treats unknown as offline and
flashes "No internet connection" at a resident whose connection is fine.**

staff-app's reading is the safer one: a spurious offline banner on every cold
start trains people to ignore the banner, which costs you the one time it is
true. Picking the semantics was a product decision, so at first neither app was
changed and the divergence was asserted in both directions.

The Experience v2 plan then made the call (unknown counts as online), and the
strip moved here as `OfflineBanner`, in the shared warning tone with an icon.
Each app keeps its own NetInfo subscription in `NetworkBanner`, and both apps'
suites now pin `null → quiet`.

The two also differed in copy ("No internet" vs "No internet connection") and
inverted their colour treatment — staff used a dark amber ground with light
text, resident a light amber ground with dark text. The shared strip takes
resident's copy and the design system's warning tone.

### Why `DateField` was worth the 106-line diff

The two copies had drifted into genuinely different components, and only one of
them was right.

**Android has no native `datetime` picker.** Passing `mode="datetime"` to
`@react-native-community/datetimepicker` on Android shows a DATE dialog and
nothing else, so the time the user believes they set is silently discarded. The
fix is to chain two dialogs — date, then time — and combine them, which is what
`androidStage` and `androidDatePart` do. The `setTimeout(…, 0)` is load-bearing:
the second dialog cannot open until the first has finished dismissing.

resident-app had that chain. staff-app's copy did not. staff-app used
`mode="date"` in both of its two call sites and never `datetime`, so the bug was
**latent rather than live** — but it would have surfaced the first time anyone
reached for a datetime.

`dateAsYMD` is also gone. The shared component always returns the local calendar
date as `YYYY-MM-DD` for `mode="date"`, because local midnight in IST is the
previous day in UTC and `toISOString()` moves every date picked before 05:30
back a day. Both staff-app call sites passed the flag, so they get exactly what
they got before — and a flag that is the only way to ask for correct behaviour
should never have been optional.

16 tests now cover it, driven through staff-app's shim: the YMD return, the
two-leg chain combining the date leg's day with the time leg's clock, the date
bounds NOT clamping the time leg (a `minimumDate` of "today" applied to the time
dialog makes every hour before now unpickable), restarting at the date leg on
reopen, iOS taking the single-picker path with its Done button, `timeAsHHMM`
round-tripping, the accessible name, and the 48px touch-target floor.
NEGATIVE-TESTED: forcing `androidDatetime = false` — staff-app's old behaviour —
fails exactly the three chain tests.

Sizes in this component now come from `useTokens()` rather than from class
names. At the default scale they are the same numbers `px-4` / `text-base` /
`minHeight: 52` carried, so nothing changes today. Wrapping an app's tree in
`<TokensProvider scale={seniorMode ? 'senior' : 'default'}>` is what makes the
field grow with senior mode — which it has never done, because NativeWind
compiles class names statically. That wiring is deliberately NOT done here: it
is a real visual change under senior mode and wants a human looking at it.

## The size-in-`className` rule

`eslint.config.js` in this package makes a class name carrying a SIZE an error:
`text-base`, `h-12`, `px-4`, `gap-3`, `leading-tight`, `min-w-*` and friends.
Colour and layout class names are fine and encouraged.

The reason is the one above: NativeWind compiles class names statically, senior
mode swaps the token scale at runtime, and a size in a class name therefore
freezes at the default scale and silently stops honouring an accessibility
setting — with nothing in CI to notice and nothing visible in review. The rule
caught every one of `DateField`'s on its first run.
