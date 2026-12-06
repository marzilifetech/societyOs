import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { radiusRoles } from '@marzi/tokens/native';
import type { StatusTone } from '@marzi/ui-core';
import {
  Button,
  Card,
  ChipGroup,
  EmptyState,
  Skeleton,
  StatusChip,
  Text,
  TextLink,
  useDesignSystem,
} from '@marzi/ui-native';

import { ErrorCard } from '../../src/components/ErrorCard';
import { AppHeader } from '../../src/components/ui/AppHeader';
import i18nInstance from '../../src/lib/i18n';
import {
  LEAVE_TYPES,
  type LeaveBalance,
  type LeaveRecord,
  fetchLeaveBalance,
  fetchMyLeaves,
  leaveDays,
  remainingOf,
} from '../../src/lib/leave';

type Filter = 'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED';

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'ALL', label: 'All' },
  { value: 'PENDING', label: 'Pending' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'REJECTED', label: 'Rejected' },
];

const STATUS: Record<string, { tone: StatusTone; label: string }> = {
  PENDING: { tone: 'warning', label: 'Pending' },
  APPROVED: { tone: 'success', label: 'Approved' },
  REJECTED: { tone: 'danger', label: 'Rejected' },
};

const TYPE_LABELS: Record<string, string> = {
  CASUAL: 'Casual',
  SICK: 'Sick',
  MEDICAL: 'Medical',
  EARNED: 'Earned',
  PRIVILEGE: 'Privilege',
  EMERGENCY: 'Emergency',
};

const shortDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

/**
 * Leave requests and what is left of each type. The balance used to live on
 * its own screen that nothing linked to, with a year picker the API never
 * honoured (every year showed this year's numbers); it is here now, where a
 * guard looks before asking for a day off.
 */
export default function LeaveHistoryScreen() {
  const { t } = useTranslation(undefined, { i18n: i18nInstance });
  const ds = useDesignSystem();
  const [filter, setFilter] = useState<Filter>('ALL');

  const leaves = useQuery({ queryKey: ['leave-history'], queryFn: fetchMyLeaves });
  const balance = useQuery({ queryKey: ['leave-balance'], queryFn: fetchLeaveBalance });

  const all = leaves.data ?? [];
  const shown = filter === 'ALL' ? all : all.filter((l) => l.status === filter);

  let body;
  if (leaves.isLoading) {
    body = (
      <View style={[styles.gap, { padding: ds.sizes.screenPadding }]}>
        <Skeleton height={96} radius={radiusRoles.card} />
        <Skeleton height={88} radius={radiusRoles.card} />
        <Skeleton height={88} radius={radiusRoles.card} />
      </View>
    );
  } else if (leaves.isError) {
    body = (
      <ErrorCard
        message="Your leave couldn’t be loaded."
        detail={leaves.error instanceof Error ? leaves.error.message : undefined}
        onRetry={() => void leaves.refetch()}
      />
    );
  } else {
    body = (
      <FlatList
        data={shown}
        keyExtractor={(l) => l.id}
        initialNumToRender={10}
        maxToRenderPerBatch={10}
        windowSize={7}
        contentContainerStyle={[styles.list, { padding: ds.sizes.screenPadding }]}
        refreshControl={
          <RefreshControl
            refreshing={leaves.isRefetching}
            onRefresh={() => {
              void leaves.refetch();
              void balance.refetch();
            }}
            tintColor={ds.colors['primary-ink']}
            colors={[ds.colors['primary-ink']]}
          />
        }
        ListHeaderComponent={
          <View style={styles.gap}>
            {balance.data ? <BalanceCard balance={balance.data} /> : null}
            <TextLink chevron onPress={() => router.push('/leave/holidays')}>
              Holiday calendar
            </TextLink>
            {all.length > 0 ? (
              <ChipGroup<Filter>
                accessibilityLabel="Show requests"
                options={FILTERS}
                value={[filter]}
                onChange={(next) => setFilter(next[0] ?? 'ALL')}
              />
            ) : null}
          </View>
        }
        ListEmptyComponent={
          <Card padding="none">
            {all.length === 0 ? (
              <EmptyState
                icon="calendar-outline"
                title="No leave requests yet"
                body="Requests you send show here with their answer."
              />
            ) : (
              <EmptyState
                icon="filter-outline"
                title={`No ${FILTERS.find((f) => f.value === filter)?.label.toLowerCase()} requests`}
              />
            )}
          </Card>
        }
        renderItem={({ item }) => <LeaveCard leave={item} />}
      />
    );
  }

  return (
    <SafeAreaView
      testID="staff-leave-history"
      edges={['top']}
      style={[styles.fill, { backgroundColor: ds.colors.background }]}
    >
      <AppHeader
        title={t('leave.historyTitle')}
        right={
          <Button
            tone="inverse"
            size="sm"
            icon="add"
            accessibilityLabel="Request leave"
            onPress={() => router.push('/leave/new')}
          >
            Request
          </Button>
        }
      />
      {body}
    </SafeAreaView>
  );
}

