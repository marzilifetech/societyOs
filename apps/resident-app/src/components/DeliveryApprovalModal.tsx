import { Ionicons } from '@expo/vector-icons';
import { useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { useState } from 'react';
import { Image, Modal, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { radiusRoles } from '@marzi/tokens/native';
import { Badge, Banner, Button, Text, useDesignSystem, useToast } from '@marzi/ui-native';

import { swallow } from '@societyos/mobile-core';

import { api } from '../lib/api';
import { decisionToast, deliveryPartnerLabel } from '../utils/visitor';

/**
 * Full-screen takeover for a delivery approval push that arrives while the
 * app is in the FOREGROUND: the courier's photo, who they are from, and the
 * same three choices, in the same words, as the review screen and the
 * floating gate card.
 *
 * Deliberately NOT dismissible:
 *  - No close button, and onRequestClose is a no-op so Android's back
 *    button cannot slip past.
 *  - Each choice is idempotent at the backend: a duplicate tap, or a
 *    competing lock-screen tap, returns the decision that won (see
 *    VisitorService.decide), and the toast says which.
 *  - If the answer cannot be sent, the modal says so where the resident is
 *    looking (a toast would draw beneath a native modal) and offers to try
 *    the same answer again or leave it for the Visitors tab. Never a silent
 *    close.
 *
 * Guest pushes keep using InAppBanner; app/_layout.tsx's
 * ForegroundBannerBridge sends only deliveries here.
 */
export type DeliveryPayload = {
  visitId: string;
  visitorName: string;
  deliveryPartner: string | null;
  photoUrl: string | null;
};

type Decision = 'APPROVE' | 'LEAVE_AT_SECURITY' | 'REJECT';
type DecisionResult = { decision?: string | null; applied?: boolean };

export function DeliveryApprovalModal({
  payload,
  onResolved,
}: {
  payload: DeliveryPayload | null;
  onResolved: () => void;
}) {
  const ds = useDesignSystem();
  const toast = useToast();
  const qc = useQueryClient();
  const [busy, setBusy] = useState<Decision | null>(null);
  const [failed, setFailed] = useState<{ decision: Decision; message: string } | null>(null);

  const close = () => {
    setFailed(null);
    onResolved();
  };

  const submit = async (decision: Decision) => {
    if (!payload || busy) return;
    setBusy(decision);
    setFailed(null);
    void swallow(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium));
    try {
      const result = await api.post<DecisionResult>(`/visitors/${payload.visitId}/decision`, {
        action: decision,
      });
      void swallow(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success));
      void qc.invalidateQueries({ queryKey: ['my-visitors'] });
      void qc.invalidateQueries({ queryKey: ['visitor', payload.visitId] });
      setBusy(null);
      toast.show(decisionToast(result ?? {}));
      close();
    } catch (err) {
      setBusy(null);
      setFailed({
        decision,
        message:
          err instanceof Error && err.message ? err.message : 'Your answer did not reach the gate.',
      });
    }
  };

  const partner = payload ? deliveryPartnerLabel(payload.deliveryPartner) : undefined;
  const name = payload?.visitorName?.trim() || 'the delivery agent';

  return (
    <Modal
      visible={!!payload}
      animationType="slide"
      transparent={false}
      // The resident must decide: Android's back button does nothing here.
      onRequestClose={() => {}}
      statusBarTranslucent
    >
      {payload ? (
        <SafeAreaView
          edges={['top', 'bottom']}
          style={[styles.fill, { backgroundColor: ds.colors.background }]}
        >
          <ScrollView
            contentContainerStyle={[
              styles.content,
              { padding: ds.sizes.screenPadding, gap: ds.sizes.sectionGap },
            ]}
          >
            <View style={styles.header}>
              <Ionicons name="cube-outline" size={22} color={ds.colors['primary-ink']} />
              <Text variant="headline" tone="primary">
                Delivery at the gate
              </Text>
            </View>

            {payload.photoUrl ? (
              <Image
                source={{ uri: payload.photoUrl }}
                style={[styles.photo, { backgroundColor: ds.colors.muted }]}
                resizeMode="cover"
                accessibilityLabel={`Photo of ${name}, taken at the gate`}
              />
            ) : (
              <View style={[styles.photo, styles.center, { backgroundColor: ds.colors.muted }]}>
                <Ionicons name="person-outline" size={88} color={ds.colors['muted-foreground']} />
              </View>
            )}

            <View style={styles.identity}>
              {partner ? <Badge tone="progress">{partner}</Badge> : null}
              <Text variant="title2" numberOfLines={2} style={styles.centerText}>
                {payload.visitorName}
              </Text>
              <Text variant="body" tone="muted" style={styles.centerText}>
                What should we do?
              </Text>
            </View>

            {failed ? (
              <Banner
                tone="danger"
                title="Not sent"
                body={`${failed.message} Your answer can also be given from the Visitors tab.`}
              />
            ) : null}

            <View style={{ gap: ds.sizes.sectionGap / 2 }}>
              {failed ? (
                <>
                  <Button
                    size="lg"
                    fullWidth
                    icon="refresh"
                    onPress={() => void submit(failed.decision)}
                  >
                    Try again
                  </Button>
                  <Button size="lg" tone="outline" fullWidth onPress={close}>
                    Answer later from Visitors
                  </Button>
                </>
              ) : (
                <>
                  <Button
                    size="lg"
                    fullWidth
                    icon="checkmark-circle-outline"
                    loading={busy === 'APPROVE'}
                    disabled={!!busy}
                    accessibilityLabel={`Let ${name} in`}
                    onPress={() => void submit('APPROVE')}
                  >
                    Let them in
                  </Button>
                  <Button
                    size="lg"
                    tone="secondary"
                    fullWidth
                    icon="cube-outline"
                    loading={busy === 'LEAVE_AT_SECURITY'}
                    disabled={!!busy}
                    onPress={() => void submit('LEAVE_AT_SECURITY')}
                  >
                    Leave it at security
                  </Button>
                  <Button
                    size="lg"
                    tone="destructive"
                    fullWidth
                    icon="close-circle-outline"
                    loading={busy === 'REJECT'}
                    disabled={!!busy}
                    accessibilityLabel={`Turn ${name} away`}
                    onPress={() => void submit('REJECT')}
                  >
                    Turn away
                  </Button>
                </>
              )}
            </View>
          </ScrollView>
        </SafeAreaView>
      ) : null}
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { flexGrow: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  photo: { width: '100%', height: 320, borderRadius: radiusRoles.panel },
  center: { alignItems: 'center', justifyContent: 'center' },
  identity: { alignItems: 'center', gap: 6 },
  centerText: { textAlign: 'center' },
});
