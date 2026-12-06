import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';

import { radiusRoles } from '@marzi/tokens/native';
import {
  Card,
  EmptyState,
  ErrorState,
  Screen,
  ScreenHeader,
  Skeleton,
  Stack,
  Text,
} from '@marzi/ui-native';

import { BirthdayRow } from '../../src/components/notices/BirthdayRow';
import { api } from '../../src/lib/api';
import { daysUntilBirthday, upcomingBirthdays } from '../../src/lib/birthdays';
import type { Birthday } from '../../src/lib/notice-board';

const back = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/notices'));

/**
 * Named for what they hold: the old "This Week" and "Next Week" were really
 * the next 7 days and the 7 after, whatever day of the week it was.
 */
const GROUPS = [
  { key: 'today', title: 'Today', holds: (days: number) => days === 0 },
  { key: 'next-7-days', title: 'In the next 7 days', holds: (days: number) => days <= 7 },
  { key: 'week-after', title: 'The week after', holds: () => true },
] as const;

function grouped(list: Birthday[], today: Date) {
  const out = GROUPS.map((g) => ({ ...g, items: [] as Birthday[] }));
  for (const b of upcomingBirthdays(list, today)) {
    const days = daysUntilBirthday(b.date, today);
    out.find((g) => g.holds(days))?.items.push(b);
  }
  return out.filter((g) => g.items.length > 0);
}

/** Neighbours' birthdays in the next two weeks, soonest first. */
export default function BirthdaysScreen() {
  const query = useQuery({
    queryKey: ['birthdays'],
    queryFn: () => api.get<Birthday[]>('/residents/birthdays'),
  });

  let body;
  if (query.isPending) {
    body = [1, 2, 3].map((i) => <Skeleton key={i} height={64} radius={radiusRoles.card} />);
  } else if (query.isError && !query.data) {
    body = (
      <ErrorState
        body="Birthdays could not be loaded. Please try again."
        onRetry={() => void query.refetch()}
      />
    );
  } else {
    const groups = grouped(Array.isArray(query.data) ? query.data : [], new Date());
    body =
      groups.length === 0 ? (
        <EmptyState
          icon="gift-outline"
          title="No birthdays in the next two weeks"
          body="When a neighbour’s birthday is coming up, it will appear here."
        />
      ) : (
        groups.map((g) => (
          <Stack key={g.key} gap="sm" testID={`birthdays-${g.key}`}>
            <Text variant="headline" accessibilityRole="header">
              {g.title}
            </Text>
            <Card padding="none">
              {g.items.map((b, i) => (
                <BirthdayRow key={b.id} birthday={b} first={i === 0} />
              ))}
            </Card>
          </Stack>
        ))
      );
  }

  return (
    <Screen
      header={
        <ScreenHeader
          variant="large"
          title="Birthdays"
          subtitle="Neighbours with a birthday in the next two weeks."
          onBack={back}
        />
      }
      onRefresh={() => void query.refetch()}
      refreshing={query.isRefetching}
    >
      {body}
    </Screen>
  );
}
