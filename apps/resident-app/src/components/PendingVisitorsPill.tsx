import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Animated, Image, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { radiusRoles, shadows } from '@marzi/tokens/native';
import {
  Badge,
  Button,
  Tappable,
  Text,
  useDesignSystem,
  useReducedMotion,
  useToast,
} from '@marzi/ui-native';

import { swallow } from '@societyos/mobile-core';

import { api } from '../lib/api';
import { useAuthStore } from '../store/auth.store';
import { arrivedLine, decisionToast, deliveryPartnerLabel, waitingAtGate } from '../utils/visitor';

type Visitor = {
  id: string;
  name: string;
  phone?: string | null;
  photoUrl?: string | null;
  type?: 'GUEST' | 'DELIVERY';
  deliveryPartner?: string | null;
  approvalStatus?: string | null;
  createdAt: string;
};

type Decision = 'APPROVE' | 'REJECT' | 'LEAVE_AT_SECURITY';
type DecisionResult = { decision?: string | null; applied?: boolean };

const PHOTO = 56;

/**
 * The gate-approval card that floats over every tab while someone waits at
 * the gate for this household: photo, name, and the same three choices, in
 * the same words, as the review screen — so the resident can answer without
 * leaving what they were doing.
 *
 * The newest waiting visitor gets the card; "+N more" leads to the Visitors
 * tab. Only visitors who arrived in the last four hours count — older
 * prompts are answered from the Visitors list. The card body opens the full review. A fresh arrival pulses the card
 * twice, unless the phone asks for reduced motion. The outcome, or a failure,
 * is said in a toast; the card leaves once the gate has the answer.
 *
 * pointerEvents="box-none" on the wrapper lets taps around the card through.
 */
