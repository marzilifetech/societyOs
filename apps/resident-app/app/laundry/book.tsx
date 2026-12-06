import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';

import { radiusRoles } from '@marzi/tokens/native';
import {
  Banner,
  Button,
  ChipGroup,
  ErrorState,
  Screen,
  ScreenHeader,
  Skeleton,
  Stack,
  Text,
  useToast,
} from '@marzi/ui-native';

import { LAUNDRY_KEY, SERVICES, slotsKey, whenLabel } from '../../src/components/laundry/laundry';
import { api } from '../../src/lib/api';
import { dayKey, dayLabel, timeLabel } from '../../src/utils/day-label';

const DAYS_AHEAD = 7;
const toList = () => router.replace('/laundry');
const back = () => (router.canGoBack() ? router.back() : toList());

type Body = { date: string; timeSlot: string; type: string };

/**
 * Booking laundry: the day, the service, then a time the server says is
 * still free and to come. A slot taken in the meantime is said in words and
 * the times are fetched again, rather than an alert.
 */
export default function BookLaundryScreen() {
  const qc = useQueryClient();
  const toast = useToast();
  const now = new Date();
  const days = Array.from({ length: DAYS_AHEAD }, (_, i) => dayKey(i, now));

  const [date, setDate] = useState(days[0]);
  const [type, setType] = useState(SERVICES[0].value);
  const [slot, setSlot] = useState<string | null>(null);
  const [missingTime, setMissingTime] = useState(false);

  const slots = useQuery({
    queryKey: slotsKey(date),
    queryFn: () => api.get<string[]>(`/laundry/slots?date=${date}`),
  });

  const save = useMutation<unknown, Error & { status?: number }, Body>({
    mutationFn: (body) => api.post('/laundry/bookings', body),
    onSuccess: (_res, body) => {
      void qc.invalidateQueries({ queryKey: LAUNDRY_KEY });
      void qc.invalidateQueries({ queryKey: slotsKey(body.date) });
      toast.show({ tone: 'success', message: `Laundry booked: ${whenLabel(body)}.` });
      toList();
    },
    onError: (err, body) => {
      if (err.status === 409) {
        setSlot(null);
        void qc.invalidateQueries({ queryKey: slotsKey(body.date) });
      }
    },
  });

  const chooseDay = (next: string) => {
    setDate(next);
    setSlot(null);
    save.reset();
  };

  const submit = () => {
    if (!slot) {
      setMissingTime(true);
      return;
    }
    save.mutate({ date, timeSlot: slot, type });
  };

  let times;
  if (slots.isPending) {
    times = <Skeleton height={56} radius={radiusRoles.card} />;
  } else if (slots.isError) {
    times = (
      <ErrorState
        body="The free times could not be loaded. Please try again."
        onRetry={() => void slots.refetch()}
      />
    );
  } else if (slots.data.length === 0) {
    const day = dayLabel(date, now);
    times = (
      <Text variant="body" tone="muted">
        {`No times left ${day === 'Today' || day === 'Tomorrow' ? day.toLowerCase() : `on ${day}`}. Try another day.`}
      </Text>
    );
  } else {
    times = (
      <Stack gap="xs">
        <ChipGroup
          accessibilityLabel="Time"
          options={slots.data.map((s) => ({ value: s, label: timeLabel(s) }))}
          value={slot ? [slot] : []}
          onChange={(next) => {
            setSlot(next[0] ?? null);
            setMissingTime(false);
          }}
        />
        {missingTime ? (
          <Text variant="caption" tone="destructive">
            Choose a time.
          </Text>
        ) : null}
      </Stack>
    );
  }

  return (
    <Screen
      header={
        <ScreenHeader
          variant="large"
          title="Book laundry"
          subtitle="It is collected from your door at the time you choose."
          onBack={back}
        />
      }
      footer={
        <Button
          icon="checkmark"
          fullWidth
          loading={save.isPending}
          disabled={save.isPending}
          onPress={submit}
        >
          Book laundry
        </Button>
      }
    >
      {save.error ? (
        <Banner tone="danger" title="Not booked" body={save.error.message || 'Please try again.'} />
      ) : null}
      <Stack gap="sm">
        <Text variant="headline" accessibilityRole="header">
          Day
        </Text>
        <ChipGroup
          accessibilityLabel="Day"
          options={days.map((k) => ({ value: k, label: dayLabel(k, now) }))}
          value={[date]}
          onChange={(next) => next[0] && chooseDay(next[0])}
        />
      </Stack>
      <Stack gap="sm">
        <Text variant="headline" accessibilityRole="header">
          Service
        </Text>
        <ChipGroup
          accessibilityLabel="Service"
          options={SERVICES}
          value={[type]}
          onChange={(next) => next[0] && setType(next[0])}
        />
      </Stack>
      <Stack gap="sm">
        <Text variant="headline" accessibilityRole="header">
          Time
        </Text>
        {times}
      </Stack>
    </Screen>
  );
}
