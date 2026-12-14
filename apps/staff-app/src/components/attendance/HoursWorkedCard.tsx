import { useQueries } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { radiusRoles } from '@marzi/tokens/native';
import { Card, Skeleton, Text, useDesignSystem } from '@marzi/ui-native';

import {
  formatHours,
  hoursWorked,
  monthsCovering,
  type AttendanceRecord,
  type HoursRange,
} from '../../lib/attendance-hours';
import { getUnwrappedArray } from '../../lib/unwrapped-get';
import { ErrorCard } from '../ErrorCard';

const FIGURES: { range: HoursRange; labelKey: string; testID: string }[] = [
  { range: 'day', labelKey: 'duty.hoursToday', testID: 'hours-today' },
  { range: 'week', labelKey: 'duty.hoursThisWeek', testID: 'hours-week' },
  { range: 'month', labelKey: 'duty.hoursThisMonth', testID: 'hours-month' },
];

/**
 * Hours worked today, this week (Monday–Sunday) and this month, India time
 * (BRD §4.1). Reads the same month queries as the calendar, plus last month
 * when this week began in it. Days with a check-in and no check-out are not
 * counted, and the card says how many.
 */
export function HoursWorkedCard({ now = new Date() }: { now?: Date }) {
  const { t } = useTranslation();
  const ds = useDesignSystem();
  const months = monthsCovering(now);

  const results = useQueries({
    queries: months.map(({ month, year }) => ({
      queryKey: ['attendance-history', month, year],
      queryFn: () =>
        getUnwrappedArray<AttendanceRecord>(`/staff/attendance?month=${month}&year=${year}`),
    })),
  });

  if (results.some((r) => r.isLoading)) {
    return (
      <View testID="hours-loading">
        <Skeleton height={112} radius={radiusRoles.card} />
      </View>
    );
  }
  if (results.some((r) => r.isError)) {
    return (
      <ErrorCard
        message={t('duty.couldNotLoadHours')}
        onRetry={() => results.forEach((r) => void r.refetch())}
      />
    );
  }

  const records = results.flatMap((r) => (Array.isArray(r.data) ? r.data : []));
  const missing = hoursWorked(records, 'month', now).missingCheckOuts;

  return (
    <Card>
      <View style={styles.gap}>
        <Text variant="overline" tone="muted">
          {t('duty.hoursWorked')}
        </Text>
        <View style={styles.row}>
          {FIGURES.map((f) => {
            const value = formatHours(hoursWorked(records, f.range, now).minutes);
            const label = t(f.labelKey);
            return (
              <View
                key={f.range}
                testID={f.testID}
                style={[styles.figure, { backgroundColor: ds.colors['band-subtle'] }]}
                accessible
                accessibilityLabel={`${label}: ${value}`}
              >
                <Text variant="caption" tone="muted">
                  {label}
                </Text>
                <Text variant="headline" style={styles.number}>
                  {value}
                </Text>
              </View>
            );
          })}
        </View>
        {missing > 0 ? (
          <Text variant="caption" tone="muted">
            {t('duty.hoursMissingCheckOut', { count: missing })}
          </Text>
        ) : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 12 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  figure: { flexGrow: 1, flexBasis: 96, borderRadius: radiusRoles.control, padding: 12, gap: 2 },
  number: { fontVariant: ['tabular-nums'] },
});
