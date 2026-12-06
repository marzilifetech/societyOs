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
  ComplaintCard,
  type ComplaintSummary,
} from '../../src/components/complaints/ComplaintCard';
import { CategoryGrid, CategoryTile } from '../../src/components/requests/CategoryGrid';
import { api } from '../../src/lib/api';
import { COMPLAINT_CATEGORIES, isComplaintActive } from '../../src/utils/complaint';

const back = () => (router.canGoBack() ? router.back() : router.replace('/'));

/**
 * Complaints (Home → Complaints): choose what the complaint is about, and
 * follow the ones still open. Finished ones are in the history.
 */
export default function ComplaintsScreen() {
  const query = useQuery<ComplaintSummary[]>({
    queryKey: ['my-complaints'],
    queryFn: () => api.get<ComplaintSummary[]>('/complaints/my'),
  });
  const all = Array.isArray(query.data) ? query.data : [];
  const open = all.filter((c) => isComplaintActive(c.status));

  let complaints;
  if (query.isPending) {
    complaints = (
      <>
        <Skeleton height={112} radius={radiusRoles.card} />
        <Skeleton height={112} radius={radiusRoles.card} />
      </>
    );
  } else if (query.isError && !query.data) {
    // A failed load must never read as "no complaints".
    complaints = <ErrorState onRetry={() => void query.refetch()} />;
  } else if (open.length === 0) {
    complaints = (
      <Card padding="none">
        <EmptyState
          icon="chatbubble-ellipses-outline"
          title="No open complaints"
          body="Choose what it is about above, and the society office will look into it."
        />
      </Card>
    );
  } else {
    complaints = open.map((c) => <ComplaintCard key={c.id} complaint={c} />);
  }

  return (
    <Screen
      header={
        <ScreenHeader
          variant="large"
          title="Complaints"
          subtitle="Tell the society office about a problem, and follow what happens."
          onBack={back}
          actions={
            <IconButton
              icon="time-outline"
              accessibilityLabel="Complaint history"
              onPress={() => router.push('/complaints/history')}
            />
          }
        />
      }
      onRefresh={() => void query.refetch()}
      refreshing={query.isRefetching}
    >
      <Text variant="title3">What is it about?</Text>
      <CategoryGrid>
        {COMPLAINT_CATEGORIES.map((c) => (
          <CategoryTile
            key={c.value}
            category={c}
            onPress={() =>
              router.push({ pathname: '/complaints/new', params: { category: c.value } })
            }
          />
        ))}
      </CategoryGrid>
      <Text variant="title3">Open complaints</Text>
      {complaints}
    </Screen>
  );
}
