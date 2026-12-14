import { useQuery } from '@tanstack/react-query';
import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { radiusRoles } from '@marzi/tokens/native';
import {
  Button,
  Card,
  EmptyState,
  SegmentedControl,
  Skeleton,
  Text,
  useDesignSystem,
} from '@marzi/ui-native';

import { flatLabel, type ResidentBrief } from '@societyos/api-client';

import { ErrorCard } from '../../src/components/ErrorCard';
import { AppHeader } from '../../src/components/ui/AppHeader';
import { istDateTimeLabel } from '../../src/lib/ist-time';
import { unwrapList } from '../../src/lib/unwrapped-get';

type Tab = 'SCHEDULED' | 'PICKED_UP';
const TABS: { value: Tab; label: string }[] = [
  { value: 'SCHEDULED', label: 'To pick up' },
  { value: 'PICKED_UP', label: 'Picked up' },
];

/** A row of GET /laundry/staff/bookings: `date` and `timeSlot` are IST. */
type Booking = {
  id: string;
  type?: string | null;
  itemCount?: number | null;
  date?: string | null;
  timeSlot?: string | null;
  pickedUpAt?: string | null;
  resident?: ResidentBrief | null;
};

const TYPE_WORDS: Record<string, string> = {
  WASH_AND_FOLD: 'Wash & fold',
  WASH_AND_IRON: 'Wash & iron',
  DRY_CLEAN: 'Dry clean',
  IRON_ONLY: 'Iron only',
};
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "A-101 · Asha Rao", or whichever of the two is known. */
function whose(b: Booking): string {
  return [flatLabel(b.resident?.flat), b.resident?.user?.name].filter(Boolean).join(' · ');
}

/** "Wash & iron · 6 items". */
function what(b: Booking): string {
  const type = b.type ? (TYPE_WORDS[b.type] ?? b.type) : null;
  const n = b.itemCount ?? 0;
  const items = n > 0 ? `${n} ${n === 1 ? 'item' : 'items'}` : null;
  return [type, items].filter(Boolean).join(' · ');
}

/** "Mon 14 Dec · 10:00" from the booking's IST day and slot. */
function when(b: Booking): string {
  if (!b.date || !/^\d{4}-\d{2}-\d{2}$/.test(b.date)) return b.timeSlot ?? '';
  const d = new Date(`${b.date}T00:00:00.000Z`);
  const day = `${WEEKDAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
  return b.timeSlot ? `${day} · ${b.timeSlot}` : day;
}

/**
 * Staff → Laundry pickups (BRD §4.6). The server filters by status and
 * orders the bookings to collect soonest first; Pick up opens the existing
 * pickup screen (photo, garment count), which refreshes this list when done.
 */
export default function LaundryPickupsScreen() {
  const ds = useDesignSystem();
  const [tab, setTab] = useState<Tab>('SCHEDULED');

  const {
    data: bookings = [],
    isLoading,
    isError,
    refetch,
    isFetching,
  } = useQuery({
    // Under ['laundry'], which the pickup screen invalidates when it is done.
    queryKey: ['laundry', 'staff', tab],
    queryFn: () => unwrapList<Booking>(`/laundry/staff/bookings?status=${tab}`),
    refetchInterval: 60_000,
  });

  let body;
  if (isLoading) {
    body = (
      <View testID="laundry-loading" style={styles.gap}>
        <Skeleton height={112} radius={radiusRoles.card} />
        <Skeleton height={112} radius={radiusRoles.card} />
        <Skeleton height={112} radius={radiusRoles.card} />
      </View>
    );
  } else if (isError) {
    body = <ErrorCard message="Could not load laundry bookings." onRetry={() => void refetch()} />;
  } else if (bookings.length === 0) {
    body = (
      <Card padding="none">
        <EmptyState
          icon="shirt-outline"
          title={tab === 'SCHEDULED' ? 'No pickups waiting' : 'Nothing picked up yet'}
          body={
            tab === 'SCHEDULED'
              ? 'Laundry residents book appears here, soonest first.'
              : 'Laundry you collect appears here.'
          }
        />
      </Card>
    );
  } else {
    body = bookings.map((b) => {
      const flat = flatLabel(b.resident?.flat);
      const detail = what(b);
      const pickedUp = b.pickedUpAt ? istDateTimeLabel(b.pickedUpAt) : '';
      return (
        <Card key={b.id}>
          <View style={styles.gapTight}>
            <Text variant="title3">{whose(b) || 'Laundry booking'}</Text>
            {detail ? (
              <Text variant="body" tone="muted">
                {detail}
              </Text>
            ) : null}
            <Text variant="caption" tone="muted">
              {tab === 'PICKED_UP' && pickedUp ? `Picked up ${pickedUp}` : when(b)}
            </Text>
          </View>
          {tab === 'SCHEDULED' ? (
            <View style={{ marginTop: ds.sizes.sectionGap }}>
              <Button
                tone="outline"
                fullWidth
                icon="basket-outline"
                onPress={() => router.push(`/laundry/${b.id}/pickup` as never)}
                accessibilityLabel={`Pick up laundry${flat ? ` for ${flat}` : ''}`}
              >
                Pick up
              </Button>
            </View>
          ) : null}
        </Card>
      );
    });
  }

  return (
    <SafeAreaView
      testID="staff-laundry"
      edges={['top']}
      style={[styles.fill, { backgroundColor: ds.colors.background }]}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <AppHeader title="Laundry" subtitle="Pickups from residents" />
      <ScrollView
        contentContainerStyle={[styles.gap, { padding: ds.sizes.screenPadding }]}
        refreshControl={
          <RefreshControl
            refreshing={isFetching && !isLoading}
            onRefresh={() => void refetch()}
            tintColor={ds.colors['primary-ink']}
            colors={[ds.colors['primary-ink']]}
          />
        }
      >
        <SegmentedControl
          options={TABS}
          value={tab}
          onChange={setTab}
          accessibilityLabel="Which laundry"
        />
        {body}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  gap: { gap: 12 },
  gapTight: { gap: 4 },
});