export function PendingVisitorsPill() {
  const ds = useDesignSystem();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const token = useAuthStore((s) => s.token);
  const qc = useQueryClient();
  const pulse = useRef(new Animated.Value(0)).current;
  const lastCount = useRef(0);

  const { data: visitors = [] } = useQuery<Visitor[]>({
    queryKey: ['my-visitors'],
    queryFn: () => api.get<Visitor[]>('/visitors/my'),
    enabled: !!token,
    // The server announces a waiting visitor and each decision on the
    // realtime connection (useRealtime → ['my-visitors']); this poll only
    // covers a dropped connection. It ran every 20 s on every screen.
    refetchInterval: 120_000,
    staleTime: 0,
  });

  // Only those plausibly still at the gate: a prompt never expires, and one
  // from hours ago must not cover every screen (GATE_CARD_WINDOW_MS).
  const pending = waitingAtGate(visitors);
  const count = pending.length;
  const top = pending[0];

  const decide = useMutation<DecisionResult | null, Error, Decision>({
    mutationFn: (action) => api.post<DecisionResult>(`/visitors/${top?.id}/decision`, { action }),
    onMutate: () => {
      void swallow(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium));
    },
    onSuccess: (result) => toast.show(decisionToast(result ?? {})),
    onError: (err) =>
      toast.show({
        tone: 'danger',
        message: err.message || 'Your answer did not reach the gate. Please try again.',
      }),
    onSettled: () => void qc.invalidateQueries({ queryKey: ['my-visitors'] }),
  });

  useEffect(() => {
    if (count > lastCount.current && !reduceMotion) {
      pulse.setValue(0);
      const beat = (toValue: number) =>
        Animated.timing(pulse, { toValue, duration: 240, useNativeDriver: true });
      Animated.sequence([beat(1), beat(0), beat(1), beat(0)]).start();
    }
    lastCount.current = count;
  }, [count, pulse, reduceMotion]);

  if (count === 0 || !top) return null;

  const delivery = top.type === 'DELIVERY';
  const partner = delivery ? deliveryPartnerLabel(top.deliveryPartner) : undefined;
  let kind = 'Guest at the gate';
  if (delivery) kind = partner ? `${partner} delivery` : 'Delivery';
  const name = top.name?.trim() || (delivery ? 'Delivery agent' : 'Visitor');
  // When they came: a prompt left for hours may be for someone who has gone.
  const arrived = arrivedLine(top.createdAt);
  const busy = (d: Decision) => decide.isPending && decide.variables === d;
  const scale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.04] });

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { top: insets.top + 56 }]}>
      <Animated.View style={{ transform: [{ scale }] }}>
        <View
          style={[
            styles.card,
            shadows.cardRaised,
            {
              backgroundColor: ds.colors.card,
              borderColor: ds.tones.warning.border,
              padding: ds.sizes.cardPadding,
              gap: ds.sizes.cardPadding,
            },
          ]}
        >
          <View style={styles.between}>
            <Badge tone={delivery ? 'progress' : 'info'}>{kind}</Badge>
            {count > 1 ? (
              <Button
                tone="ghost"
                size="sm"
                accessibilityLabel={`See all ${count} visitors waiting`}
                onPress={() => router.push('/(tabs)/visitors')}
              >
                {`+${count - 1} more`}
              </Button>
            ) : null}
          </View>

          <Tappable
            accessibilityRole="button"
            accessibilityLabel={`${name}${top.phone ? `, ${top.phone}` : ''}.${
              arrived ? ` ${arrived.replace(' · ', ', ')}.` : ''
            } Opens full details.`}
            onPress={() => router.push(`/visitor/review/${top.id}`)}
            style={styles.identity}
          >
            {top.photoUrl ? (
              <Image source={{ uri: top.photoUrl }} style={styles.photo} />
            ) : (
              <View style={[styles.photo, styles.center, { backgroundColor: ds.colors.muted }]}>
                <Ionicons
                  name={delivery ? 'cube-outline' : 'person-outline'}
                  size={28}
                  color={ds.colors['muted-foreground']}
                />
              </View>
            )}
            <View style={styles.flex1}>
              <Text variant="headline" numberOfLines={1}>
                {name}
              </Text>
              <Text variant="caption" tone="muted" numberOfLines={1}>
                {top.phone || 'Tap for full details'}
              </Text>
              {arrived ? (
                <Text variant="caption" tone="muted" numberOfLines={1}>
                  {arrived}
                </Text>
              ) : null}
            </View>
            <Ionicons name="chevron-forward" size={20} color={ds.colors['muted-foreground']} />
          </Tappable>

          {/* Stacked, full width: every label fits the narrowest phone at
              senior size, and each is a full-height target. Approve first,
              the destructive choice last. */}
          <View style={{ gap: ds.sizes.sectionGap / 2 }}>
            <Button
              size="lg"
              fullWidth
              icon="checkmark-circle-outline"
              loading={busy('APPROVE')}
              disabled={decide.isPending}
              accessibilityLabel={`Let ${name} in`}
              onPress={() => decide.mutate('APPROVE')}
            >
              {delivery ? 'Let them in' : 'Approve entry'}
            </Button>
            {/* Only a delivery can be left at the desk; a guest has no such option. */}
            {delivery ? (
              <Button
                size="lg"
                tone="secondary"
                fullWidth
                icon="cube-outline"
                loading={busy('LEAVE_AT_SECURITY')}
                disabled={decide.isPending}
                onPress={() => decide.mutate('LEAVE_AT_SECURITY')}
              >
                Leave it at security
              </Button>
            ) : null}
            <Button
              size="lg"
              tone="destructive"
              fullWidth
              icon="close-circle-outline"
              loading={busy('REJECT')}
              disabled={decide.isPending}
              accessibilityLabel={`Turn ${name} away`}
              onPress={() => decide.mutate('REJECT')}
            >
              {delivery ? 'Turn away' : 'Deny entry'}
            </Button>
          </View>
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 12, right: 12, zIndex: 50 },
  card: { borderRadius: radiusRoles.panel, borderWidth: 1 },
  between: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  photo: { width: PHOTO, height: PHOTO, borderRadius: radiusRoles.control },
  center: { alignItems: 'center', justifyContent: 'center' },
  flex1: { flex: 1 },
});
