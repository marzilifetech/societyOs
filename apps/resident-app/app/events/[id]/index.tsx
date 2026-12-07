import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState, type ComponentProps, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { STATE_COPY } from '@marzi/ui-core';
import {
  Banner,
  Button,
  Card,
  ErrorState,
  Screen,
  ScreenHeader,
  Skeleton,
  Text,
  useDesignSystem,
  useToast,
} from '@marzi/ui-native';

import {
  EventActions,
  EventPlaces,
  LeaveEventDialog,
} from '../../../src/components/events/EventBooking';
import { api } from '../../../src/lib/api';
import { eventCategoryMeta, type SocietyEvent } from '../../../src/lib/events';
import { eventLongDate } from '../../../src/lib/marzi-events';

type IoniconName = ComponentProps<typeof Ionicons>['name'];

function Fact({ icon, label, children }: { icon: IoniconName; label: string; children: string }) {
  const ds = useDesignSystem();
  return (
    <View style={styles.fact}>
      <Ionicons
        name={icon}
        size={ds.sizes.iconMd}
        color={ds.colors['muted-foreground']}
        accessibilityElementsHidden
        importantForAccessibility="no"
      />
      <View style={styles.factText}>
        <Text variant="label" tone="muted">
          {label}
        </Text>
        <Text variant="bodyStrong">{children}</Text>
      </View>
    </View>
  );
}

/**
 * One society event: what, when (in India time), where, how full, what it is
 * about, and the one thing to do about it. Once it is over, someone who went
 * is asked for feedback.
 */
export default function EventDetailScreen() {
  const ds = useDesignSystem();
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const toast = useToast();
  const [leaving, setLeaving] = useState<SocietyEvent | null>(null);

  const query = useQuery<SocietyEvent>({
    queryKey: ['event', id],
    queryFn: () => api.get<SocietyEvent>(`/events/${id}`),
    enabled: !!id,
  });

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['event', id] });
    void qc.invalidateQueries({ queryKey: ['events'] });
  };

  const register = useMutation<void, Error>({
    mutationFn: () => api.post<void>(`/events/${id}/register`, {}),
    onSuccess: refresh,
    onError: (err) =>
      toast.show({ message: `Couldn’t register you. ${err.message}`, tone: 'danger' }),
  });

  const cancel = useMutation<void, Error>({
    mutationFn: () => api.patch<void>(`/events/${id}/cancel-registration`, {}),
    onSuccess: refresh,
    onError: (err) => toast.show({ message: `Couldn’t cancel. ${err.message}`, tone: 'danger' }),
  });

  // Opened from a notification there is nothing to go back to.
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/events'));
  const header = <ScreenHeader title="Event" onBack={goBack} />;

  // Only a first load that failed replaces the page; a failed refresh keeps
  // what is on screen under a banner.
  if (!query.data) {
    if (query.isPending && id) {
      return (
        <Screen header={header}>
          <Skeleton width="80%" height={ds.sizes.iconXl} />
          <Skeleton width="100%" height={ds.sizes.listRowMinHeight * 2} />
          <Skeleton width="100%" height={ds.sizes.controlHeight} radius={9999} />
        </Screen>
      );
    }
    return (
      <Screen header={header}>
        <ErrorState onRetry={id ? () => void query.refetch() : undefined} />
      </Screen>
    );
  }

  const event = query.data;
  const meta = eventCategoryMeta(event.category);
  const tint = ds.tones[meta.tint];
  const when = eventLongDate(event.eventDate);
  const past = new Date(event.eventDate) < new Date();
  const capacity = event.capacity ?? null;

  let closing: ReactNode;
  if (!past) {
    closing = (
      <EventActions
        event={event}
        busy={register.isPending || cancel.isPending}
        onRegister={() => register.mutate()}
        onCancel={() => setLeaving(event)}
      />
    );
  } else if (event.myRegistration?.status === 'REGISTERED') {
    closing = (
      <>
        <Text variant="body" tone="muted">
          This event is over. How was it?
        </Text>
        <Button fullWidth onPress={() => router.push(`/events/${event.id}/feedback`)}>
          Give feedback
        </Button>
      </>
    );
  } else {
    closing = (
      <Text variant="body" tone="muted">
        This event is over.
      </Text>
    );
  }

  return (
    <Screen
      header={header}
      onRefresh={() => void query.refetch()}
      refreshing={query.isRefetching && !register.isPending && !cancel.isPending}
    >
      {query.isError ? (
        <Banner
          tone="warning"
          title={STATE_COPY.stale}
          action={{ label: STATE_COPY.retry, onPress: () => void query.refetch() }}
        />
      ) : null}

      <View style={styles.title}>
        <View
          style={[
            styles.icon,
            {
              width: ds.sizes.touchTargetLg,
              height: ds.sizes.touchTargetLg,
              backgroundColor: tint.surface,
            },
          ]}
        >
          <Ionicons
            name={meta.icon as IoniconName}
            size={ds.sizes.iconLg}
            color={tint.ink}
            accessibilityElementsHidden
            importantForAccessibility="no"
          />
        </View>
        <View style={styles.titleText}>
          <Text variant="overline" tone="muted">
            {meta.label}
          </Text>
          <Text variant="title1" accessibilityRole="header">
            {event.title}
          </Text>
        </View>
      </View>

      <Card padding="lg">
        <View style={{ gap: ds.sizes.sectionGap }}>
          {when ? (
            <Fact icon="calendar-outline" label="When">
              {when}
            </Fact>
          ) : null}
          {event.venue ? (
            <Fact icon="location-outline" label="Where">
              {event.venue}
            </Fact>
          ) : null}
          {capacity != null && capacity > 0 && !past ? (
            <EventPlaces taken={event.registrationCount ?? 0} capacity={capacity} />
          ) : null}
        </View>
      </Card>

      {event.description ? (
        <View style={styles.about}>
          <Text variant="title3" accessibilityRole="header">
            About
          </Text>
          <Text variant="body">{event.description}</Text>
        </View>
      ) : null}

      {closing}

      <LeaveEventDialog
        event={leaving}
        onConfirm={() => {
          cancel.mutate();
          setLeaving(null);
        }}
        onCancel={() => setLeaving(null)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  icon: { borderRadius: 9999, alignItems: 'center', justifyContent: 'center' },
  titleText: { flex: 1, gap: 4 },
  fact: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  factText: { flex: 1, gap: 2 },
  about: { gap: 8 },
});
