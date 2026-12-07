import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  Button,
  ChipGroup,
  Screen,
  ScreenHeader,
  Text,
  TextField,
  useToast,
} from '@marzi/ui-native';

import { CategoryPicker } from '../../src/components/requests/CategoryGrid';
import { DRAFT_RESTORED_HINT, useDraft } from '../../src/hooks/useDraft';
import { api } from '../../src/lib/api';
import { isResidentProfileMissing } from '../../src/lib/profile-guard';
import { filterPastAmPmSlots } from '../../src/lib/time-slots';
import {
  SERVICE_CATEGORIES,
  findServiceCategory,
  type ServiceCategory,
} from '../../src/utils/service-request';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const TIME_SLOTS = [
  '09:00 AM',
  '10:00 AM',
  '11:00 AM',
  '01:00 PM',
  '02:00 PM',
  '03:00 PM',
  '04:00 PM',
  '05:00 PM',
  '06:00 PM',
];

/** The next seven days: "Today", "Tomorrow", then "Wed 9 Dec". */
function nextDays(n: number): { value: string; label: string; date: Date }[] {
  const today = new Date();
  return Array.from({ length: n }, (_, i) => {
    const date = new Date(today);
    date.setDate(today.getDate() + i);
    let label = `${WEEKDAYS[date.getDay()]} ${date.getDate()} ${MONTHS[date.getMonth()]}`;
    if (i === 0) label = 'Today';
    else if (i === 1) label = 'Tomorrow';
    return { value: String(i), label, date };
  });
}

/** What staff read as the request's time: "9 Dec, 10:00 AM" or "9 Dec, Any time". */
function preferredTimeText(date: Date, time: string): string {
  return `${date.getDate()} ${MONTHS[date.getMonth()]}, ${time || 'Any time'}`;
}

type Booking = { category: string; description: string; preferredTime: string };

const back = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/services'));

/**
 * Services → Book a service. One column: the service (preselected when you
 * came from the tab, and still changeable), the day, a time if you like, and
 * what needs doing. Success opens the request's tracker.
 */
export default function NewServiceRequestScreen() {
  const toast = useToast();
  const qc = useQueryClient();
  const params = useLocalSearchParams<{ category?: string }>();
  const days = useMemo(() => nextDays(7), []);
  const [category, setCategory] = useState<ServiceCategory | undefined>(() =>
    findServiceCategory(params.category),
  );
  const [dayIndex, setDayIndex] = useState(0);
  const [time, setTime] = useState('');
  const draft = useDraft('service-request');
  const description = draft.text;

  // POST /service-requests needs a Resident row. A resident who arrived
  // before finishing onboarding (a deep link, a notification) is sent to
  // finish it rather than shown a form the backend would refuse.
  const profile = useQuery({
    queryKey: ['resident-profile-services-guard'],
    queryFn: () => api.get<unknown>('/residents/me'),
    retry: false,
    staleTime: 60_000,
  });
  const profileMissing = isResidentProfileMissing(profile);
  useEffect(() => {
    if (profileMissing) router.replace('/(auth)/pending-approval');
  }, [profileMissing]);

  const day = days[dayIndex];
  const slots = filterPastAmPmSlots(TIME_SLOTS, day.date);
  // A slot chosen for another day may have passed today.
  const chosenTime = slots.includes(time) ? time : '';

  const book = useMutation<{ id?: string } | undefined, Error, Booking>({
    mutationFn: (body) => api.post<{ id?: string }>('/service-requests', body),
    onSuccess: (created) => {
      void qc.invalidateQueries({ queryKey: ['my-service-requests'] });
      draft.clear();
      toast.show({
        tone: 'success',
        message: 'Booked. We will tell you when someone is assigned.',
      });
      router.replace(created?.id ? `/services/${created.id}` : '/(tabs)/services');
    },
    onError: (err) =>
      toast.show({ tone: 'danger', message: `Not booked. ${err.message || 'Please try again.'}` }),
  });

  const submit = () => {
    if (!category || book.isPending) return;
    book.mutate({
      category: category.value,
      // A blank description still says what the request is for.
      description: description.trim() || `${category.label} service request`,
      // The day always goes, with or without a time.
      preferredTime: preferredTimeText(day.date, chosenTime),
    });
  };

  if (profileMissing) return null;

  const footer = (
    <View style={styles.stack}>
      {category ? null : (
        <Text variant="caption" tone="muted" style={styles.centerText}>
          Choose the service you need.
        </Text>
      )}
      <Button
        size="lg"
        fullWidth
        loading={book.isPending}
        disabled={!category || book.isPending}
        onPress={submit}
      >
        Book the service
      </Button>
    </View>
  );

  return (
    <Screen
      header={<ScreenHeader variant="compact" title="Book a service" onBack={back} />}
      footer={footer}
    >
      <Text variant="title3">What do you need?</Text>
      <CategoryPicker options={SERVICE_CATEGORIES} value={category?.value} onChange={setCategory} />

      <View style={styles.stack}>
        <Text variant="label">Which day?</Text>
        <ChipGroup<string>
          accessibilityLabel="Day"
          options={days.map(({ value, label }) => ({ value, label }))}
          value={[String(dayIndex)]}
          onChange={(next) => {
            if (next[0] !== undefined) setDayIndex(Number(next[0]));
          }}
        />
      </View>

      <View style={styles.stack}>
        <Text variant="label">What time? (optional)</Text>
        {slots.length > 0 ? (
          <ChipGroup<string>
            accessibilityLabel="Time"
            options={slots.map((s) => ({ value: s, label: s }))}
            value={chosenTime ? [chosenTime] : []}
            onChange={(next) => setTime(next[0] ?? '')}
          />
        ) : (
          <Text variant="body" tone="muted">
            Today’s times have passed; the request will say “any time”.
          </Text>
        )}
      </View>

      <TextField
        label="What needs doing? (optional)"
        value={description}
        onChangeText={draft.setText}
        hint={draft.restored ? DRAFT_RESTORED_HINT : undefined}
        placeholder="For example: the kitchen tap drips"
        multiline
        maxLength={2000}
      />
      {draft.restored && description ? (
        <Button tone="ghost" icon="close" onPress={draft.discard}>
          Clear and start again
        </Button>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 8 },
  centerText: { textAlign: 'center' },
});
