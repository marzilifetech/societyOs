import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps, ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Card, Tappable, Text, useDesignSystem } from '@marzi/ui-native';

import { EventActions, EventPlaces } from './EventBooking';
import { eventCategoryMeta, type SocietyEvent } from '../../lib/events';
import { eventWhen } from '../../lib/marzi-events';

type IoniconName = ComponentProps<typeof Ionicons>['name'];

type Props = {
  event: SocietyEvent;
  /** Started already: still listed, with nothing to book. */
  past: boolean;
  /** A register or cancel for this event is in flight. */
  busy: boolean;
  onOpen: () => void;
  onRegister: () => void;
  /** Gives up a place or leaves the waitlist. The screen asks first. */
  onCancel: () => void;
};

function Detail({ icon, children }: { icon: IoniconName; children: ReactNode }) {
  const ds = useDesignSystem();
  return (
    <View style={styles.detail}>
      <Ionicons
        name={icon}
        size={ds.sizes.iconSm}
        color={ds.colors['muted-foreground']}
        accessibilityElementsHidden
        importantForAccessibility="no"
      />
      <Text variant="body" tone="muted" style={styles.detailText}>
        {children}
      </Text>
    </View>
  );
}

/**
 * One society event on the Events tab: what, when, where, how full, and the
 * one thing the resident can do about it. The header opens the event; the
 * card itself is not a button, so its own buttons are never nested in one.
 */
export function SocietyEventCard({ event, past, busy, onOpen, onRegister, onCancel }: Props) {
  const ds = useDesignSystem();
  const meta = eventCategoryMeta(event.category);
  const tint = ds.tones[meta.tint];
  const when = eventWhen(event.eventDate);
  const capacity = event.capacity ?? null;

  return (
    <Card padding="lg" testID={`event-${event.id}`}>
      <View style={[styles.body, { gap: ds.sizes.sectionGap }]}>
        <Tappable
          onPress={onOpen}
          accessibilityRole="button"
          accessibilityLabel={[event.title, when].filter(Boolean).join(', ')}
          accessibilityHint="Opens the event"
          style={styles.heading}
        >
          <View
            style={[
              styles.icon,
              {
                width: ds.sizes.touchTarget,
                height: ds.sizes.touchTarget,
                backgroundColor: tint.surface,
              },
            ]}
          >
            <Ionicons
              name={meta.icon as IoniconName}
              size={ds.sizes.iconMd}
              color={tint.ink}
              accessibilityElementsHidden
              importantForAccessibility="no"
            />
          </View>
          <View style={styles.headingText}>
            <Text variant="overline" tone="muted">
              {meta.label}
            </Text>
            <Text variant="title3">{event.title}</Text>
          </View>
          <Ionicons
            name="chevron-forward"
            size={ds.sizes.iconSm}
            color={ds.colors['muted-foreground']}
            accessibilityElementsHidden
            importantForAccessibility="no"
          />
        </Tappable>

        {event.description ? (
          <Text variant="body" tone="muted" numberOfLines={2}>
            {event.description}
          </Text>
        ) : null}

        <View style={styles.details}>
          {when ? <Detail icon="calendar-outline">{when}</Detail> : null}
          {event.venue ? <Detail icon="location-outline">{event.venue}</Detail> : null}
        </View>

        {capacity != null && capacity > 0 && !past ? (
          <EventPlaces taken={event.registrationCount ?? 0} capacity={capacity} />
        ) : null}

        {past ? null : (
          <EventActions event={event} busy={busy} onRegister={onRegister} onCancel={onCancel} />
        )}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  body: { flexDirection: 'column' },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: { borderRadius: 9999, alignItems: 'center', justifyContent: 'center' },
  headingText: { flex: 1, gap: 2 },
  details: { gap: 6 },
  detail: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  detailText: { flex: 1 },
});
