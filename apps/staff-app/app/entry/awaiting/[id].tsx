import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Linking, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { radiusRoles } from '@marzi/tokens/native';
import {
  Badge,
  Banner,
  Button,
  Card,
  IconButton,
  Skeleton,
  Text,
  useDesignSystem,
} from '@marzi/ui-native';

import { flatLabel, unwrapApiEnvelope, type ResidentBrief } from '@societyos/api-client';

import { ErrorCard } from '../../../src/components/ErrorCard';
import { AppHeader } from '../../../src/components/ui/AppHeader';
import { useLiveRefresh } from '../../../src/hooks/useLiveRefresh';
import { api } from '../../../src/lib/api';

type VisitorStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'LEFT_AT_SECURITY';

type VisitorRow = {
  id: string;
  name: string;
  photoUrl: string | null;
  type: 'GUEST' | 'DELIVERY';
  deliveryPartner: string | null;
  approvalStatus: VisitorStatus;
  resident?: ResidentBrief | null;
};

/**
 * The fallback for a dropped realtime connection (the server announces the
 * answer as `visitor:decided`): every 5 s at first, every 15 s after 2 min,
 * stop after 15 — the guard can call instead.
 */
const FAST_POLL_MS = 5000;
const SLOW_POLL_MS = 15_000;
const SLOW_AFTER_MS = 2 * 60_000;
const STOP_AFTER_MS = 15 * 60_000;

const PHOTO_HEIGHT = 280;

const goHome = () => router.replace('/(tabs)' as never);

/**
 * After staff submits an Add Entry, we land here and wait for the resident's
 * answer. The server announces it to this guard's connection the moment it
 * lands (`visitor:decided`), and the screen refetches then; a push arrives
 * too. Polling is only the fallback while the row is PENDING — it was every
 * 2 s, about 60 requests a visitor, when it was the only way to hear.
 */
export default function AwaitingDecisionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const ds = useDesignSystem();

  const startedAt = useRef(Date.now());
  const [waitedLong, setWaitedLong] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setWaitedLong(true), SLOW_AFTER_MS);
    return () => clearTimeout(t);
  }, []);

  const {
    data: visitor,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['visitor-awaiting', id],
    queryFn: async () => {
      // Staff-scoped endpoint — bypasses the resident-ownership check that
      // /visitors/:id would enforce on a guard.
      const raw = await api.get<object>(`/staff/visitors/${id}`);
      return unwrapApiEnvelope<VisitorRow>(raw);
    },
    enabled: !!id,
    // Keeps polling while there is no answer — including when the first load
    // failed. It used to stop as soon as `data` was undefined, leaving a
    // spinner that never resolved.
    refetchInterval: (q) => {
      const data = q.state.data as VisitorRow | undefined;
      if (data && data.approvalStatus !== 'PENDING') return false;
      const waited = Date.now() - startedAt.current;
      if (waited > STOP_AFTER_MS) return false;
      return waited > SLOW_AFTER_MS ? SLOW_POLL_MS : FAST_POLL_MS;
    },
  });
  // Listen while there is no answer yet.
  useLiveRefresh(
    'visitor:decided',
    ['visitor-awaiting', id],
    !visitor || visitor.approvalStatus === 'PENDING',
  );

  // Auto-route back to Home after a final decision lands. Gives the guard a
  // brief moment to read the outcome, then clears the screen — they almost
  // always want to log another entry next.
  useEffect(() => {
    if (!visitor) return;
    if (visitor.approvalStatus === 'PENDING') return;
    const t = setTimeout(goHome, 6000);
    return () => clearTimeout(t);
  }, [visitor]);

  let body;
  if (!visitor && isError && !isLoading) {
    body = (
      <ErrorCard
        message="Couldn’t check the resident’s answer."
        detail="Check your connection. The answer will still reach you."
        onRetry={() => void refetch()}
      />
    );
  } else if (!visitor) {
    body = (
      <View style={[styles.gap, { padding: ds.sizes.screenPadding }]}>
        <Skeleton height={PHOTO_HEIGHT} radius={radiusRoles.card} />
        <Skeleton height={28} width="60%" />
        <Skeleton height={140} radius={radiusRoles.card} />
      </View>
    );
  } else {
    const phone = visitor.resident?.user?.phone;
    const residentName = visitor.resident?.user?.name ?? 'resident';
    const flat = flatLabel(visitor.resident?.flat);
    const callLabel = `Call ${residentName}${flat ? ` (${flat})` : ''}`;
    const decided = visitor.approvalStatus !== 'PENDING';

    body = (
      <ScrollView
        contentContainerStyle={[
          styles.gap,
          { padding: ds.sizes.screenPadding, gap: ds.sizes.sectionGap },
        ]}
      >
        {visitor.photoUrl ? (
          <Image
            source={{ uri: visitor.photoUrl }}
            style={styles.photo}
            resizeMode="cover"
            accessibilityLabel={`Photo of ${visitor.name}`}
          />
        ) : (
          <View style={[styles.photo, styles.centred, { backgroundColor: ds.colors.muted }]}>
            <Ionicons name="person" size={72} color={ds.colors['muted-foreground']} />
          </View>
        )}

        <View style={styles.gapTight}>
          <Text variant="title1">{visitor.name}</Text>
          {visitor.type === 'DELIVERY' && visitor.deliveryPartner ? (
            <Badge tone="warning">{visitor.deliveryPartner}</Badge>
          ) : null}
        </View>

        <Outcome status={visitor.approvalStatus} />

        {!decided && waitedLong && phone ? (
          <View style={styles.gap}>
            <Banner
              tone="warning"
              title="No answer yet"
              body="Their phone may be off or out of signal. Call them instead."
            />
            <Button
              tone="secondary"
              size="lg"
              fullWidth
              icon="call"
              onPress={() => void Linking.openURL(`tel:${phone}`)}
            >
              {callLabel}
            </Button>
          </View>
        ) : null}

        {decided ? (
          <View style={styles.gap}>
            <Button size="lg" fullWidth onPress={() => router.replace('/entry/new' as never)}>
              Add another entry
            </Button>
            <Button tone="outline" fullWidth onPress={goHome}>
              Back to home
            </Button>
          </View>
        ) : null}
      </ScrollView>
    );
  }

  return (
    <SafeAreaView
      testID="staff-entry-awaiting"
      edges={['top']}
      style={[styles.fill, { backgroundColor: ds.colors.background }]}
    >
      <AppHeader
        title="Awaiting resident"
        showBack={false}
        right={
          <IconButton tone="inverse" icon="close" accessibilityLabel="Close" onPress={goHome} />
        }
      />
      {body}
    </SafeAreaView>
  );
}

