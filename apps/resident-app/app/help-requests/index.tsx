import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';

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
} from '@marzi/ui-native';

import {
  RequestCard,
  type ConciergeRequestSummary,
} from '../../src/components/concierge/RequestCard';
import { CategoryGrid, CategoryTile } from '../../src/components/requests/CategoryGrid';
import { api } from '../../src/lib/api';
import { HELP_CATEGORIES, isConciergeActive } from '../../src/utils/concierge';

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
      <CategoryGrid>
        {HELP_CATEGORIES.map((c) => (
          <CategoryTile
            key={c.value}
            category={c}
            onPress={() =>
              router.push({ pathname: '/help-requests/new', params: { category: c.value } })
            }
          />
        ))}
      </CategoryGrid>
      <Text variant="title3">Active requests</Text>
      {requests}
    </Screen>
  );
}
