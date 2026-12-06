import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { radiusRoles } from '@marzi/tokens/native';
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
  isActive,
  LAUNDRY_KEY,
  laundryStatus,
  serviceLabel,
  whenLabel,
  type LaundryBooking,
} from '../../src/components/laundry/laundry';
import { api } from '../../src/lib/api';

const back = () => (router.canGoBack() ? router.back() : router.replace('/'));
const book = () => router.push('/laundry/book');
const PAST_SHOWN = 10;

/**
 * Laundry bookings: what is coming up or still with the laundry, then the
 * last few done. A booking can be cancelled until it is picked up — the
 * server refuses after that, so the button is not offered.
 */
export default function LaundryScreen() {
  const qc = useQueryClient();
  const toast = useToast();
  const [cancelling, setCancelling] = useState<LaundryBooking | null>(null);

  const query = useQuery({
    queryKey: LAUNDRY_KEY,
    queryFn: () => api.get<LaundryBooking[]>('/laundry/bookings/my'),
  });

  const cancel = useMutation<unknown, Error, LaundryBooking>({
    mutationFn: (b) => api.patch(`/laundry/bookings/${b.id}/cancel`, {}),
    onSuccess: (_res, b) => {
      void qc.invalidateQueries({ queryKey: LAUNDRY_KEY });
      toast.show({ tone: 'success', message: `Laundry on ${whenLabel(b)} cancelled.` });
    },
    onError: (err) =>
      toast.show({
        tone: 'danger',
        message: `Not cancelled. ${err.message || 'Please try again.'}`,
      }),
  });

  const card = (b: LaundryBooking) => {
    const status = laundryStatus(b.status);
    return (
      <Card key={b.id} padding="lg">
        <Stack gap="sm">
          <View style={styles.head}>
            <Text variant="bodyStrong" style={styles.flex1}>
              {serviceLabel(b.type)}
            </Text>
            <StatusChip tone={status.tone}>{status.label}</StatusChip>
          </View>
          <Text variant="body" tone="muted">
            {whenLabel(b)}
          </Text>
          {b.status === 'SCHEDULED' ? (
            <Button
              tone="outline"
              icon="close-circle-outline"
              fullWidth
              accessibilityLabel={`Cancel laundry on ${whenLabel(b)}`}
              loading={cancel.isPending && cancel.variables?.id === b.id}
              disabled={cancel.isPending}
              onPress={() => setCancelling(b)}
            >
              Cancel booking
            </Button>
          ) : null}
        </Stack>
      </Card>
    );
  };

  let body;
  if (query.isPending) {
    body = [1, 2].map((i) => <Skeleton key={i} height={112} radius={radiusRoles.card} />);
  } else if (query.isError && !query.data) {
    body = (
      <ErrorState
        body="Your laundry bookings could not be loaded. Please try again."
        onRetry={() => void query.refetch()}
      />
    );
  } else if (query.data.length === 0) {
    body = (
      <EmptyState
        icon="shirt-outline"
        title="No laundry booked"
        body="Book a time and the laundry will collect it from your door."
        action={{ label: 'Book laundry', onPress: book }}
      />
    );
  } else {
    const coming = query.data.filter(isActive);
    const past = query.data.filter((b) => !isActive(b)).slice(0, PAST_SHOWN);
    body = (
      <>
        {coming.length > 0 ? (
          <Stack gap="sm" testID="laundry-coming">
            <Text variant="headline" accessibilityRole="header">
              Coming up
            </Text>
            {coming.map(card)}
          </Stack>
        ) : null}
        {past.length > 0 ? (
          <Stack gap="sm" testID="laundry-past">
            <Text variant="headline" accessibilityRole="header">
              Past
            </Text>
            {past.map(card)}
          </Stack>
        ) : null}
      </>
    );
  }

  return (
    <Screen
      header={
        <ScreenHeader
          variant="large"
          title="Laundry"
          subtitle="Collected from your door, washed and brought back."
          onBack={back}
        />
      }
      footer={
        query.data && query.data.length > 0 ? (
          <Button icon="add" fullWidth onPress={book}>
            Book laundry
          </Button>
        ) : undefined
      }
      onRefresh={() => void query.refetch()}
      refreshing={query.isRefetching}
    >
      {body}
      <ConfirmDialog
        testID="cancel-laundry-dialog"
        visible={cancelling !== null}
        title="Cancel this booking?"
        body={cancelling ? `${serviceLabel(cancelling.type)}, ${whenLabel(cancelling)}.` : ''}
        confirmLabel="Cancel booking"
        cancelLabel="Keep it"
        destructive
        onConfirm={() => {
          if (cancelling) cancel.mutate(cancelling);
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
