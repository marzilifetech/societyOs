import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import * as Location from 'expo-location';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Vibration, View } from 'react-native';

import {
  Banner,
  Button,
  Card,
  ChipGroup,
  IconButton,
  Screen,
  ScreenHeader,
  Text,
  useDesignSystem,
} from '@marzi/ui-native';

import { unwrapApiEnvelope } from '@societyos/api-client';

import { ErrorBoundary } from '../../src/components/ErrorBoundary';
import { NoteField } from '../../src/components/sos/NoteField';
import { SosBeacon, type BeaconTone } from '../../src/components/sos/SosBeacon';
import { api } from '../../src/lib/api';
import { callNumber } from '../../src/lib/links';
import { subscribe } from '../../src/lib/socket';
import { useAuthStore } from '../../src/store/auth.store';
import { pickSecurityContact, SOCIETY_CONTACTS_KEY } from '../../src/utils/emergency-contacts';
import {
  SOS_CANCEL_REASONS,
  cancelNote,
  durationLabel,
  locationLabel,
  sosHeading,
  type Coords,
  type SosPhase,
} from '../../src/utils/sos';

// The SOS flow: Emergency alert form → 5-second cancel window → Alert sent
// (live status via socket) → Resolved / Cancelled summaries, with an inline
// cancel-reason step.
//
// API surface: POST /sos/trigger, PATCH /sos/:id/note, PATCH /sos/:id/resolve,
// PATCH /sos/:id/false-alarm; on the shared /events socket the sender gets
// sos:<id>:acknowledged and sos:<id>:closed ({ status: RESOLVED | FALSE_ALARM }).
// The acknowledge event names no responder, so the screen says help is coming
// without saying who. SOS history lives at /medical/sos-history.

/** How long a send may wait for a GPS fix before going out without one. */
const LOCATION_WAIT_MS = 2000;

const wait = (ms: number) =>
  new Promise<null>((resolve) => {
    setTimeout(() => resolve(null), ms);
  });

function toCoords(loc: Location.LocationObject | null | undefined): Coords | null {
  return loc ? { lat: loc.coords.latitude, lng: loc.coords.longitude } : null;
}

/** For side effects whose failure changes nothing for the resident (a buzz, a cached fix). */
const quiet = (what: string) => (err: unknown) => console.warn(`[sos] ${what} failed`, err);

const RECIPIENTS: { label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { label: 'Help desk', icon: 'headset-outline' },
  { label: 'Security gate', icon: 'shield-outline' },
  { label: 'First responders', icon: 'people-outline' },
];

const REASON_OPTIONS = SOS_CANCEL_REASONS.map((r) => ({ value: r, label: r }));

type Failure = { title: string; body: string };
type Profile = { user?: { name?: string }; flat?: { block: string; number: string } };

export default function SosScreen() {
  return (
    <ErrorBoundary>
      <SosScreenInner />
    </ErrorBoundary>
  );
}

function Facts({ rows, title }: { rows: [string, string | null][]; title?: string }) {
  const ds = useDesignSystem();
  const shown = rows.filter((r): r is [string, string] => !!r[1]);
  if (shown.length === 0) return null;
  return (
    <Card padding="lg">
      <View style={{ gap: ds.sizes.sectionGap }}>
        {title ? (
          <Text variant="overline" tone="muted">
            {title}
          </Text>
        ) : null}
        {shown.map(([label, value]) => (
          <View key={label} style={styles.fact}>
            <Text variant="caption" tone="muted">
              {label}
            </Text>
            <Text variant="bodyStrong">{value}</Text>
          </View>
        ))}
      </View>
    </Card>
  );
}

function Recipients() {
  const ds = useDesignSystem();
  const size = ds.sizes.touchTarget;
  return (
    <Card padding="lg">
      <View style={{ gap: ds.sizes.sectionGap }}>
        <Text variant="overline" tone="muted" style={styles.center}>
          Alerts go to
        </Text>
        <View style={styles.recipients}>
          {RECIPIENTS.map((r) => (
            <View key={r.label} style={styles.recipient}>
              <View
                style={[
                  styles.circle,
                  {
                    width: size,
                    height: size,
                    borderRadius: size / 2,
                    backgroundColor: ds.colors.band,
                  },
                ]}
              >
                <Ionicons
                  name={r.icon}
                  size={ds.sizes.iconMd}
                  color={ds.colors['primary-ink']}
                  accessibilityElementsHidden
                  importantForAccessibility="no"
                />
              </View>
              {/* Stretched to the column so a long label wraps inside it. */}
              <Text variant="caption" style={styles.recipientLabel}>
                {r.label}
              </Text>
            </View>
          ))}
        </View>
      </View>
    </Card>
  );
}

