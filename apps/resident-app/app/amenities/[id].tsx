import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { radiusRoles } from '@marzi/tokens/native';
import {
  Banner,
  Button,
  Card,
  ChipGroup,
  EmptyState,
  ErrorState,
  Screen,
  ScreenHeader,
  Skeleton,
  Stack,
  Tappable,
  Text,
  useDesignSystem,
  useToast,
} from '@marzi/ui-native';

import {
  MY_BOOKINGS_KEY,
  amenitySummary,
  buildSlots,
  hasStarted,
  overlapsBooking,
  slotLabel,
  timeLabel,
  type Amenity,
  type BookedSlot,
} from '../../src/components/amenities/amenity';
import { api } from '../../src/lib/api';
import { dayKey, dayLabel } from '../../src/utils/day-label';

/** How far ahead a resident can book. */
const DAYS_AHEAD = 7;

type Slot = { start: string; end: string };

const toList = () => router.replace('/amenities');
const back = () => (router.canGoBack() ? router.back() : toList());

/** The day's times as a radio group; a taken one is shown, said, and not choosable. */
function SlotPicker({
  slots,
  isTaken,
  value,
  onChange,
}: {
  slots: Slot[];
  isTaken: (s: Slot) => boolean;
  value: Slot | null;
  onChange: (s: Slot) => void;
}) {
  const ds = useDesignSystem();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel="Time" style={styles.slots}>
      {slots.map((slot) => {
        const taken = isTaken(slot);
        const checked = value?.start === slot.start;
        let fill: string = ds.colors.card;
        let ink: string = ds.colors.foreground;
        if (taken) {
          fill = ds.colors.muted;
          ink = ds.colors['muted-foreground'];
        } else if (checked) {
          fill = ds.colors.primary;
          ink = ds.colors['primary-foreground'];
        }
        return (
          <Tappable
            key={slot.start}
            accessibilityRole="radio"
            accessibilityLabel={`${slotLabel(slot.start, slot.end)}${taken ? ', already booked' : ''}`}
            accessibilityState={{ checked, disabled: taken }}
            disabled={taken}
            onPress={() => onChange(slot)}
            style={[
              styles.slot,
              {
                minHeight: ds.sizes.touchTarget,
                backgroundColor: fill,
                borderColor: checked ? ds.colors.primary : ds.colors['border-strong'],
                borderRadius: radiusRoles.control,
              },
            ]}
          >
            <Text variant="bodyStrong" style={{ color: ink }}>
              {timeLabel(slot.start)}
            </Text>
            <Text variant="caption" style={{ color: ink }}>
              {taken ? 'Booked' : `to ${timeLabel(slot.end)}`}
            </Text>
          </Tappable>
        );
      })}
    </View>
  );
}

/**
 * Booking an amenity: a day in the coming week, a free time, then Book.
 *
 * It offered every hour of the day — this morning's in the afternoon, and
 * ones already booked (it never asked the server which were free), so a
 * resident learnt only from an error. It offered only today and tomorrow,
 * held Book disabled without saying why, and answered with alerts.
 */
