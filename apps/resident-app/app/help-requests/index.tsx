import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { radiusRoles } from '@marzi/tokens/native';
import {
  Card,
  EmptyState,
  ErrorState,
  IconButton,
  Screen,
  ScreenHeader,
  Skeleton,
  Text,
  useDesignSystem,
} from '@marzi/ui-native';

import {
  RequestCard,
  type ConciergeRequestSummary,
} from '../../src/components/concierge/RequestCard';
import { api } from '../../src/lib/api';
import { HELP_CATEGORIES, isConciergeActive, type HelpCategory } from '../../src/utils/concierge';

const back = () => (router.canGoBack() ? router.back() : router.replace('/'));

/**
 * Concierge (Home → Concierge): choose what you need help with, and follow
 * the requests still open. Finished ones are in the history.
 */
export default function HelpRequestsScreen() {
  const query = useQuery<ConciergeRequestSummary[]>({
    queryKey: ['concierge-requests'],
    queryFn: () => api.get<ConciergeRequestSummary[]>('/concierge/my'),
  });
  const active = (query.data ?? []).filter((r) => isConciergeActive(r.status));

  let requests;
  if (query.isPending) {
    requests = (
      <>
        <Skeleton height={112} radius={radiusRoles.card} />
        <Skeleton height={112} radius={radiusRoles.card} />
      </>
    );
  } else if (query.isError && !query.data) {
    // A failed load must never read as "no requests".
    requests = <ErrorState onRetry={() => void query.refetch()} />;
  } else if (active.length === 0) {
    requests = (
      <Card padding="none">
        <EmptyState
          icon="help-buoy-outline"
          title="No active requests"
          body="Choose what you need above, and a staff member will come to help."
        />
      </Card>
    );
  } else {
    requests = active.map((r) => <RequestCard key={r.id} request={r} />);
  }

  return (
    <Screen
      header={
        <ScreenHeader
          variant="large"
          title="Concierge"
          subtitle="Staff help with errands and small jobs around your flat."
          onBack={back}
          actions={
            <IconButton
              icon="time-outline"
              accessibilityLabel="Request history"
              onPress={() => router.push('/help-requests/history')}
            />
          }
        />
      }
      onRefresh={() => void query.refetch()}
      refreshing={query.isRefetching}
    >
      <Text variant="title3">What do you need help with?</Text>
      <View style={styles.grid}>
        {HELP_CATEGORIES.map((c) => (
          <CategoryTile key={c.value} category={c} />
        ))}
      </View>
      <Text variant="title3">Active requests</Text>
      {requests}
    </Screen>
  );
}

function CategoryTile({ category }: { category: HelpCategory }) {
  const ds = useDesignSystem();
  return (
    <View style={styles.tile}>
      <Card
        accessibilityLabel={`${category.label}. ${category.subtitle}.`}
        onPress={() =>
          router.push({ pathname: '/help-requests/new', params: { category: category.value } })
        }
      >
        <View style={styles.tileBody}>
          <View style={[styles.icon, { backgroundColor: ds.colors['band-subtle'] }]}>
            <Ionicons name={category.icon} size={28} color={ds.colors['primary-ink']} />
          </View>
          <Text variant="bodyStrong" style={styles.centerText}>
            {category.label}
          </Text>
          <Text variant="caption" tone="muted" style={styles.centerText}>
            {category.subtitle}
          </Text>
        </View>
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 },
  tile: { width: '48%' },
  tileBody: { alignItems: 'center', gap: 6 },
  icon: {
    width: 56,
    height: 56,
    borderRadius: radiusRoles.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerText: { textAlign: 'center' },
});