function BalanceCard({ balance }: { balance: LeaveBalance }) {
  const ds = useDesignSystem();
  return (
    <Card>
      <Text variant="overline" tone="muted">
        Leave left this year
      </Text>
      <View style={styles.balanceRow}>
        {LEAVE_TYPES.map((lt) => {
          const left = remainingOf(balance, lt.value);
          const total = balance[lt.value]?.total;
          if (left === null || total === undefined) return null;
          return (
            <View
              key={lt.value}
              style={[styles.balanceCell, { backgroundColor: ds.colors['band-subtle'] }]}
              accessible
              accessibilityLabel={`${lt.label}: ${left} of ${total} days left`}
            >
              <Text variant="title2" tone={left === 0 ? 'muted' : 'default'}>
                {left}
              </Text>
              <Text variant="caption" weight={700}>
                {lt.label}
              </Text>
              <Text variant="caption" tone="muted">
                of {total}
              </Text>
            </View>
          );
        })}
      </View>
    </Card>
  );
}

function LeaveCard({ leave }: { leave: LeaveRecord }) {
  const ds = useDesignSystem();
  const status = STATUS[leave.status] ?? STATUS.PENDING;
  const days = leaveDays(leave.startDate, leave.endDate);
  const range =
    days > 1
      ? `${shortDate(leave.startDate)} to ${shortDate(leave.endDate)}`
      : shortDate(leave.startDate);
  const rejected = leave.status === 'REJECTED';
  return (
    <Card testID={`leave-${leave.id}`}>
      <View style={styles.row}>
        <View style={styles.flex1}>
          <Text variant="bodyStrong">{TYPE_LABELS[leave.type] ?? leave.type} leave</Text>
          <Text variant="caption" tone="muted">
            {range} · {days} day{days === 1 ? '' : 's'}
          </Text>
        </View>
        <StatusChip tone={status.tone}>{status.label}</StatusChip>
      </View>
      {leave.reason ? (
        <Text variant="body" tone="muted" numberOfLines={2} style={styles.reason}>
          {leave.reason}
        </Text>
      ) : null}
      {leave.adminNote ? (
        <View
          style={[
            styles.note,
            {
              backgroundColor: rejected ? ds.tones.danger.surface : ds.colors['band-subtle'],
            },
          ]}
        >
          <Text
            variant="caption"
            weight={700}
            style={rejected ? { color: ds.tones.danger.ink } : null}
          >
            Supervisor’s note
          </Text>
          <Text variant="body">{leave.adminNote}</Text>
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  flex1: { flex: 1 },
  gap: { gap: 12 },
  list: { gap: 12, flexGrow: 1 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  reason: { marginTop: 8 },
  note: { marginTop: 12, padding: 12, borderRadius: radiusRoles.control, gap: 2 },
  balanceRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  balanceCell: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 12,
    borderRadius: radiusRoles.control,
  },
});
