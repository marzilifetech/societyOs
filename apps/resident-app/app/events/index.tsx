import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, RefreshControl, SectionList, StyleSheet, View } from 'react-native';

import { STATE_COPY } from '@marzi/ui-core';
import {
  Banner,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Screen,
  ScreenHeader,
  Skeleton,
  Text,
  useDesignSystem,
} from '@marzi/ui-native';

import { SocietyEventCard } from '../../src/components/events/SocietyEventCard';
import { api } from '../../src/lib/api';
import { splitEvents, type SocietyEvent } from '../../src/lib/events';

function CardSkeleton() {
  const ds = useDesignSystem();
  return (
    <View
      style={[
        styles.skeleton,
        {
          gap: ds.sizes.sectionGap,
          padding: ds.sizes.cardPaddingLg,
          backgroundColor: ds.colors.card,
          borderColor: ds.colors['card-border'],
        },
      ]}
    >
      <Skeleton width="70%" height={ds.sizes.iconLg} />
      <Skeleton width="90%" height={ds.sizes.iconSm} />
      <Skeleton width="100%" height={ds.sizes.controlHeight} radius={9999} />
    </View>
  );
}

/**
 * The Events tab: the society's own events. Upcoming first, soonest first;
 * past ones after, the latest first. A place is booked in one tap and given
 * up only after asking. A full event still takes a registration — the server
 * puts the resident on the waitlist.
 */
export default function EventsScreen() {
  const ds = useDesignSystem();
  const qc = useQueryClient();
  const [leaving, setLeaving] = useState<SocietyEvent | null>(null);

  const query = useQuery<SocietyEvent[]>({
    queryKey: ['events'],
    queryFn: () => api.get<SocietyEvent[]>('/events'),
  });

  const refresh = (eventId: string) => {
    void qc.invalidateQueries({ queryKey: ['events'] });
    void qc.invalidateQueries({ queryKey: ['event', eventId] });
  };

  const register = useMutation<void, Error, string>({
    mutationFn: (eventId) => api.post<void>(`/events/${eventId}/register`, {}),
    onSuccess: (_data, eventId) => refresh(eventId),
    onError: (err) => Alert.alert('Couldn’t register you', err.message),
  });

  const cancel = useMutation<void, Error, string>({
    mutationFn: (eventId) => api.patch<void>(`/events/${eventId}/cancel-registration`, {}),
    onSuccess: (_data, eventId) => refresh(eventId),
    onError: (err) => Alert.alert('Couldn’t cancel', err.message),
  });

  const header = (
    <ScreenHeader variant="large" title="Events" subtitle="What’s on in your society." />
  );

  if (query.isPending) {
    return (
      <Screen header={header}>
        <CardSkeleton />
        <CardSkeleton />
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

  const events = query.data ?? [];
  if (events.length === 0) {
    return (
      <Screen
        header={header}
        onRefresh={() => void query.refetch()}
        refreshing={query.isRefetching}
      >
        <EmptyState
          icon="calendar-outline"
          title="No events yet"
          body="When your society plans something, it will show up here."
        />
      </Screen>
    );
  }

  const { upcoming, past } = splitEvents(events);
  const sections = [
    { key: 'upcoming', title: 'Upcoming events', data: upcoming },
    ...(past.length > 0 ? [{ key: 'past', title: 'Past events', data: past }] : []),
  ];
  const busyId = (m: typeof register) => (m.isPending ? m.variables : undefined);
  const registered = leaving?.myRegistration?.status === 'REGISTERED';

  return (
    <Screen header={header} scroll={false} padded={false}>
      <SectionList
        sections={sections}
        stickySectionHeadersEnabled={false}
        keyExtractor={(e) => e.id}
        initialNumToRender={6}
        maxToRenderPerBatch={8}
        windowSize={7}
        contentContainerStyle={{ padding: ds.sizes.screenPadding }}
        ListHeaderComponent={
          query.isError ? (
            // A refresh failed: keep the events on screen, and say so.
            <View style={{ marginBottom: ds.sizes.sectionGap }}>
              <Banner
                tone="warning"
                title={STATE_COPY.stale}
                action={{ label: STATE_COPY.retry, onPress: () => void query.refetch() }}
              />
            </View>
          ) : null
        }
        renderSectionHeader={({ section }) => {
          // Past events sit a band's gap below the last upcoming card.
          const above = section.key === 'past' ? ds.sizes.bandPaddingY : 0;
          return (
            <Text
              variant="title2"
              accessibilityRole="header"
              style={{ marginTop: above, marginBottom: ds.sizes.sectionGap }}
            >
              {section.title}
            </Text>
          );
        }}
        renderSectionFooter={({ section }) =>
          section.key === 'upcoming' && section.data.length === 0 ? (
            <Text variant="body" tone="muted">
              Nothing coming up right now.
            </Text>
          ) : null
        }
        ItemSeparatorComponent={() => <View style={{ height: ds.sizes.sectionGap }} />}
        renderItem={({ item, section }) => (
          <SocietyEventCard
            event={item}
            past={section.key === 'past'}
            busy={busyId(register) === item.id || busyId(cancel) === item.id}
            onOpen={() => router.push(`/events/${item.id}`)}
            onRegister={() => register.mutate(item.id)}
            onCancel={() => setLeaving(item)}
          />
        )}
        refreshControl={
          <RefreshControl
            refreshing={query.isRefetching && !register.isPending && !cancel.isPending}
            onRefresh={() => void query.refetch()}
            tintColor={ds.colors['primary-ink']}
            colors={[ds.colors['primary-ink']]}
          />
        }
      />
      <ConfirmDialog
        visible={leaving != null}
        title={registered ? 'Give up your place?' : 'Leave the waitlist?'}
        body={
          registered
            ? 'If others are waiting, the next person on the waitlist gets it.'
            : 'You won’t get a place if one opens up.'
        }
        confirmLabel={registered ? 'Give up my place' : 'Leave the waitlist'}
        cancelLabel={registered ? 'Keep my place' : 'Stay on it'}
        destructive
        onConfirm={() => {
          if (leaving) cancel.mutate(leaving.id);
          setLeaving(null);
        }}
        onCancel={() => setLeaving(null)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  skeleton: { borderRadius: 16, borderWidth: 1, marginBottom: 16 },
});
