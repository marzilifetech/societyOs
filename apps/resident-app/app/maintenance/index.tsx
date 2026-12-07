import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { radiusRoles } from '@marzi/tokens/native';
import { formatINR } from '@marzi/ui-core';
import {
  Banner,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Screen,
  ScreenHeader,
  Skeleton,
  Text,
} from '@marzi/ui-native';

import { BillCard } from '../../src/components/maintenance/BillCard';
import { api } from '../../src/lib/api';
import { billDate, duesSummary, type ResidentBill } from '../../src/utils/maintenance';

const back = () => (router.canGoBack() ? router.back() : router.replace('/'));

/**
 * Maintenance (Home → Maintenance): what is owed, where to pay it, and the
 * last few payments. Bills are paid at the society office — the app has no
 * payment gateway — so this says so plainly instead of offering a Pay button.
 */
export default function MaintenanceScreen() {
  const query = useQuery<ResidentBill[]>({
    queryKey: ['maintenance-bills'],
    queryFn: () => api.get<ResidentBill[]>('/maintenance/bills'),
  });

  const header = (
    <ScreenHeader variant="large" title="Maintenance" subtitle="Your society dues" onBack={back} />
  );

  if (query.isPending) {
    return (
      <Screen header={header}>
        <Skeleton height={176} radius={radiusRoles.card} />
        <Skeleton height={96} radius={radiusRoles.card} />
      </Screen>
    );
  }
  if (query.isError && !query.data) {
    return (
      <Screen header={header}>
        <ErrorState onRetry={() => void query.refetch()} />
      </Screen>
    );
  }

  const { due, totalDue, hasOverdue, firstDueDate, recentPaid } = duesSummary(query.data);
  const dueOn = firstDueDate ? billDate(firstDueDate) : '';

  return (
    <Screen
      header={header}
      onRefresh={() => void query.refetch()}
      refreshing={query.isRefetching}
      footer={
        <Button
          tone="outline"
          size="lg"
          fullWidth
          icon="document-text-outline"
          onPress={() => router.push('/maintenance/bills')}
        >
          See all bills
        </Button>
      }
    >
      {hasOverdue ? (
        <Banner
          tone="danger"
          title="A bill is overdue"
          body="Late fees may apply. Please pay at the society office as soon as possible."
        />
      ) : null}

      {due.length > 0 ? (
        <Card>
          <View style={styles.gap}>
            <Text variant="label" tone="muted">
              Total outstanding
            </Text>
            <Text variant="display" tone={hasOverdue ? 'destructive' : 'default'}>
              {formatINR(totalDue)}
            </Text>
            {dueOn ? (
              <Text variant="body" tone={hasOverdue ? 'destructive' : 'muted'}>
                Due {dueOn}
              </Text>
            ) : null}
          </View>
        </Card>
      ) : (
        <Card padding="none">
          <EmptyState
            icon="checkmark-circle-outline"
            title="No dues right now"
            body={
              recentPaid.length > 0
                ? 'You are all paid up. New bills will show here as soon as they are raised.'
                : 'When your society raises a maintenance bill, it will appear here.'
            }
          />
        </Card>
      )}

      {due.length > 0 ? (
        <Banner
          tone="info"
          title="Please pay at the society office."
          body="Your bill is marked paid here once the office records it."
        />
      ) : null}

      {recentPaid.length > 0 ? (
        <>
          <Text variant="title3">Recent payments</Text>
          {recentPaid.map((bill) => (
            <BillCard key={bill.id} bill={bill} showDue={false} />
          ))}
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 4 },
});
