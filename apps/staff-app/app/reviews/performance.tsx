import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import type { ComponentProps } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { radiusRoles } from '@marzi/tokens/native';
import { Card, Skeleton, Text, useDesignSystem } from '@marzi/ui-native';

import { ErrorCard } from '../../src/components/ErrorCard';
import { TrendChart } from '../../src/components/review/TrendChart';
import { AppHeader } from '../../src/components/ui/AppHeader';
import { api } from '../../src/lib/api';

/**
 * As GET /staff/performance returns it (StaffService.getMyPerformance). The
 * screen once read other fields — totalTasks, completionRate, a nested rank,
 * a plain number array — and showed "#", "of", 0 tasks, 0% and a flat line.
 */
type Performance = {
  avgRating: number;
  /** How many reviews the average is over. */
  count: number;
  trend30d: Array<{ day: string; avg: number }>;
  /** 1-based rank by average rating in the society; 0 when there is none. */
  leaderboardRank: number;
  leaderboardSize: number;
};

const TIPS: { icon: ComponentProps<typeof Ionicons>['name']; title: string; body: string }[] = [
  {
    icon: 'timer-outline',
    title: 'Respond faster',
    body: 'Accept tasks within 5 minutes to boost your rating.',
  },
  {
    icon: 'camera-outline',
    title: 'Add before and after photos',
    body: 'Photos build residents’ trust and settle disputes.',
  },
  {
    icon: 'document-text-outline',
    title: 'Leave clear notes',
    body: 'A short note on what you did gets better feedback.',
  },
];

export default function PerformanceScreen() {
  const ds = useDesignSystem();
  // A failed load used to be caught and shown as "unavailable", with no way
  // to try again. It is an error state now.
  const { data, isLoading, isError, error, refetch, isRefetching } = useQuery({
    queryKey: ['my-performance'],
    queryFn: () => api.get<Performance>('/staff/performance'),
  });

  let stats;
  if (isLoading) {
    stats = <Skeleton height={200} radius={radiusRoles.card} />;
  } else if (isError || !data) {
    stats = (
      <ErrorCard
        message="Your performance couldn’t be loaded."
        detail={error instanceof Error ? error.message : undefined}
        onRetry={() => void refetch()}
      />
    );
  } else {
    stats = (
      <>
        <View style={styles.tiles}>
          <Stat value={String(data.count ?? 0)} label="Reviews" />
          <Stat
            value={(data.avgRating ?? 0).toFixed(1)}
            label="Average rating"
            a11y={`Average rating ${(data.avgRating ?? 0).toFixed(1)} out of 5`}
          />
          {/* A ternary, not &&: a rank of 0 would render a bare 0 outside <Text>. */}
          {data.leaderboardRank > 0 ? (
            <Stat
              value={`#${data.leaderboardRank}`}
              label={`of ${data.leaderboardSize}`}
              a11y={`Rank ${data.leaderboardRank} of ${data.leaderboardSize} in your society`}
              emphasis
            />
          ) : null}
        </View>
        <Card>
          <Text variant="headline" accessibilityRole="header" style={styles.chartTitle}>
            Rating, last 30 days
          </Text>
          <TrendChart data={(data.trend30d ?? []).map((d) => d.avg)} />
        </Card>
      </>
    );
  }

  return (
    <SafeAreaView
      testID="staff-performance"
      edges={['top']}
      style={[styles.fill, { backgroundColor: ds.colors.background }]}
    >
      <AppHeader title="Performance" subtitle="Your ratings and how to raise them" />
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
        {stats}
        <Text variant="overline" tone="muted" accessibilityRole="header">
          Tips to improve
        </Text>
        {TIPS.map((t) => (
          <Card key={t.title}>
            <View style={styles.tip}>
              <View style={[styles.tipIcon, { backgroundColor: ds.tones.info.surface }]}>
                <Ionicons name={t.icon} size={22} color={ds.tones.info.ink} />
              </View>
              <View style={styles.flex1}>
                <Text variant="bodyStrong">{t.title}</Text>
                <Text variant="caption" tone="muted">
                  {t.body}
                </Text>
              </View>
            </View>
          </Card>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

function Stat({
  value,
  label,
  a11y,
  emphasis = false,
}: {
  value: string;
  label: string;
  a11y?: string;
  emphasis?: boolean;
}) {
  const ds = useDesignSystem();
  return (
    <View
      style={[
        styles.tile,
        { backgroundColor: ds.colors.card, borderColor: ds.colors['card-border'] },
      ]}
      accessible
      accessibilityLabel={a11y ?? `${value} ${label}`}
    >
      <Text variant="title2" style={emphasis ? { color: ds.colors['primary-ink'] } : undefined}>
        {value}
      </Text>
      <Text variant="caption" tone="muted">
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  flex1: { flex: 1 },
  content: { gap: 16 },
  tiles: { flexDirection: 'row', gap: 8 },
  tile: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 12,
    borderRadius: radiusRoles.card,
    borderWidth: 1,
  },
  chartTitle: { marginBottom: 12 },
  tip: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  tipIcon: {
    width: 40,
    height: 40,
    borderRadius: radiusRoles.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
