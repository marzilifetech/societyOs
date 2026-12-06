import { useQuery } from '@tanstack/react-query';
import { router, Stack } from 'expo-router';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { radiusRoles } from '@marzi/tokens/native';
import { Card, EmptyState, Skeleton, Text, useDesignSystem } from '@marzi/ui-native';

import { flatLabel } from '@societyos/api-client';

import { ErrorCard } from '../../src/components/ErrorCard';
import { AppHeader } from '../../src/components/ui/AppHeader';
import {
  HOUSEKEEPING_KEY,
  fetchMyHousekeeping,
  housekeepingTypeLabel,
} from '../../src/lib/housekeeping';

const WHEN: Intl.DateTimeFormatOptions = {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
};

/** Housekeeping jobs an admin assigned to me. The completion screen had no way in. */
export default function HousekeepingJobsScreen() {
  const ds = useDesignSystem();
  const {
    data = [],
    isLoading,
    isError,
    error,
    refetch,
    isRefetching,
  } = useQuery({
    queryKey: HOUSEKEEPING_KEY,
    queryFn: fetchMyHousekeeping,
  });
  const open = data.filter((j) => j.status !== 'COMPLETED' && j.status !== 'CANCELLED');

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
        message="Jobs couldn’t be loaded."
        detail={error instanceof Error ? error.message : undefined}
        onRetry={() => void refetch()}
      />
    );
  } else {
    body = (
      <ScrollView
        style={styles.fill}
        contentContainerStyle={[styles.gap, { padding: ds.sizes.screenPadding }]}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={() => void refetch()}
            tintColor={ds.colors['primary-ink']}
            colors={[ds.colors['primary-ink']]}
          />
        }
      >
        {open.length === 0 ? (
          <Card padding="none">
            <EmptyState
              icon="sparkles-outline"
              title="No housekeeping jobs assigned"
              body="New jobs from the office will appear here."
            />
          </Card>
        ) : (
          open.map((job) => {
            const flat = flatLabel(job.resident?.flat) ?? job.resident?.unit?.flatNumber;
            const name = job.resident?.user?.name ?? job.resident?.name ?? 'Resident';
            const type = housekeepingTypeLabel(job.type);
            return (
              <Card
                key={job.id}
                onPress={() => router.push(`/housekeeping/${job.id}/complete` as never)}
                accessibilityLabel={`${type} for ${name}${flat ? `, flat ${flat}` : ''}. Open to complete.`}
              >
                <View style={styles.gapTight}>
                  <Text variant="bodyStrong">{type}</Text>
                  <Text variant="caption" tone="muted">
                    {name}
                    {flat ? ` · Flat ${flat}` : ''}
                  </Text>
                  <Text variant="caption" tone="muted">
                    {new Date(job.scheduledAt).toLocaleString('en-IN', WHEN)}
                  </Text>
                </View>
              </Card>
            );
          })
        )}
      </ScrollView>
    );
  }

  return (
    <SafeAreaView
      testID="staff-housekeeping"
      edges={['top']}
      style={[styles.fill, { backgroundColor: ds.colors.background }]}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <AppHeader title="Housekeeping jobs" />
      {body}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  gap: { gap: 12 },
  gapTight: { gap: 2 },
});
