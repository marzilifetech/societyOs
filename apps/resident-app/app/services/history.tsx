import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';

import { radiusRoles } from '@marzi/tokens/native';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Screen,
  ScreenHeader,
  SegmentedControl,
  Skeleton,
} from '@marzi/ui-native';

import { ServiceCard, type ServiceRequestSummary } from '../../src/components/services/ServiceCard';
import { useRefreshOnFocus } from '../../src/hooks/useRefreshOnFocus';
import { api } from '../../src/lib/api';
import { isServiceActive } from '../../src/utils/service-request';

type Tab = 'all' | 'active' | 'past';

const TABS: { value: Tab; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'active', label: 'Active' },
  { value: 'past', label: 'Past' },
];

const EMPTY_TAB: Record<Exclude<Tab, 'all'>, string> = {
  active: 'No active requests',
  past: 'No past requests',
};

const back = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/services'));

/**
 * Services → Service history: every request, open or finished, each opening
 * its tracker. All / Active / Past narrow the list; booking again is the one
 * action at the foot of the screen.
 */
export default function ServiceHistoryScreen() {
  const [tab, setTab] = useState<Tab>('all');
  const query = useQuery<ServiceRequestSummary[]>({
    queryKey: ['my-service-requests'],
    queryFn: () => api.get<ServiceRequestSummary[]>('/service-requests/my'),
  });
  // Staff move jobs on while the resident is elsewhere; show it on return.
  useRefreshOnFocus(query.refetch);
  const all = Array.isArray(query.data) ? query.data : [];
  const shown =
    tab === 'all' ? all : all.filter((r) => isServiceActive(r.status) === (tab === 'active'));

  let body;
  if (query.isPending) {
    body = (
      <>
        <Skeleton height={112} radius={radiusRoles.card} />
        <Skeleton height={112} radius={radiusRoles.card} />
        <Skeleton height={112} radius={radiusRoles.card} />
      </>
    );
  } else if (query.isError && !query.data) {
    // A failed load must never read as "no requests yet".
    body = <ErrorState onRetry={() => void query.refetch()} />;
  } else if (all.length === 0) {
    body = (
      <Card padding="none">
        <EmptyState
          icon="construct-outline"
          title="No requests yet"
          body="When you book a service, it appears here with what happened to it."
        />
      </Card>
    );
  } else if (shown.length === 0) {
    body = (
      <Card padding="none">
        <EmptyState icon="construct-outline" title={EMPTY_TAB[tab as Exclude<Tab, 'all'>]} />
      </Card>
    );
  } else {
    body = shown.map((r) => <ServiceCard key={r.id} request={r} />);
  }

  return (
    <Screen
      header={<ScreenHeader variant="compact" title="Service history" onBack={back} />}
      footer={
        <Button size="lg" fullWidth icon="add" onPress={() => router.push('/services/new')}>
          Book a service
        </Button>
      }
      onRefresh={() => void query.refetch()}
      refreshing={query.isRefetching}
    >
      {all.length > 0 ? (
        <SegmentedControl<Tab>
          accessibilityLabel="Show"
          options={TABS}
          value={tab}
          onChange={setTab}
        />
      ) : null}
      {body}
    </Screen>
  );
}
