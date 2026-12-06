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

import {
  ComplaintCard,
  type ComplaintSummary,
} from '../../src/components/complaints/ComplaintCard';
import { api } from '../../src/lib/api';
import { isComplaintActive } from '../../src/utils/complaint';

type Tab = 'all' | 'active' | 'past';

const TABS: { value: Tab; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'active', label: 'Active' },
  { value: 'past', label: 'Past' },
];

const EMPTY_TAB: Record<Exclude<Tab, 'all'>, string> = {
  active: 'No open complaints',
  past: 'No past complaints',
};

const back = () => (router.canGoBack() ? router.back() : router.replace('/complaints'));

/**
 * Complaints → Complaint history: every complaint, open or finished, each
 * opening its tracker. All / Active / Past narrow the list; raising a new
 * one is the one action at the foot of the screen.
 */
export default function ComplaintHistoryScreen() {
  const [tab, setTab] = useState<Tab>('all');
  const query = useQuery<ComplaintSummary[]>({
    queryKey: ['my-complaints'],
    queryFn: () => api.get<ComplaintSummary[]>('/complaints/my'),
  });
  const all = Array.isArray(query.data) ? query.data : [];
  const shown =
    tab === 'all' ? all : all.filter((c) => isComplaintActive(c.status) === (tab === 'active'));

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
    // A failed load must never read as "no complaints yet".
    body = <ErrorState onRetry={() => void query.refetch()} />;
  } else if (all.length === 0) {
    body = (
      <Card padding="none">
        <EmptyState
          icon="chatbubble-ellipses-outline"
          title="No complaints yet"
          body="When you raise a complaint, it appears here with what happened to it."
        />
      </Card>
    );
  } else if (shown.length === 0) {
    body = (
      <Card padding="none">
        <EmptyState
          icon="chatbubble-ellipses-outline"
          title={EMPTY_TAB[tab as Exclude<Tab, 'all'>]}
        />
      </Card>
    );
  } else {
    body = shown.map((c) => <ComplaintCard key={c.id} complaint={c} />);
  }

  return (
    <Screen
      header={<ScreenHeader variant="compact" title="Complaint history" onBack={back} />}
      footer={
        <Button size="lg" fullWidth icon="add" onPress={() => router.push('/complaints/new')}>
          Raise a complaint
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
