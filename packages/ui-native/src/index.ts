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
 *   ✅ AppUpdateBanner   20 changed lines: 16 of comment, 4 colour values.
 *                        Shared behind a `palette` prop so neither app's
 *                        pixels move — see the note in that file.
 *   ⏸  Skeleton          the merge changes pixels in BOTH apps, so it is
 *                        documented and NOT adopted. See the README.
 *   ✅ NetworkBanner     as OfflineBanner. The apps disagreed on
 *                        `isConnected === null`; unknown now counts as online
 *                        in both (the plan's product default).
 *   ✅ app shell         ErrorBoundary, AppUpdateGate, BootScreen (apps adopt
 *                        them at app wiring, with the snapshot protocol)
 *   ⏳ EmptyState + StatusChip
 *   ✅ Text, Button, Card (DS v2: Bricolage, website pill/card, both scales)
 *   ⏳ DateField          a real behavioural divergence, not styling
 */

export { Tappable, type TappableProps } from './Tappable';
export {
  TokensProvider,
  useDesignSystem,
  useTokens,
  type DesignSystem,
  type SchemeName,
  type ScriptName,
  type TokenScale,
  type TokenScaleName,
} from './useTokens';
export { Text, type TextProps } from './Text';
export { Button, type ButtonProps } from './Button';
export { Card } from './Card';
export { Heading } from './Heading';
export { IconButton } from './IconButton';
export { TextLink } from './TextLink';
export { Section } from './Section';
export { Badge, StatusChip } from './Badge';
export { ListRow } from './ListRow';
export { AsyncState } from './AsyncState';
export { Banner } from './Banner';
export { OfflineBanner } from './OfflineBanner';
export { NotificationSelfTest } from './NotificationSelfTest';
export { EmptyState } from './EmptyState';
export { ErrorState } from './ErrorState';
export { Skeleton } from './Skeleton';
export { useReducedMotion } from './useReducedMotion';
export { TextField } from './TextField';
export { SegmentedControl } from './SegmentedControl';
export { MediaCard } from './MediaCard';
export { ConfirmDialog } from './ConfirmDialog';
export { Hero, HERO_OVERLAP } from './Hero';
export { ScreenHeader } from './ScreenHeader';
export { Screen, type ScreenProps } from './Screen';
export { useKeyboardHeight } from './useKeyboardHeight';
export { ChipGroup } from './ChipGroup';
export { SwitchRow } from './SwitchRow';
export { OtpField, focusWithKeyboard } from './OtpField';
export { BottomSheet } from './BottomSheet';
export { ToastHost, useToast } from './Toast';
export { Stack, Inline, Divider } from './Stack';
export { ErrorBoundary } from './ErrorBoundary';
export { AppUpdateGate } from './AppUpdateGate';
export { BootScreen, SPINNER_DELAY_MS, REASSURE_DELAY_MS } from './BootScreen';
export { FullScreenMessage, type FullScreenMessageProps } from './FullScreenMessage';
export {
  DateField,
  DEFAULT_SURFACE_CLASSNAME,
  type DateFieldMode,
  type DateFieldProps,
} from './DateField';
export {
  AppUpdateBanner,
  DEFAULT_BANNER_PALETTE,
  type AppUpdateBannerProps,
  type BannerPalette,
} from './AppUpdateBanner';