function SosScreenInner() {
  const ds = useDesignSystem();

  const [phase, setPhase] = useState<SosPhase>('form');
  const [details, setDetails] = useState('');
  const [countdown, setCountdown] = useState(5);
  const [alertId, setAlertId] = useState<string | null>(null);
  const [acknowledged, setAcknowledged] = useState(false);
  const [busy, setBusy] = useState(false);
  const [coords, setCoords] = useState<Coords | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);

  const [showCancel, setShowCancel] = useState(false);
  const [cancelReason, setCancelReason] = useState<string | null>(null);
  const [cancelComments, setCancelComments] = useState('');

  const times = useRef<{ sentAt?: number; ackAt?: number; endAt?: number }>({});
  // Bumped by every Send and every Cancel: a trigger response that comes back
  // after its send was cancelled (or superseded) must not revive the alert.
  const sendSeq = useRef(0);
  const triggering = useRef(false);
  // Location lookup started with the countdown, so the fix is usually ready
  // by the time the alert goes out.
  const fix = useRef<Promise<Coords | null>>(Promise.resolve(null));
  const lastKnown = useRef<Coords | null>(null);

  const { data: profile } = useQuery({
    queryKey: ['resident-profile'],
    queryFn: () => api.get<Profile>('/residents/me'),
    staleTime: 5 * 60_000,
  });
  const { data: contactsData } = useQuery({
    queryKey: SOCIETY_CONTACTS_KEY,
    queryFn: () => api.get<unknown>('/residents/society/emergency-contacts'),
    staleTime: 30 * 60_000,
  });
  const security = pickSecurityContact(contactsData);

  const name = profile?.user?.name ?? useAuthStore.getState().user?.name ?? 'Resident';
  const flat = profile?.flat ? `${profile.flat.block} - ${profile.flat.number}` : null;

  /**
   * A failure stays on screen (an alert dialog is gone with one tap) and
   * offers a direct call to security when the society has given a number.
   */
  const showFailure = (title: string, message: string) => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(quiet('haptics'));
    const sentence = /[.!?]$/.test(message) ? message : `${message}.`;
    setFailure({
      title,
      body: security ? message : `${sentence} Please call security directly.`,
    });
  };

  // ---- send / cancel / resolve ----------------------------------------------
  const startLocating = () => {
    lastKnown.current = null;
    setCoords(null);
    fix.current = (async () => {
      try {
        let { status } = await Location.getForegroundPermissionsAsync();
        if (status !== 'granted') {
          ({ status } = await Location.requestForegroundPermissionsAsync());
        }
        if (status !== 'granted') return null;
        Location.getLastKnownPositionAsync()
          .then((loc) => {
            lastKnown.current = toCoords(loc);
          })
          .catch(quiet('last known location'));
        const current = toCoords(
          await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }),
        );
        if (current) setCoords(current);
        return current;
      } catch {
        return null; // location is optional
      }
    })();
  };

  const doTrigger = async () => {
    if (triggering.current) return;
    triggering.current = true;
    const seq = sendSeq.current;
    setBusy(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(quiet('haptics'));
    Vibration.vibrate([0, 200, 100, 200]);
    try {
      // Never hold an emergency for GPS: take whatever fix arrives within the
      // cap, else the last known position, else send without coordinates.
      const position =
        (await Promise.race([fix.current, wait(LOCATION_WAIT_MS)])) ?? lastKnown.current;
      if (position) setCoords(position);
      if (seq !== sendSeq.current) return; // cancelled before it went out
      const raw = await api.post<object>('/sos/trigger', position ?? {});
      const alert = unwrapApiEnvelope<{ id: string }>(raw);
      if (seq !== sendSeq.current) {
        // Cancelled while the request was in flight — withdraw the alert it created.
        api
          .patch(`/sos/${alert.id}/false-alarm`, {})
          .catch(() =>
            showFailure(
              'Alert could not be withdrawn',
              'Your SOS reached security before it was cancelled. Please let them know you are safe.',
            ),
          );
        return;
      }
      setAlertId(alert.id);
      times.current.sentAt = Date.now();
      const note = details.trim();
      if (note) api.patch(`/sos/${alert.id}/note`, { note }).catch(quiet('saving the note'));
      setPhase('active');
    } catch (err) {
      if (seq !== sendSeq.current) return;
      Vibration.cancel();
      showFailure(
        'SOS not sent',
        err instanceof Error && err.message ? err.message : 'Could not send SOS.',
      );
      setPhase('form');
    } finally {
      triggering.current = false;
      setBusy(false);
    }
  };

  const doTriggerRef = useRef(doTrigger);
  doTriggerRef.current = doTrigger;

  // Countdown while in the 5-second cancel window; the send fires from the
  // effect below (not inside a state updater, which may run twice).
  useEffect(() => {
    if (phase !== 'sending') return undefined;
    const id = setInterval(() => setCountdown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(id);
  }, [phase]);

  useEffect(() => {
    if (phase === 'sending' && countdown === 0) void doTriggerRef.current();
  }, [phase, countdown]);

  const startSending = () => {
    if (busy) return;
    Haptics.selectionAsync().catch(quiet('haptics'));
    setFailure(null);
    sendSeq.current += 1;
    startLocating();
    setCountdown(5);
    setPhase('sending');
  };
  const cancelSending = () => {
    sendSeq.current += 1;
    Vibration.cancel();
    setPhase('form');
  };

  const markResolved = async () => {
    if (!alertId || busy) return;
    setBusy(true);
    setFailure(null);
    try {
      await api.patch(`/sos/${alertId}/resolve`, {});
      times.current.endAt = Date.now();
      Vibration.cancel();
      setPhase('resolved');
    } catch (err) {
      showFailure(
        'Could not mark as resolved',
        err instanceof Error && err.message ? err.message : 'Please try again.',
      );
    } finally {
      setBusy(false);
    }
  };

  const confirmCancel = async () => {
    if (!alertId || busy) return;
    setBusy(true);
    setFailure(null);
    const note = cancelNote(cancelReason, cancelComments);
    try {
      if (note) {
        await api.patch(`/sos/${alertId}/note`, { note }).catch(quiet('saving the cancel note'));
      }
      await api.patch(`/sos/${alertId}/false-alarm`, {});
      times.current.endAt = Date.now();
      Vibration.cancel();
      setShowCancel(false);
      setPhase('cancelled');
    } catch (err) {
      showFailure(
        'Could not cancel the alert',
        err instanceof Error && err.message ? err.message : 'Your SOS is still active.',
      );
    } finally {
      setBusy(false);
    }
  };

  const backHome = () => {
    Vibration.cancel();
    router.replace('/(tabs)');
  };

  // Live updates for the sender arrive on the shared /events socket (it owns
  // auth, connection and rooms; we only add and remove listeners): mark the
  // alert acknowledged, and close it when security resolves it or marks a
  // false alarm.
  useEffect(() => {
    if (phase !== 'active' || !alertId) return undefined;
    const onAck = () => {
      setAcknowledged(true);
      times.current.ackAt = Date.now();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(quiet('haptics'));
    };
    const onClosed = (payload: unknown) => {
      times.current.endAt = Date.now();
      Vibration.cancel();
      setShowCancel(false);
      setPhase(
        (payload as { status?: string } | null)?.status === 'FALSE_ALARM'
          ? 'cancelled'
          : 'resolved',
      );
    };
    const offAck = subscribe(`sos:${alertId}:acknowledged`, onAck);
    const offClosed = subscribe(`sos:${alertId}:closed`, onClosed);
    return () => {
      offAck();
      offClosed();
    };
  }, [phase, alertId]);

  useEffect(
    () => () => {
      Vibration.cancel();
    },
    [],
  );

  // ---- view -------------------------------------------------------------------
  const { sentAt, ackAt, endAt } = times.current;
  const duration = sentAt && endAt ? endAt - sentAt : undefined;
  const respTime = sentAt && ackAt ? ackAt - sentAt : undefined;
  const heading = sosHeading(phase, countdown, acknowledged);
  const done = phase === 'resolved' || phase === 'cancelled';
  const cancelling = phase === 'active' && showCancel;

  let beaconTone: BeaconTone = 'danger';
  if (phase === 'resolved' || (phase === 'active' && acknowledged)) beaconTone = 'success';
  if (phase === 'cancelled') beaconTone = 'neutral';
  const onFill = ds.colors['destructive-foreground'];
  let beaconGlyph = (
    <Ionicons
      name="alert"
      size={56}
      color={onFill}
      accessibilityElementsHidden
      importantForAccessibility="no"
    />
  );
  if (phase === 'sending') {
    beaconGlyph = (
      <Text
        variant="display"
        style={{ color: onFill }}
        accessibilityLabel={`${countdown} seconds left to cancel`}
      >
        {countdown}
      </Text>
    );
  } else if (done) {
    beaconGlyph = (
      <Ionicons
        name={phase === 'resolved' ? 'checkmark' : 'close'}
        size={56}
        color={onFill}
        accessibilityElementsHidden
        importantForAccessibility="no"
      />
    );
  }

  const header = (
    <ScreenHeader
      variant="compact"
      title="Emergency SOS"
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)'))}
      actions={
        <IconButton
          icon="time-outline"
          accessibilityLabel="View SOS alert history"
          onPress={() => router.push('/medical/sos-history')}
        />
      }
    />
  );

  let footer = (
    <Button size="lg" tone="primary" onPress={backHome}>
      Back to home
    </Button>
  );
  if (phase === 'form') {
    footer = (
      <Button size="lg" tone="destructive" onPress={startSending} loading={busy} disabled={busy}>
        Send alert
      </Button>
    );
  } else if (phase === 'sending') {
    footer = (
      <Button size="lg" tone="outline" onPress={cancelSending}>
        Cancel alert
      </Button>
    );
  } else if (cancelling) {
    footer = (
      <>
        <Button
          size="lg"
          tone="destructive"
          onPress={() => void confirmCancel()}
          loading={busy}
          disabled={busy}
        >
          Yes, cancel alert
        </Button>
        <Button size="lg" tone="outline" onPress={() => setShowCancel(false)} disabled={busy}>
          Keep alert active
        </Button>
      </>
    );
  } else if (phase === 'active') {
    footer = (
      <>
        <Button
          size="lg"
          tone="primary"
          onPress={() => void markResolved()}
          loading={busy}
          disabled={busy}
        >
          Mark as resolved
        </Button>
        <Button size="lg" tone="outline" onPress={() => setShowCancel(true)} disabled={busy}>
          Cancel alert
        </Button>
      </>
    );
  }

  return (
    <Screen header={header} footer={footer}>
      {failure ? (
        <Banner
          tone="danger"
          title={failure.title}
          body={failure.body}
          action={
            security
              ? {
                  label: `Call ${security.label}`,
                  onPress: () =>
                    callNumber(security.phone.replace(/\s/g, ''), `Call ${security.label}`),
                }
              : undefined
          }
        />
      ) : null}

      {/* While choosing a reason, the reasons come first; the beacon waits. */}
      {cancelling ? null : (
        <View style={[styles.center, { gap: ds.sizes.sectionGap / 2 }]}>
          <SosBeacon tone={beaconTone} pulse={phase === 'sending' || phase === 'active'}>
            {beaconGlyph}
          </SosBeacon>
          <Text variant="title1" accessibilityRole="header" style={styles.centerText}>
            {heading.title}
          </Text>
          <Text
            variant="body"
            tone="muted"
            style={styles.centerText}
            accessibilityLiveRegion="polite"
          >
            {heading.subtitle}
          </Text>
        </View>
      )}

      {phase === 'form' || phase === 'sending' ? <Recipients /> : null}

      {phase === 'form' ? (
        <NoteField
          label="Additional details (optional)"
          value={details}
          onChangeText={setDetails}
          placeholder="What is happening? Where are you?"
          maxLength={2000}
        />
      ) : null}

      {cancelling ? (
        <Card padding="lg">
          <View style={{ gap: ds.sizes.sectionGap }}>
            <View style={styles.fact}>
              <Text variant="headline" accessibilityRole="header">
                Why are you cancelling?
              </Text>
              <Text variant="body" tone="muted">
                Your alert stays active until you confirm.
              </Text>
            </View>
            <ChipGroup
              accessibilityLabel="Reason for cancelling"
              options={REASON_OPTIONS}
              value={cancelReason ? [cancelReason as (typeof SOS_CANCEL_REASONS)[number]] : []}
              onChange={([reason]) => setCancelReason(reason ?? null)}
            />
            <NoteField
              label="Anything else? (optional)"
              value={cancelComments}
              onChangeText={setCancelComments}
              placeholder="Security will see this note."
              maxLength={500}
              minHeight={80}
            />
          </View>
        </Card>
      ) : null}

      {phase === 'sending' || (phase === 'active' && !cancelling) ? (
        <Facts
          title="Your information"
          rows={[
            ['Name', name],
            ['Flat', flat],
            ['Location', locationLabel(coords, phase)],
            ['Acknowledged', acknowledged ? `In ${durationLabel(respTime) ?? 'moments'}` : null],
          ]}
        />
      ) : null}

      {done ? (
        <Facts
          rows={[
            ['Alert lasted', durationLabel(duration)],
            ['Response time', durationLabel(respTime)],
          ]}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center' },
  centerText: { textAlign: 'center' },
  fact: { gap: 2 },
  recipients: { flexDirection: 'row', justifyContent: 'space-between' },
  recipient: { flex: 1, alignItems: 'center', gap: 8, paddingHorizontal: 4 },
  recipientLabel: { alignSelf: 'stretch', textAlign: 'center' },
  circle: { alignItems: 'center', justifyContent: 'center' },
});
