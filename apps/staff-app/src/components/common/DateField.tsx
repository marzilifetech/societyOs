/**
 * Strangler shim. The implementation moved to @marzi/ui-native, where it is
 * shared with resident-app.
 *
 * TWO THINGS CHANGED FOR THIS APP, BOTH FIXES:
 *
 * 1. The shared component implements the Android two-leg datetime chain this
 *    copy never had. Android has no native `datetime` picker, so passing
 *    `mode="datetime"` showed a DATE dialog and silently discarded the time.
 *    This app only ever used `mode="date"` (app/leave/new.tsx, twice), so the
 *    bug was latent rather than live — but it would have appeared the first
 *    time anyone reached for a datetime.
 *
 * 2. `dateAsYMD` is gone. The shared component ALWAYS returns the local
 *    calendar date as YYYY-MM-DD for `mode="date"`, because an ISO timestamp of
 *    local midnight is the previous day in UTC for IST. Both of this app's call
 *    sites passed `dateAsYMD`, so they get exactly what they got before — the
 *    flag was the only way to ask for correct behaviour, which is a sign it
 *    should never have been optional.
 *
 * The surface shade and glyph colour are this app's CURRENT values, passed
 * explicitly so the extraction moves no pixels.
 */
import { DateField as Shared, type DateFieldProps } from '@marzi/ui-native';

const SURFACE = 'flex-row items-center rounded-xl border border-gray-100 bg-gray-50';
const ICON = '#6B7280';

export function DateField(props: Omit<DateFieldProps, 'surfaceClassName' | 'iconColor'>) {
  return <Shared {...props} surfaceClassName={SURFACE} iconColor={ICON} />;
}
