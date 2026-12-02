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

| Component                  | State                    | Note                                                                                               |
| -------------------------- | ------------------------ | -------------------------------------------------------------------------------------------------- |
| `Tappable`                 | **adopted by both apps** | The two copies differed by 16 lines, all comment text. 47 snapshots byte-identical after the swap. |
| `Skeleton`                 | written, **not adopted** | The merge changes pixels in both apps — see below.                                                 |
| app-shell banners          | pending                  | `AppUpdateBanner`, `NetworkBanner`, `ErrorBoundary`, `AppUpdateGate`                               |
| `EmptyState`, `StatusChip` | pending                  | The `status → tone` half already landed in `ui-core`.                                              |
| `Button`, `Card`           | pending                  | Triplicated; highest value, highest care.                                                          |
| `DateField`                | pending                  | A real behavioural divergence, not styling.                                                        |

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
