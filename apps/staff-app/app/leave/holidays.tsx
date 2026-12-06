import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { radiusRoles } from '@marzi/tokens/native';
import {
  Badge,
  Card,
  EmptyState,
  SegmentedControl,
  Skeleton,
  SwitchRow,
  Text,
  useDesignSystem,
} from '@marzi/ui-native';

import { ErrorCard } from '../../src/components/ErrorCard';
import { AppHeader } from '../../src/components/ui/AppHeader';
import { api } from '../../src/lib/api';

type Holiday = {
  id: string;
  date: string;
  name: string;
  isOptional?: boolean;
};

const CURRENT_YEAR = new Date().getFullYear();
const YEARS = [CURRENT_YEAR - 1, CURRENT_YEAR, CURRENT_YEAR + 1].map((y) => ({
  value: String(y),
  label: String(y),
}));

function isSameDay(a: Date, b: Date) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

/**
 * The society's holiday calendar. A failed load used to be caught and turned
 * into an empty list, so a network error read as "no holidays this year".
 */
export default function HolidaysScreen() {
  const ds = useDesignSystem();
  const [year, setYear] = useState(String(CURRENT_YEAR));
  const [showOptional, setShowOptional] = useState(true);

  const { data, isLoading, isError, error, refetch, isRefetching } = useQuery({
    queryKey: ['holidays', year],
    queryFn: () => api.get<Holiday[]>(`/staff/holidays?year=${year}`),
  });

  const months = useMemo(() => {
    const list = (Array.isArray(data) ? data : [])
      .filter((h) => showOptional || !h.isOptional)
      .sort((a, b) => a.date.localeCompare(b.date));
    const grouped = new Map<string, Holiday[]>();
    for (const h of list) {
      const key = new Date(h.date).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
      grouped.set(key, [...(grouped.get(key) ?? []), h]);
    }
    return [...grouped.entries()];
  }, [data, showOptional]);

  let body;
  if (isLoading) {
    body = (
      <View style={styles.gap}>
        <Skeleton height={72} radius={radiusRoles.card} />
        <Skeleton height={72} radius={radiusRoles.card} />
      </View>
    );
  } else if (isError) {
    body = (
      <ErrorCard
        message="The holiday calendar couldn’t be loaded."
        detail={error instanceof Error ? error.message : undefined}
        onRetry={() => void refetch()}
      />
    );
  } else if (months.length === 0) {
    body = (
      <Card padding="none">
        <EmptyState icon="calendar-outline" title={`No holidays listed for ${year}`} />
      </Card>
    );
  } else {
    body = months.map(([month, items]) => (
      <View key={month} style={styles.gap}>
        <Text variant="overline" tone="muted" accessibilityRole="header">
          {month}
        </Text>
        {items.map((h) => (
          <HolidayRow key={h.id} holiday={h} />
        ))}
      </View>
    ));
  }

  return (
    <SafeAreaView
      testID="staff-holidays"
      edges={['top']}
      style={[styles.fill, { backgroundColor: ds.colors.background }]}
    >
      <AppHeader title="Holidays" subtitle="Society holiday calendar" />
      <ScrollView
        contentContainerStyle={[styles.content, { padding: ds.sizes.screenPadding }]}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={() => void refetch()}
            tintColor={ds.colors['primary-ink']}
            colors={[ds.colors['primary-ink']]}
          />
        }
      >
        <SegmentedControl<string>
          accessibilityLabel="Year"
          options={YEARS}
          value={year}
          onChange={setYear}
        />
        <Card padding="none">
          <SwitchRow
            label="Show optional holidays"
            description="Days you may choose to take off"
            value={showOptional}
            onValueChange={setShowOptional}
          />
        </Card>
        {body}
      </ScrollView>
    </SafeAreaView>
  );
}

function HolidayRow({ holiday }: { holiday: Holiday }) {
  const ds = useDesignSystem();
  const d = new Date(holiday.date);
  const today = isSameDay(d, new Date());
  const weekday = d.toLocaleDateString('en-IN', { weekday: 'long' });
  return (
    <Card variant={today ? 'tinted' : 'elevated'} tint="info">
      <View style={styles.row}>
        <View style={[styles.date, { backgroundColor: ds.tones.info.surface }]}>
          <Text variant="title3" style={{ color: ds.tones.info.ink }}>
            {d.getDate()}
          </Text>
          <Text variant="caption" weight={700} style={{ color: ds.tones.info.ink }}>
            {d.toLocaleDateString('en-IN', { month: 'short' })}
          </Text>
        </View>
        <View style={styles.flex1}>
          <Text variant="bodyStrong">{holiday.name}</Text>
          <Text variant="caption" tone="muted">
            {today ? `${weekday} · Today` : weekday}
          </Text>
        </View>
        {holiday.isOptional ? <Badge tone="warning">Optional</Badge> : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  flex1: { flex: 1 },
  gap: { gap: 12 },
  content: { gap: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  date: {
    width: 56,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: radiusRoles.control,
  },
});
