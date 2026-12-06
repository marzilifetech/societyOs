import { useQuery } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { radiusRoles } from '@marzi/tokens/native';
import type { StatusTone } from '@marzi/ui-core';
import {
  Card,
  EmptyState,
  SegmentedControl,
  Skeleton,
  StatusChip,
  Text,
  useDesignSystem,
} from '@marzi/ui-native';

import { ErrorCard } from '../../src/components/ErrorCard';
import { AppHeader } from '../../src/components/ui/AppHeader';
import { api } from '../../src/lib/api';

type Range = 'today' | 'week' | 'upcoming';

type Shift = {
  id: string;
  date: string;
  role?: string | null;
  startTime?: string | null;
  endTime?: string | null;
  status?: string | null;
};

const RANGES: { value: Range; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: 'week', label: 'This week' },
  { value: 'upcoming', label: 'Upcoming' },
];

const STATUS: Record<string, { tone: StatusTone; label: string }> = {
  SCHEDULED: { tone: 'info', label: 'Scheduled' },
  COMPLETED: { tone: 'success', label: 'Completed' },
  MISSED: { tone: 'danger', label: 'Missed' },
};

export default function ShiftsScreen() {
  const ds = useDesignSystem();
  const [range, setRange] = useState<Range>('today');
  const { data, isLoading, isError, error, refetch, isRefetching } = useQuery({
    queryKey: ['shifts', range],
    queryFn: () => api.get<Shift[]>(`/staff/shifts?range=${range}`),
  });
  const shifts = Array.isArray(data) ? data : [];

  let body;
  if (isLoading) {
    body = (
      <View style={[styles.gap, { padding: ds.sizes.screenPadding }]}>
        <Skeleton height={76} radius={radiusRoles.card} />
        <Skeleton height={76} radius={radiusRoles.card} />
      </View>
    );
  } else if (isError) {
    body = (
      <ErrorCard
        message="Shifts couldn’t be loaded."
        detail={error instanceof Error ? error.message : undefined}
        onRetry={() => void refetch()}
      />
    );
  } else {
    body = (
      <FlatList
        data={shifts}
        keyExtractor={(s) => s.id}
        initialNumToRender={10}
        maxToRenderPerBatch={10}
        windowSize={7}
        contentContainerStyle={[styles.list, { padding: ds.sizes.screenPadding }]}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={() => void refetch()}
            tintColor={ds.colors['primary-ink']}
            colors={[ds.colors['primary-ink']]}
          />
        }
        ListEmptyComponent={
          <Card padding="none">
            <EmptyState
              icon="calendar-outline"
              title="No shifts in this range"
              body="Your supervisor’s roster will show here."
            />
          </Card>
        }
        renderItem={({ item }) => <ShiftCard shift={item} />}
      />
    );
  }

  return (
    <SafeAreaView
      testID="staff-shifts"
      edges={['top']}
      style={[styles.fill, { backgroundColor: ds.colors.background }]}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <AppHeader title="My shifts" />
      <View style={{ paddingHorizontal: ds.sizes.screenPadding, paddingTop: ds.sizes.sectionGap }}>
        <SegmentedControl<Range>
          accessibilityLabel="Shifts to show"
          options={RANGES}
          value={range}
          onChange={setRange}
        />
      </View>
      {body}
    </SafeAreaView>
  );
}

function ShiftCard({ shift }: { shift: Shift }) {
  const ds = useDesignSystem();
  const status = STATUS[shift.status ?? ''] ?? STATUS.SCHEDULED;
  const date = new Date(shift.date);
  const { info } = ds.tones;
  return (
    <Card>
      <View style={styles.row}>
        <View
          style={[styles.date, { backgroundColor: info.surface }]}
          accessible
          accessibilityLabel={date.toLocaleDateString('en-IN', {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
          })}
        >
          <Text variant="caption" weight={700} style={{ color: info.ink }}>
            {date.toLocaleDateString('en-IN', { weekday: 'short' })}
          </Text>
          <Text variant="title3" style={{ color: info.ink }}>
            {date.getDate()}
          </Text>
        </View>
        <View style={styles.flex1}>
          <Text variant="bodyStrong">{shift.role ?? 'Shift'}</Text>
          <Text variant="caption" tone="muted">
            {shift.startTime ?? '--'} to {shift.endTime ?? '--'}
          </Text>
        </View>
        <StatusChip tone={status.tone}>{status.label}</StatusChip>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  flex1: { flex: 1 },
  gap: { gap: 12 },
  list: { gap: 12, flexGrow: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  date: {
    width: 56,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: radiusRoles.control,
  },
});
