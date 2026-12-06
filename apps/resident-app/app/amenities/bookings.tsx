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
  MY_BOOKINGS_KEY,
  hasStarted,
  slotLabel,
  type AmenityBooking,
} from '../../src/components/amenities/amenity';
import { api } from '../../src/lib/api';
import { dayKey, dayLabel } from '../../src/utils/day-label';

const back = () => (router.canGoBack() ? router.back() : router.replace('/amenities'));
const toAmenities = () => router.push('/amenities');

const when = (b: AmenityBooking) => `${dayLabel(b.date)}, ${slotLabel(b.startSlot, b.endSlot)}`;
const sortKey = (b: AmenityBooking) => `${b.date.slice(0, 10)} ${b.startSlot}`;

/** Still to come: a later day, or later today. Cancelled and completed ones are past. */
function isComing(b: AmenityBooking, now: Date): boolean {
  if (b.status === 'CANCELLED' || b.status === 'COMPLETED') return false;
  const day = b.date.slice(0, 10);
  const today = dayKey(0, now);
  return day > today || (day === today && !hasStarted(b.endSlot, now));
}

/**
 * The resident's amenity bookings, coming up then past. A booking holds its
 * slot from the moment it is made and nothing on the server ever confirms
 * one, so "Pending" — which every booking showed, forever — is "Booked".
 * Cancelling asks first, in the app rather than an alert.
 */
export default function BookingsScreen() {
  const qc = useQueryClient();
  const toast = useToast();
  const [cancelling, setCancelling] = useState<AmenityBooking | null>(null);

  const query = useQuery({
    queryKey: MY_BOOKINGS_KEY,
    queryFn: () => api.get<AmenityBooking[]>('/amenities/bookings/my'),
  });

  const cancel = useMutation<unknown, Error, string>({
    mutationFn: (id) => api.delete(`/amenities/bookings/${id}`),
    onSuccess: () => toast.show({ tone: 'success', message: 'Booking cancelled.' }),
    onError: (err) =>
      toast.show({
        tone: 'danger',
        message: `Not cancelled. ${err.message || 'Please try again.'}`,
      }),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: MY_BOOKINGS_KEY });
      void qc.invalidateQueries({ queryKey: ['amenity-availability'] });
    },
  });

  const card = (b: AmenityBooking, coming: boolean) => (
    <Card key={b.id} testID={`booking-${b.id}`}>
      <Stack gap="sm">
        <View style={styles.head}>
          <Text variant="bodyStrong" style={styles.flex1}>
            {b.amenity.name}
          </Text>
          {coming ? <StatusChip tone="success">Booked</StatusChip> : null}
          {b.status === 'CANCELLED' ? <StatusChip tone="danger">Cancelled</StatusChip> : null}
        </View>
        <Text variant="body" tone="muted">
          {when(b)}
        </Text>
        {coming ? (
          <Button
            tone="outline"
            icon="close-circle-outline"
            fullWidth
            accessibilityLabel="Cancel this booking"
            disabled={cancel.isPending && cancel.variables === b.id}
            onPress={() => setCancelling(b)}
          >
            Cancel booking
          </Button>
        ) : null}
      </Stack>
    </Card>
  );

  let body;
  if (query.isPending) {
    body = [1, 2].map((i) => <Skeleton key={i} height={120} radius={radiusRoles.card} />);
  } else if (query.isError && !query.data) {
    body = (
      <ErrorState
        body="Your bookings could not be loaded. Please try again."
        onRetry={() => void query.refetch()}
      />
    );
  } else if (query.data.length === 0) {
    body = (
      <EmptyState
        icon="calendar-outline"
        title="No bookings yet"
        body="Book the clubhouse, a court or anything else your society offers."
        action={{ label: 'Book an amenity', onPress: toAmenities }}
      />
    );
  } else {
    const now = new Date();
    const coming = query.data
      .filter((b) => isComing(b, now))
      .sort((a, b) => sortKey(a).localeCompare(sortKey(b)));
    const past = query.data
      .filter((b) => !isComing(b, now))
      .sort((a, b) => sortKey(b).localeCompare(sortKey(a)));
    body = (
      <>
        {coming.length > 0 ? (
          <Stack gap="sm">
            <Text variant="headline">Coming up</Text>
            {coming.map((b) => card(b, true))}
          </Stack>
        ) : null}
        {past.length > 0 ? (
          <Stack gap="sm">
            <Text variant="headline">Past</Text>
            {past.map((b) => card(b, false))}
          </Stack>
        ) : null}
      </>
    );
  }

  return (
    <Screen
      header={<ScreenHeader variant="large" title="Your bookings" onBack={back} />}
      footer={
        query.data && query.data.length > 0 ? (
          <Button icon="add" fullWidth onPress={toAmenities}>
            Book an amenity
          </Button>
        ) : undefined
      }
      onRefresh={() => void query.refetch()}
      refreshing={query.isRefetching}
    >
      {body}
      <ConfirmDialog
        testID="cancel-booking-dialog"
        visible={!!cancelling}
        title="Cancel this booking?"
        body={cancelling ? `${cancelling.amenity.name}, ${when(cancelling)}.` : ''}
        confirmLabel="Cancel booking"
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
