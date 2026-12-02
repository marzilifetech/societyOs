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
// apps/staff-app/src/components/ui/Tappable.tsx
export { Tappable, type TappableProps } from '@marzi/ui-native';
```

Every import in the app keeps working, the diff is one file per component per
app, and reverting is a one-line revert. This is already the house pattern —
`apps/resident-app/src/theme/tokens.ts` has been a one-line re-export of
`@societyos/theme` for months.

The committed snapshot suites are what make it safe: a swap that keeps them
byte-identical has demonstrably changed nothing a user can see.

## Status

| Component                        | State                    | Note                                                                                                                           |
| -------------------------------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| `Tappable`                       | **adopted by both apps** | The two copies differed by 16 lines, all comment text. All 72 snapshots byte-identical after the swap.                         |
| `AppUpdateBanner`                | **adopted by both apps** | 20 changed lines: 16 of comment and 4 colour values. Shared behind a `palette` prop so neither app's pixels moved — see below. |
| `Skeleton`                       | written, **not adopted** | The merge changes pixels in both apps — see below.                                                                             |
| `NetworkBanner`                  | **not extracted**        | A real behavioural divergence, not styling — see below.                                                                        |
| `ErrorBoundary`, `AppUpdateGate` | pending                  | 86 and 47 changed lines; genuinely different, not drift.                                                                       |
| `EmptyState`, `StatusChip`       | pending                  | The `status → tone` half already landed in `ui-core`.                                                                          |
| `Button`, `Card`                 | pending                  | Triplicated; highest value, highest care.                                                                                      |
| `DateField`                      | pending                  | A real behavioural divergence, not styling.                                                                                    |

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

### Why `NetworkBanner` is not extracted at all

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
true. But picking the semantics is a product decision, so neither app was
changed. Instead the divergence is now **asserted in both directions** — a new
`NetworkBanner.test.tsx` in staff-app (which had none at all) pins
`null → quiet`, and resident-app's existing suite gained a characterisation test
pinning `null → banner`, labelled as current behaviour rather than endorsed.

The two also differ in copy ("No internet" vs "No internet connection") and
invert their colour treatment entirely — staff uses a dark amber ground with
light text, resident a light amber ground with dark text. That is three
decisions, not one extraction.
