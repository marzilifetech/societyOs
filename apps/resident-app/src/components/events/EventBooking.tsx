import { StyleSheet, View } from 'react-native';

import { plural } from '@marzi/ui-core';
import { Button, ConfirmDialog, StatusChip, Text, useDesignSystem } from '@marzi/ui-native';

import type { SocietyEvent } from '../../lib/events';

// The booking parts of a society event, shared by the Events tab and the
// event page so the two can never disagree about what a resident may do.

function placesLabel(taken: number, capacity: number): string {
  if (taken < capacity) return `${taken} of ${plural(capacity, 'place')} taken`;
  return capacity === 1 ? 'The only place is taken' : `All ${capacity} places are taken`;
}

/** "12 of 40 places taken", in words and as a bar. */
export function EventPlaces({ taken, capacity }: { taken: number; capacity: number }) {
  const ds = useDesignSystem();
  const full = taken >= capacity;
  return (
    <View style={styles.places}>
      <Text variant="label" tone="muted">
        {placesLabel(taken, capacity)}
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

/** The server waitlists a registration once confirmed places reach capacity. */
export function isFull(event: SocietyEvent): boolean {
  return event.capacity != null && (event.registrationCount ?? 0) >= event.capacity;
}

type ActionsProps = {
  event: SocietyEvent;
  /** A register or cancel for this event is in flight. */
  busy: boolean;
  onRegister: () => void;
  /** Gives up a place or leaves the waitlist. Ask first (LeaveEventDialog). */
  onCancel: () => void;
};

/** The one thing a resident can do about an upcoming event. */
export function EventActions({ event, busy, onRegister, onCancel }: ActionsProps) {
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
  const full = isFull(event);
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

type LeaveProps = {
  /** The event being given up; null hides the dialog. */
  event: SocietyEvent | null;
  onConfirm: (event: SocietyEvent) => void;
  onCancel: () => void;
};

/** Asks before a place is given up, or the waitlist left: one stray tap must not do it. */
export function LeaveEventDialog({ event, onConfirm, onCancel }: LeaveProps) {
  const registered = event?.myRegistration?.status === 'REGISTERED';
  return (
    <ConfirmDialog
      visible={event != null}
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
        if (event) onConfirm(event);
      }}
      onCancel={onCancel}
    />
  );
}

const styles = StyleSheet.create({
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
