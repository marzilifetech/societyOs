import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { radiusRoles, shadows } from '@marzi/tokens/native';
import { Banner, Button, IconButton, Tappable, Text, useDesignSystem } from '@marzi/ui-native';

import { useNotificationBanner } from '../contexts/NotificationContext';
import { appNavigator } from '../lib/navigation';
import {
  actionsForGroup,
  hrefForNotification,
  performNotificationAction,
  visualForNotification,
} from '../lib/notification-routes';
import { useLockStore } from '../store/lock.store';

/** The category icon's circle; a photo takes the same slot. */
const AVATAR = 52;

/**
 * Foreground banner for staff push notifications. Overlays every screen so a
 * task, visitor or SOS alert never gets buried behind the current view. While
 * signed in, the OS banner is suppressed in the foreground (see
 * setupNotificationHandler), so this IS the notification.
 *
 * The tappable content and the action buttons are siblings, not nested: a
 * screen reader treats a pressable as one element, so buttons inside the card
 * could not be reached on their own.
 *
 * Rendered in place, with no entrance animation. It used to spring in from
 * translateY -200; on this app (RN 0.81, old architecture, Android) an Animated
 * value never reaches a view that mounts after its screen's first render, so
 * the banner stayed off-screen and foreground pushes were simply invisible.
 * Proven on device in the resident app, which shares the setup.
 */
export function InAppBanner() {
  const { current, dismiss } = useNotificationBanner();
  const ds = useDesignSystem();
  /** Never above the PIN lock: its actions would act without the PIN. */
  const locked = useLockStore((s) => s.locked);
  const insets = useSafeAreaInsets();
  /** Which action is in flight, so its button can show progress. */
  const [acting, setActing] = useState<string | null>(null);
  /** Set when an action fails, so the banner says so instead of vanishing. */
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    setActing(null);
    setActionError(null);
  }, [current]);

  // A banner already showing when the app locks waits underneath, and comes
  // back on unlock.
  if (!current || locked) return null;

  const handleTap = () => {
    dismiss();
    appNavigator.navigateWhenReady(hrefForNotification(current.type, current.data));
  };

  const actions = current.entityId ? actionsForGroup(current.actionGroup) : null;
  const visual = visualForNotification(current.type);
  const tone = ds.tones[visual.tone];

  /**
   * The banner is dismissed only AFTER the call succeeds, so a failure leaves
   * it on screen with an error instead of pretending the action landed.
   */
  const handleAction = async (actionId: string) => {
    if (!current.entityId || useLockStore.getState().locked) return;
    setActionError(null);
    setActing(actionId);
    try {
      await performNotificationAction(current.actionGroup, actionId, current.entityId);
      dismiss();
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Could not save that. Tap to open.');
    } finally {
      setActing(null);
    }
  };

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.wrap,
        { paddingTop: insets.top + 4, paddingHorizontal: ds.sizes.screenPadding / 2 },
      ]}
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
        <View style={styles.row}>
          <Tappable
            onPress={handleTap}
            accessibilityRole="button"
            accessibilityLabel={`${current.title}. ${current.body}`}
            accessibilityHint="Opens it"
            style={styles.content}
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
          <IconButton icon="close" accessibilityLabel="Dismiss notification" onPress={dismiss} />
        </View>

        {actionError ? (
          <Banner tone="danger" title={actionError} testID="in-app-banner-error" />
        ) : null}

        {actions ? (
          <View style={styles.actions}>
            {actions.map((a) => (
              <View key={a.id} style={styles.action}>
                <Button
                  tone={a.destructive ? 'outline' : 'primary'}
                  fullWidth
                  loading={acting === a.id}
                  disabled={acting !== null && acting !== a.id}
                  onPress={() => handleAction(a.id)}
                  accessibilityLabel={a.label}
                >
                  {a.label}
                </Button>
              </View>
            ))}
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
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 4 },
  content: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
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
});
