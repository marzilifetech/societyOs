/**
 * Strangler shim. The implementation moved to @marzi/ui-native, where it is
 * shared with staff-app — which had reimplemented it WITHOUT the Android
 * two-leg datetime chain, so `mode="datetime"` there would have silently
 * dropped the time (Android has no native datetime picker).
 *
 * The surface shade and glyph colour are this app's CURRENT values, passed
 * explicitly so the extraction moves no pixels. Deleting them adopts the shared
 * defaults and is a reviewable change of its own.
 *
 * Sizes now come from `useTokens()` inside the shared component. At the default
 * scale they are the same numbers the Tailwind classes carried, so nothing
 * changes today — and wrapping this app's tree in `<TokensProvider scale=…>`
 * makes the field grow with senior mode, which it has never done. That wiring
 * is deliberately left out: it is a real visual change under senior mode and
 * wants a human looking at it.
 */
import { DateField as Shared, type DateFieldProps } from '@marzi/ui-native';

const SURFACE = 'flex-row items-center rounded-xl border border-gray-200 bg-gray-100';
const ICON = '#6B7280';

export function DateField(props: Omit<DateFieldProps, 'surfaceClassName' | 'iconColor'>) {
  return <Shared {...props} surfaceClassName={SURFACE} iconColor={ICON} />;
}
