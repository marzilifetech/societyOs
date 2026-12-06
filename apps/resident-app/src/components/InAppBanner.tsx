import { Ionicons } from '@expo/vector-icons';
import { useRef } from 'react';
import { Image, PanResponder, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { radiusRoles, shadows } from '@marzi/tokens/native';
import type { StatusTone } from '@marzi/ui-core';
import { Button, Tappable, Text, TextLink, useDesignSystem, useToast } from '@marzi/ui-native';

import {
  useNotificationBanner,
  type BannerNotification,
  classifyBannerType,
  type BannerType,
} from '../contexts/NotificationContext';
import { api } from '../lib/api';
import { appNavigator } from '../lib/deferred-navigation';
import { hrefForNotification } from '../lib/push';

/**
 * Per-category visual: an icon in a tone circle and a top accent bar, both
 * from the design system's status tones. Keyed off the backend category
 * registry (`data.type`), with legacy event names normalised onto the same
 * visuals. Unknown types fall back to the coarse BannerType classifier so
 * banner tint and auto-dismiss timing stay in lockstep with one source of
 * truth.
 */
type BannerVisual = { icon: keyof typeof Ionicons.glyphMap; tone: StatusTone };

const CATEGORY_VISUALS: Record<string, BannerVisual> = {
  visitor_approvals: { icon: 'person', tone: 'progress' },
  visitors_gate: { icon: 'person', tone: 'progress' },
  deliveries: { icon: 'cube', tone: 'info' },
  notices: { icon: 'megaphone', tone: 'progress' },
  notices_urgent: { icon: 'megaphone', tone: 'warning' },
  payments: { icon: 'card', tone: 'success' },
  payments_dues: { icon: 'card', tone: 'success' },
  emergency_sos: { icon: 'alert', tone: 'danger' },
  complaints: { icon: 'chatbubble', tone: 'info' },
  account_auth: { icon: 'shield-checkmark', tone: 'neutral' },
};

const LEGACY_TO_CATEGORY: Record<string, string> = {
  VISITOR_APPROVAL_REQUEST: 'visitor_approvals',
  VISITOR_ARRIVAL: 'visitor_approvals',
  DELIVERY_APPROVAL_REQUEST: 'deliveries',
  PACKAGE_ARRIVED: 'deliveries',
  NOTICE_PUBLISHED: 'notices',
  COMPLAINT_UPDATED: 'complaints',
  SOS_TRIGGERED: 'emergency_sos',
  SOS: 'emergency_sos',
};

const FALLBACK_VISUALS: Record<BannerType, BannerVisual> = {
  MARKETING: { icon: 'megaphone', tone: 'success' },
  DELIVERY: { icon: 'cube', tone: 'warning' },
  EMERGENCY: { icon: 'warning', tone: 'danger' },
};

function visualFor(n: BannerNotification): BannerVisual {
  const key = n.type ?? '';
  return (
    CATEGORY_VISUALS[key] ??
    CATEGORY_VISUALS[LEGACY_TO_CATEGORY[key] ?? ''] ??
    FALLBACK_VISUALS[classifyBannerType(n)]
  );
}

/** The visitor's name from the push, for the confirmation. */
function visitorOf(n: BannerNotification): string {
  const name = n.data.visitorName;
  return typeof name === 'string' && name.trim() ? name.trim() : 'Your visitor';
}

const AVATAR = 52;

/**
 * Foreground rich-notification banner. Sits above all routes — so a visitor
 * approval can pop over any screen the resident is on. Large fonts + high
 * contrast + tinted category icon circle, NoBrokerHood-grade for elderly users.
 *
 * Action buttons: rendered only when the payload carries `actionGroup`. The
 * APPROVE/REJECT taps call the visitor decision endpoint directly so the
 * resident doesn't need to navigate. All actions are idempotent server-side.
 */
export function InAppBanner() {
  const { current, dismiss, waiting, dismissAll } = useNotificationBanner();
  const ds = useDesignSystem();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  // A plain View, no Animated. On this app's React Native setup (0.81, old
  // architecture) an Animated value never reaches a view mounted after its
  // screen's first render — and this banner mounts when a notification
  // arrives. It first sat parked off-screen (spring-in from -200); later the
  // swipe left the value at -200, so every banner after the first was
  // invisible. Nothing here depends on an animation to be seen: swipe up
  // simply dismisses on release.
  const dismissRef = useRef(dismiss);
  dismissRef.current = dismiss;
  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_e, g) => g.dy < -8,
      onPanResponderRelease: (_e, g) => {
        if (g.dy < -50) dismissRef.current();
      },
    }),
  ).current;

  if (!current) return null;

  const href = hrefForNotification(current.type, current.data);

  const handleTap = () => {
    dismiss();
    if (href) appNavigator.navigateWhenReady(href);
  };

  const openInbox = () => {
    dismissAll();
    appNavigator.navigateWhenReady('/notifications');
  };

  const handleAction = async (decision: 'APPROVE' | 'REJECT') => {
    const n = current;
    dismiss();
    // actionGroup is the canonical trigger; older payloads only carried the
    // legacy type, so keep it as a fallback.
    const isVisitorApproval =
      n.actionGroup === 'visitor_approval' || n.type === 'VISITOR_APPROVAL_REQUEST';
    if (!isVisitorApproval || !n.entityId) return;
    const who = visitorOf(n);
    try {
      await api.post(`/visitors/${n.entityId}/decision`, { action: decision });
      toast.show({
        tone: 'success',
        message:
          decision === 'APPROVE'
            ? `${who} is allowed in. The gate has been told.`
            : `${who} won’t be let in. The gate has been told.`,
      });
    } catch (err) {
      // Said, not swallowed: a resident who tapped Approve must not walk away
      // thinking the gate knows when it does not.
      console.warn('[InAppBanner] visitor decision failed', err);
      toast.show({
        tone: 'danger',
        message: 'Your answer didn’t reach the gate. Please open Visitors and try again.',
        action: href
          ? { label: 'Open Visitors', onPress: () => appNavigator.navigateWhenReady(href) }
          : undefined,
      });
    }
  };

  const hasActions = current.actionGroup === 'visitor_approval';
  const visual = visualFor(current);
  const tone = ds.tones[visual.tone];

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.wrap,
        { paddingTop: insets.top + 4, paddingHorizontal: ds.sizes.screenPadding / 2 },
      ]}
      {...pan.panHandlers}
    >
      <View
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        style={[
          styles.card,
          {
            backgroundColor: ds.colors.card,
            borderColor: ds.colors['card-border'],
            padding: ds.sizes.cardPadding,
            gap: ds.sizes.cardPadding * 0.75,
          },
        ]}
      >
        <View style={[styles.accentBar, { backgroundColor: tone.ink }]} />
        <Tappable
          onPress={handleTap}
          accessibilityRole="button"
          accessibilityLabel={`${current.title}. ${current.body}`}
          accessibilityHint={href ? 'Opens it' : undefined}
          style={styles.row}
        >
          {current.imageUrl ? (
            <Image
              source={{ uri: current.imageUrl }}
              style={[styles.avatar, { backgroundColor: ds.colors.muted }]}
            />
          ) : (
            <View style={[styles.avatar, { backgroundColor: tone.surface }]}>
              <Ionicons name={visual.icon} size={ds.sizes.iconMd} color={tone.ink} />
            </View>
          )}
          <View style={styles.body}>
            <Text variant="headline" numberOfLines={1}>
              {current.title}
            </Text>
            <Text variant="body" tone="muted" numberOfLines={2}>
              {current.body}
            </Text>
          </View>
        </Tappable>

        {hasActions ? (
          <View style={styles.actions}>
            <View style={styles.action}>
              <Button
                tone="outline"
                fullWidth
                onPress={() => handleAction('REJECT')}
                accessibilityLabel="Reject visitor"
              >
                Reject
              </Button>
            </View>
            <View style={styles.action}>
              <Button
                fullWidth
                onPress={() => handleAction('APPROVE')}
                accessibilityLabel="Approve visitor"
              >
                Approve
              </Button>
            </View>
          </View>
        ) : null}

        {waiting > 0 ? (
          <View style={styles.more}>
            <TextLink onPress={openInbox} chevron>
              {`+${waiting} more`}
            </TextLink>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 9999,
    elevation: 24,
  },
  card: {
    borderRadius: radiusRoles.panel,
    borderWidth: 1,
    overflow: 'hidden',
    ...shadows.cardRaised,
  },
  accentBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 4,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: {
    width: AVATAR,
    height: AVATAR,
    borderRadius: AVATAR / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { flex: 1, gap: 2 },
  actions: { flexDirection: 'row', gap: 10 },
  action: { flex: 1 },
  more: { alignItems: 'flex-end' },
});
