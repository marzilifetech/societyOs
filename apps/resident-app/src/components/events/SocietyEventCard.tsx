import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps, ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { plural } from '@marzi/ui-core';
import { Button, Card, StatusChip, Tappable, Text, useDesignSystem } from '@marzi/ui-native';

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

function placesLabel(taken: number, capacity: number): string {
  if (taken < capacity) return `${taken} of ${plural(capacity, 'place')} taken`;
  return capacity === 1 ? 'The only place is taken' : `All ${capacity} places are taken`;
}

function Places({ taken, capacity }: { taken: number; capacity: number }) {
  const ds = useDesignSystem();
  const full = taken >= capacity;
  const label = placesLabel(taken, capacity);
  return (
    <View style={styles.places}>
      <Text variant="label" tone="muted">
        {label}
      </Text>
      {/* The words above say it; the bar is for the eye only. */}
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[styles.track, { backgroundColor: ds.colors.muted }]}
      >
        <View
          style={[
            styles.fill,
            {
              width: `${Math.min(100, (taken / capacity) * 100)}%`,
              backgroundColor: full ? ds.tones.warning.ink : ds.colors.primary,
            },
          ]}
        />
      </View>
    </View>
  );
}

type ActionsProps = Pick<Props, 'event' | 'busy' | 'onRegister' | 'onCancel'> & {
  full: boolean;
};

/** The one thing the resident can do: register, join the waitlist, or give the place up. */
function Actions({ event, full, busy, onRegister, onCancel }: ActionsProps) {
  const status = event.myRegistration?.status ?? null;
  if (status === 'REGISTERED' || status === 'WAITLISTED') {
    const registered = status === 'REGISTERED';
    return (
      <View style={styles.actions}>
        <StatusChip tone={registered ? 'success' : 'warning'}>
          {registered ? 'You’re registered' : 'On the waitlist'}
        </StatusChip>
        <Button
          tone="outline"
          size="sm"
          onPress={onCancel}
          disabled={busy}
          accessibilityLabel={
            registered
              ? `Cancel registration for ${event.title}`
              : `Leave the waitlist for ${event.title}`
          }
        >
          {registered ? 'Cancel' : 'Leave'}
        </Button>
      </View>
    );
  }
  // Full is not closed: the server puts the resident on the waitlist.
  return (
    <Button
      tone={full ? 'outline' : 'primary'}
      fullWidth
      onPress={onRegister}
      loading={busy}
      disabled={busy}
      accessibilityLabel={
        full ? `Join the waitlist for ${event.title}` : `Register for ${event.title}`
      }
    >
      {full ? 'Join the waitlist' : 'Register'}
    </Button>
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
  const taken = event.registrationCount ?? 0;
  const capacity = event.capacity ?? null;
  const full = capacity != null && taken >= capacity;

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
          <Places taken={taken} capacity={capacity} />
        ) : null}

        {past ? null : (
          <Actions
            event={event}
            full={full}
            busy={busy}
            onRegister={onRegister}
            onCancel={onCancel}
          />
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
  places: { gap: 6 },
  track: { height: 6, borderRadius: 9999, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 9999 },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
});
