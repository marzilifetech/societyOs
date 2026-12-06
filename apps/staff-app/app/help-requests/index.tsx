import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { router, Stack } from 'expo-router';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { radiusRoles } from '@marzi/tokens/native';
import type { StatusTone } from '@marzi/ui-core';
import { Card, EmptyState, Skeleton, StatusChip, Text, useDesignSystem } from '@marzi/ui-native';

import { flatLabel } from '@societyos/api-client';

import { ErrorCard } from '../../src/components/ErrorCard';
import { AppHeader } from '../../src/components/ui/AppHeader';
import {
  HELP_REQUESTS_KEY,
  HELP_TYPE_ICONS,
  fetchHelpRequests,
  helpTypeLabel,
  isMineActive,
  isUnclaimed,
  type HelpRequestRow,
} from '../../src/lib/help-requests';
import i18nInstance from '../../src/lib/i18n';

export default function HelpRequestsScreen() {
  const { t } = useTranslation(undefined, { i18n: i18nInstance });
  const ds = useDesignSystem();
  const { data, isLoading, isError, error, refetch, isRefetching } = useQuery({
    queryKey: HELP_REQUESTS_KEY,
    queryFn: fetchHelpRequests,
    refetchInterval: 60_000,
  });

  const groups = useMemo(() => {
    const list = data ?? [];
    return {
      waiting: list.filter(isUnclaimed),
      mine: list.filter(isMineActive),
      done: list.filter((r) => r.status === 'COMPLETED'),
    };
  }, [data]);

  let body;
  if (isLoading) {
    body = (
      <View style={[styles.gap, { padding: ds.sizes.screenPadding }]}>
        <Skeleton height={88} radius={radiusRoles.card} />
        <Skeleton height={88} radius={radiusRoles.card} />
      </View>
    );
  } else if (isError) {
    body = (
      <ErrorCard
        message="Help requests couldn’t be loaded."
        detail={error instanceof Error ? error.message : undefined}
        onRetry={() => void refetch()}
      />
    );
  } else {
    body = (
      <ScrollView
        style={styles.fill}
        contentContainerStyle={{ padding: ds.sizes.screenPadding, gap: ds.sizes.sectionGap }}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={() => void refetch()}
            tintColor={ds.colors['primary-ink']}
            colors={[ds.colors['primary-ink']]}
          />
        }
      >
        <Section title="Waiting for someone" items={groups.waiting} />
        <Section title="Yours" items={groups.mine} />
        <Section title="Done" items={groups.done} />
        {(data ?? []).length === 0 ? (
          <Card padding="none">
            <EmptyState
              icon="hand-left-outline"
              title="No help requests right now"
              body="You’ll get a notification when a resident needs a hand."
            />
          </Card>
        ) : null}
      </ScrollView>
    );
  }

  return (
    <SafeAreaView
      testID="staff-help-requests"
      edges={['top']}
      style={[styles.fill, { backgroundColor: ds.colors.background }]}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <AppHeader title={t('helpRequests.title')} />
      {body}
    </SafeAreaView>
  );
}

function Section({ title, items }: { title: string; items: HelpRequestRow[] }) {
  if (items.length === 0) return null;
  return (
    <View style={styles.gapTight}>
      <Text variant="overline" tone="muted" accessibilityRole="header">
        {title} ({items.length})
      </Text>
      {items.map((r) => (
        <HelpRequestCard key={r.id} request={r} />
      ))}
    </View>
  );
}

function stateOf(r: HelpRequestRow): { tone: StatusTone; label: string } {
  if (isUnclaimed(r)) return { tone: 'warning', label: 'New' };
  if (r.status === 'IN_PROGRESS') return { tone: 'progress', label: 'In progress' };
  if (r.status === 'COMPLETED') return { tone: 'success', label: 'Done' };
  return { tone: 'info', label: 'Yours' };
}

function HelpRequestCard({ request: r }: { request: HelpRequestRow }) {
  const ds = useDesignSystem();
  const flat = flatLabel(r.resident?.flat);
  const name = r.resident?.user?.name ?? 'Resident';
  const state = stateOf(r);
  return (
    <Card
      onPress={() => router.push(`/help-requests/${r.id}` as never)}
      accessibilityLabel={`${helpTypeLabel(r.type)} for ${r.resident?.user?.name ?? 'a resident'}, ${state.label}`}
    >
      <View style={styles.row}>
        <View style={[styles.icon, { backgroundColor: ds.colors.muted }]}>
          <Ionicons
            name={HELP_TYPE_ICONS[r.type] ?? 'help-buoy-outline'}
            size={20}
            color={ds.colors['primary-ink']}
          />
        </View>
        <View style={styles.flex1}>
          <Text variant="bodyStrong">{helpTypeLabel(r.type)}</Text>
          <Text variant="caption" tone="muted" numberOfLines={1}>
            {name}
            {flat ? ` · Flat ${flat}` : ''}
          </Text>
          <Text variant="caption" tone="muted">
            {new Date(r.createdAt).toLocaleString('en-IN', {
              day: 'numeric',
              month: 'short',
              hour: '2-digit',
              minute: '2-digit',
            })}
          </Text>
        </View>
        <StatusChip tone={state.tone}>{state.label}</StatusChip>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  flex1: { flex: 1 },
  gap: { gap: 12 },
  gapTight: { gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: {
    width: 44,
    height: 44,
    borderRadius: radiusRoles.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