const OUTCOMES = {
  APPROVED: {
    icon: 'checkmark-circle',
    tone: 'success',
    title: 'Approved',
    sub: 'Let them in.',
  },
  LEFT_AT_SECURITY: {
    icon: 'arrow-down-circle',
    tone: 'warning',
    title: 'Leave at security',
    sub: 'Keep the package at the desk for collection.',
  },
  REJECTED: {
    icon: 'close-circle',
    tone: 'danger',
    title: 'Rejected',
    sub: 'Resident asked to turn them away.',
  },
} as const;

function Outcome({ status }: { status: VisitorStatus }) {
  const ds = useDesignSystem();

  if (status === 'PENDING') {
    return (
      <Card>
        <View style={[styles.centred, styles.gapTight]} accessibilityLiveRegion="polite" accessible>
          <ActivityIndicator color={ds.colors['primary-ink']} size="large" />
          <Text variant="headline">Waiting for resident…</Text>
          <Text variant="body" tone="muted" style={styles.centredText}>
            The resident has been alerted. The answer will appear here by itself.
          </Text>
        </View>
      </Card>
    );
  }

  const o = OUTCOMES[status];
  const tone = ds.tones[o.tone];
  return (
    <View
      accessibilityLiveRegion="polite"
      style={[
        styles.outcome,
        styles.centred,
        { backgroundColor: tone.surface, borderColor: tone.border },
      ]}
    >
      <Ionicons name={o.icon} size={56} color={tone.ink} />
      <Text variant="title2">{o.title}</Text>
      <Text variant="body" style={styles.centredText}>
        {o.sub}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  gap: { gap: 12 },
  gapTight: { gap: 6 },
  centred: { alignItems: 'center', justifyContent: 'center' },
  centredText: { textAlign: 'center' },
  photo: { width: '100%', height: PHOTO_HEIGHT, borderRadius: radiusRoles.card },
  outcome: { gap: 6, padding: 20, borderWidth: 1, borderRadius: radiusRoles.card },
});