export default function AmenityScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const toast = useToast();
  const [day, setDay] = useState(() => dayKey(0));
  const [slot, setSlot] = useState<Slot | null>(null);
  const [showErrors, setShowErrors] = useState(false);

  const amenityQ = useQuery({
    queryKey: ['amenity', id],
    queryFn: () => api.get<Amenity>(`/amenities/${id}`),
    enabled: !!id,
  });
  const amenity = amenityQ.data;
  const availabilityKey = ['amenity-availability', id, day];
  const availabilityQ = useQuery({
    queryKey: availabilityKey,
    queryFn: () =>
      api.get<{ bookedSlots: BookedSlot[] }>(`/amenities/${id}/availability?date=${day}`),
    enabled: !!amenity,
  });

  const book = useMutation<unknown, Error & { status?: number }, Slot>({
    mutationFn: (s) =>
      api.post('/amenities/bookings', {
        amenityId: id,
        date: day,
        startSlot: s.start,
        endSlot: s.end,
      }),
    onSuccess: (_res, s) => {
      void qc.invalidateQueries({ queryKey: MY_BOOKINGS_KEY });
      void qc.invalidateQueries({ queryKey: availabilityKey });
      toast.show({
        tone: 'success',
        message: `Booked: ${amenity?.name}, ${dayLabel(day)}, ${slotLabel(s.start, s.end)}.`,
      });
      router.replace('/amenities/bookings');
    },
    onError: (err) => {
      // Someone took it meanwhile: show the day as it is now.
      if (err.status === 409) setSlot(null);
      void qc.invalidateQueries({ queryKey: availabilityKey });
    },
  });

  const now = new Date();
  const isToday = day === dayKey(0, now);
  const days = Array.from({ length: DAYS_AHEAD }, (_, i) => dayKey(i, now));
  const slots = amenity
    ? buildSlots(amenity).filter((s) => !isToday || !hasStarted(s.start, now))
    : [];
  const booked = availabilityQ.data?.bookedSlots ?? [];
  // Up to its capacity an amenity is shared (a gym) and a booking does not
  // fill the slot; with no capacity one booking has it (a party hall).
  const isTaken = (s: Slot) => (amenity?.capacity ?? 0) <= 0 && overlapsBooking(s, booked);

  const chooseDay = (next: string) => {
    setDay(next);
    setSlot(null);
  };
  const submit = () => {
    setShowErrors(true);
    if (!slot) return;
    book.mutate(slot);
  };

  let times;
  if (availabilityQ.isPending) {
    times = <Skeleton height={120} radius={radiusRoles.card} />;
  } else if (availabilityQ.isError) {
    times = (
      <ErrorState
        body="The free times could not be loaded. Please try again."
        onRetry={() => void availabilityQ.refetch()}
      />
    );
  } else if (slots.length === 0) {
    times = (
      <Text variant="body" tone="muted">
        No times left {isToday ? 'today' : 'on this day'}. Choose another day.
      </Text>
    );
  } else {
    times = <SlotPicker slots={slots} isTaken={isTaken} value={slot} onChange={setSlot} />;
  }

  let body;
  if (amenityQ.isPending) {
    body = [140, 200].map((h) => <Skeleton key={h} height={h} radius={radiusRoles.card} />);
  } else if ((amenityQ.error as { status?: number } | null)?.status === 404) {
    body = (
      <EmptyState
        icon="business-outline"
        title="This amenity is no longer listed"
        body="Your society may have removed it."
        action={{ label: 'See all amenities', onPress: toList }}
      />
    );
  } else if (!amenity) {
    body = (
      <ErrorState
        body="This amenity could not be loaded. Please try again."
        onRetry={() => void amenityQ.refetch()}
      />
    );
  } else {
    body = (
      <>
        <Card>
          <Stack gap="sm">
            {amenity.description ? <Text variant="body">{amenity.description}</Text> : null}
            <Text variant="body" tone="muted">
              {amenitySummary(amenity)}
            </Text>
            {amenity.pricePerHour > 0 ? (
              <Text variant="caption" tone="muted">
                The app takes no payment: pay any charge at the society office.
              </Text>
            ) : null}
          </Stack>
        </Card>

        <Stack gap="sm">
          <Text variant="headline">Day</Text>
          <ChipGroup
            accessibilityLabel="Day"
            options={days.map((k) => ({ value: k, label: dayLabel(k, now) }))}
            value={[day]}
            onChange={(next) => next[0] && chooseDay(next[0])}
          />
        </Stack>

        <Stack gap="sm">
          <Text variant="headline">Time</Text>
          {times}
          {showErrors && !slot ? (
            <Text variant="body" tone="destructive">
              Choose a time.
            </Text>
          ) : null}
        </Stack>

        {book.isError ? (
          <Banner
            tone="danger"
            title="Not booked"
            body={book.error.message || 'Something went wrong. Please try again.'}
          />
        ) : null}
      </>
    );
  }

  return (
    <Screen
      header={<ScreenHeader variant="large" title={amenity?.name ?? 'Amenity'} onBack={back} />}
      footer={
        amenity ? (
          <Button
            icon="calendar-outline"
            fullWidth
            loading={book.isPending}
            disabled={book.isPending}
            onPress={submit}
          >
            Book
          </Button>
        ) : undefined
      }
      onRefresh={amenity ? () => void availabilityQ.refetch() : undefined}
      refreshing={availabilityQ.isRefetching}
    >
      {body}
    </Screen>
  );
}

const styles = StyleSheet.create({
  slots: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  slot: {
    minWidth: 96,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
