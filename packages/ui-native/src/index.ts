/**
 * @marzi/ui-native — the React Native renderers.
 *
 * Sizing comes from `useTokens()` into `StyleSheet` objects, NOT from class
 * names. NativeWind 4.1 compiles class names statically and resident-app swaps
 * the entire token scale at RUNTIME when the user turns on senior mode, so a
 * class-name-sized component silently breaks an accessibility feature.
 * `className` is accepted as an optional passthrough for staff-app, which does
 * use NativeWind for layout and colour. See docs/guidelines/ARCHITECTURE.md
 * §3.3 and DESIGN-SYSTEM.md §6.
 *
 * Extraction order (docs/guidelines/… and the Phase 2 plan): cheapest and
 * safest first, measured by how far the two copies had diverged.
 *
 *   ✅ Tappable          16 changed lines, comments only, logic identical
 *   ⏸  Skeleton          see Skeleton.tsx — the merge changes pixels in BOTH
 *                        apps, so it is written and NOT yet adopted
 *   ⏳ app-shell banners  AppUpdateBanner, NetworkBanner, ErrorBoundary
 *   ⏳ EmptyState + StatusChip
 *   ⏳ Button, Card
 *   ⏳ DateField          a real behavioural divergence, not styling
 */

export { Tappable, type TappableProps } from './Tappable';
