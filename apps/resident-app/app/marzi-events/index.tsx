import { useInfiniteQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';

import { STATE_COPY } from '@marzi/ui-core';
import {
  Banner,
  ChipGroup,
  EmptyState,
  ErrorState,
  Screen,
  ScreenHeader,
  Skeleton,
  useDesignSystem,
} from '@marzi/ui-native';

import { MarziEventCard } from '../../src/components/marzi-events/MarziEventCard';
import { cityOptions, type MarziEvent, type MarziEventPage } from '../../src/lib/marzi-events';
import { fetchMarziEvents } from '../../src/lib/marzi-events-api';

const ALL = 'all';

/** Pages can repeat an event when the list shifts between fetches. */
function uniqueById(events: MarziEvent[]): MarziEvent[] {
  const seen = new Set<string>();
  return events.filter((e) => (seen.has(e.id) ? false : (seen.add(e.id), true)));
}

function CardSkeleton() {
  const ds = useDesignSystem();
  return (
    <View
      style={[
        styles.skeleton,
        { backgroundColor: ds.colors.card, borderColor: ds.colors['card-border'] },
      ]}
    >
      <Skeleton width="100%" height={160} radius={0} />
      <View style={[styles.skeletonBody, { padding: ds.sizes.cardPadding }]}>
        <Skeleton width="80%" height={ds.sizes.fontXl} />
        <Skeleton width="60%" height={ds.sizes.fontBase} />
        <Skeleton width="40%" height={ds.sizes.fontBase} />
      </View>
    </View>
  );
}

/**
 * The Marzi tab: Marzi's own events — the ones on the Marzi website — from
 * Marzi, through our API. A free event books in the app; a paid one on the
 * Marzi website.
 */
export default function MarziEventsScreen() {
  const ds = useDesignSystem();
  const [city, setCity] = useState<string>(ALL);

  const query = useInfiniteQuery({
    queryKey: ['marzi-events'],
    queryFn: ({ pageParam }) => fetchMarziEvents(pageParam),
    initialPageParam: 1,
    getNextPageParam: (last: MarziEventPage) => (last.hasNext ? last.page + 1 : undefined),
  });

  const events = useMemo(
    () => uniqueById(query.data?.pages.flatMap((p) => p.events) ?? []),
    [query.data],
  );
  const cities = useMemo(() => cityOptions(events), [events]);
  const shown = city === ALL ? events : events.filter((e) => e.city === city);

  const header = (
    <ScreenHeader
      variant="large"
      title="Marzi events"
      subtitle="Meetups and outings by Marzi. Free events book right here."
    />
  );

  if (query.isPending) {
    return (
      <Screen header={header}>
        <CardSkeleton />
        <CardSkeleton />
      </Screen>
    );
  }

  if (query.isError && events.length === 0) {
    return (
      <Screen header={header}>
        <ErrorState onRetry={() => void query.refetch()} />
      </Screen>
    );
  }

  const listGap = { padding: ds.sizes.screenPadding, gap: ds.sizes.sectionGap };

  return (
    <Screen header={header} scroll={false} padded={false}>
      <FlatList
        data={shown}
        keyExtractor={(e) => e.id}
        renderItem={({ item }) => (
          <MarziEventCard event={item} onPress={() => router.push(`/marzi-events/${item.id}`)} />
        )}
        contentContainerStyle={listGap}
        ListHeaderComponent={
          <View style={[styles.header, { gap: ds.sizes.sectionGap }]}>
            {query.isError ? (
              // A refresh failed: keep the events on screen, and say so.
              <Banner
                tone="warning"
                title={STATE_COPY.stale}
                action={{ label: STATE_COPY.retry, onPress: () => void query.refetch() }}
              />
            ) : null}
            {cities.length > 1 ? (
              <ChipGroup
                accessibilityLabel="City"
                options={[
                  { value: ALL, label: 'All cities' },
                  ...cities.map((c) => ({ value: c, label: c })),
                ]}
                value={[city]}
                onChange={(next) => setCity(next[0] ?? ALL)}
              />
            ) : null}
          </View>
        }
        ListEmptyComponent={
          city === ALL ? (
            <EmptyState
              icon="calendar-outline"
              title="No Marzi events right now"
              body="New meetups are added every week. Pull down to check again."
            />
          ) : (
            <EmptyState
              icon="calendar-outline"
              title={`No events in ${city} right now`}
              body="Try another city."
              action={{ label: 'Show all cities', onPress: () => setCity(ALL) }}
            />
          )
        }
        ListFooterComponent={query.isFetchingNextPage ? <CardSkeleton /> : null}
        onEndReached={() => {
          if (query.hasNextPage && !query.isFetchingNextPage) void query.fetchNextPage();
        }}
        onEndReachedThreshold={0.5}
        refreshControl={
          <RefreshControl
            refreshing={query.isRefetching && !query.isFetchingNextPage}
            onRefresh={() => void query.refetch()}
            tintColor={ds.colors['primary-ink']}
            colors={[ds.colors['primary-ink']]}
          />
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'column',
  },
  skeleton: {
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
  },
  skeletonBody: {
    gap: 10,
  },
});
