import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { radiusRoles } from '@marzi/tokens/native';
import { formatINR, formatWhen } from '@marzi/ui-core';
import {
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Screen,
  ScreenHeader,
  Skeleton,
  Stack,
  StatusChip,
  Text,
  useToast,
} from '@marzi/ui-native';

import {
  ORDERS_KEY,
  orderStatus,
  orderSummary,
  orderTotal,
  type PreOrder,
} from '../../src/components/canteen/orders';
import { api } from '../../src/lib/api';

const back = () => (router.canGoBack() ? router.back() : router.replace('/canteen'));
const preOrder = () => router.push('/canteen/pre-order');

/**
 * The resident's canteen pre-orders: what, for when, status and total. One
 * the canteen has not yet confirmed can be cancelled, after asking — the
 * server has always allowed it, but the app never offered it.
 */
export default function OrdersScreen() {
  const qc = useQueryClient();
  const toast = useToast();
  const [cancelling, setCancelling] = useState<PreOrder | null>(null);

  const query = useQuery({
    queryKey: ORDERS_KEY,
    queryFn: () => api.get<PreOrder[]>('/canteen/pre-orders'),
  });

  const cancel = useMutation<unknown, Error, string>({
    mutationFn: (id) => api.patch(`/canteen/pre-orders/${id}/cancel`),
    onSuccess: () => toast.show({ tone: 'success', message: 'Order cancelled.' }),
    onError: (err) =>
      toast.show({
        tone: 'danger',
        message: `Not cancelled. ${err.message || 'Please try again.'}`,
      }),
    onSettled: () => void qc.invalidateQueries({ queryKey: ORDERS_KEY }),
  });

  let body;
  if (query.isPending) {
    body = [1, 2].map((i) => <Skeleton key={i} height={140} radius={radiusRoles.card} />);
  } else if (query.isError && !query.data) {
    body = (
      <ErrorState
        body="Your pre-orders could not be loaded. Please try again."
        onRetry={() => void query.refetch()}
      />
    );
  } else if (query.data.length === 0) {
    body = (
      <EmptyState
        icon="bag-outline"
        title="No pre-orders yet"
        body="Order from the canteen menu and collect it when it suits you."
        action={{ label: 'Pre-order a meal', onPress: preOrder }}
      />
    );
  } else {
    body = query.data.map((order) => {
      const status = orderStatus(order.status);
      return (
        <Card key={order.id} testID={`order-${order.id}`}>
          <Stack gap="sm">
            <View style={styles.head}>
              <Text variant="bodyStrong" style={styles.flex1}>
                {orderSummary(order)}
              </Text>
              <StatusChip tone={status.tone}>{status.label}</StatusChip>
            </View>
            <Text variant="body" tone="muted">
              Pickup {formatWhen(new Date(order.pickupAt))}
            </Text>
            {order.notes ? (
              <Text variant="body" tone="muted">
                Note: {order.notes}
              </Text>
            ) : null}
            <View style={styles.head}>
              <Text variant="bodyStrong" style={styles.flex1}>
                Total, pay when you collect
              </Text>
              <Text variant="headline">{formatINR(orderTotal(order))}</Text>
            </View>
            {order.status === 'PENDING' ? (
              <Button
                tone="outline"
                icon="close-circle-outline"
                fullWidth
                accessibilityLabel="Cancel this order"
                disabled={cancel.isPending && cancel.variables === order.id}
                onPress={() => setCancelling(order)}
              >
                Cancel order
              </Button>
            ) : null}
          </Stack>
        </Card>
      );
    });
  }

  return (
    <Screen
      header={<ScreenHeader variant="large" title="Your pre-orders" onBack={back} />}
      footer={
        query.data && query.data.length > 0 ? (
          <Button icon="bag-handle-outline" fullWidth onPress={preOrder}>
            Pre-order a meal
          </Button>
        ) : undefined
      }
      onRefresh={() => void query.refetch()}
      refreshing={query.isRefetching}
    >
      {body}
      <ConfirmDialog
        testID="cancel-order-dialog"
        visible={!!cancelling}
        title="Cancel this order?"
        body={cancelling ? `${orderSummary(cancelling)}. The canteen will not prepare it.` : ''}
        confirmLabel="Cancel order"
        cancelLabel="Keep it"
        destructive
        onConfirm={() => {
          if (cancelling) cancel.mutate(cancelling.id);
          setCancelling(null);
        }}
        onCancel={() => setCancelling(null)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex1: { flex: 1 },
});
