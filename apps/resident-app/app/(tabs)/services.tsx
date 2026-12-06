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

import { CategoryGrid, CategoryTile } from '../../src/components/requests/CategoryGrid';
import { ServiceCard, type ServiceRequestSummary } from '../../src/components/services/ServiceCard';
import { api } from '../../src/lib/api';
import { SERVICE_CATEGORIES, isServiceActive } from '../../src/utils/service-request';

/**
 * Services tab: book help at home (a plumber, an electrician…), and follow
 * the requests still open. Finished ones are in the history.
 */
export default function ServicesScreen() {
  const query = useQuery<ServiceRequestSummary[]>({
    // ['my-service-requests'] is what the service-request:updated socket
    // event invalidates.
    queryKey: ['my-service-requests'],
    queryFn: () => api.get<ServiceRequestSummary[]>('/service-requests/my'),
  });
  const all = Array.isArray(query.data) ? query.data : [];
  const active = all.filter((r) => isServiceActive(r.status));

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
          icon="construct-outline"
          title="No active requests"
          body="Choose a service above, and the society will send someone."
        />
      </Card>
    );
  } else {
    requests = active.map((r) => <ServiceCard key={r.id} request={r} />);
  }

  return (
    <Screen
      header={
        <ScreenHeader
          variant="large"
          title="Services"
          subtitle="Book a plumber, an electrician or other help at home."
          actions={
            <IconButton
              icon="time-outline"
              accessibilityLabel="Service history"
              onPress={() => router.push('/services/history')}
            />
          }
        />
      }
      onRefresh={() => void query.refetch()}
      refreshing={query.isRefetching}
    >
      <Text variant="title3">What do you need?</Text>
      <CategoryGrid>
        {SERVICE_CATEGORIES.map((c) => (
          <CategoryTile
            key={c.value}
            category={c}
            onPress={() =>
              router.push({ pathname: '/services/new', params: { category: c.value } })
            }
          />
        ))}
      </CategoryGrid>
      <Text variant="title3">Active requests</Text>
      {requests}
    </Screen>
  );
}
