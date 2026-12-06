import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Notifications from 'expo-notifications';
import { router, Stack, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { radiusRoles } from '@marzi/tokens/native';
import type { StatusTone } from '@marzi/ui-core';
import {
  Badge,
  Banner,
  Button,
  Card,
  ListRow,
  Skeleton,
  StatusChip,
  SwitchRow,
  Tappable,
  Text,
  useDesignSystem,
  useToast,
} from '@marzi/ui-native';

import { swallow } from '@societyos/mobile-core';

import { RowIcon, SettingsGroup } from '../../src/components/settings/SettingsGroup';
import { AppHeader } from '../../src/components/ui/AppHeader';
import i18nInstance from '../../src/lib/i18n';
import {
  DIAGNOSTIC_CHANNELS,
  areNotificationsEnabled,
  getChannelStatus,
  nativeNotificationsAvailable,
  openAppNotificationSettings,
  openChannelSettings,
  isIgnoringBatteryOptimizations,
  openBatteryOptimizationSettings,
  openAutostartSettings,
  needsAutostartStep,
  type ChannelStatus,
} from '../../src/lib/native-notifications';
import {
  fetchNotificationPreferences,
  updateNotificationPreferences,
  registerForPushNotifications,
  type NotificationPreference,
} from '../../src/lib/notifications';

const PREFS_KEY = ['notification-preferences'];

/**
 * Android importance values worth naming. Anything at or above HIGH pops a
 * heads-up banner; DEFAULT lands silently in the tray; NONE means the user
 * switched that specific alert type off.
 */
const IMPORTANCE_NONE = 0;
const IMPORTANCE_HIGH = 4;

type Health = 'ok' | 'partial' | 'off' | 'checking';

export default function NotificationsSettingsScreen() {
  const { t } = useTranslation(undefined, { i18n: i18nInstance });
  const ds = useDesignSystem();
  const queryClient = useQueryClient();
  const toast = useToast();

  const [osEnabled, setOsEnabled] = useState<boolean | null>(null);
  const [permission, setPermission] = useState<Notifications.PermissionStatus | null>(null);
  const [channels, setChannels] = useState<ChannelStatus[]>([]);
  const [batteryExempt, setBatteryExempt] = useState<boolean | null>(null);

  /**
   * Re-read the real OS state every time the screen regains focus. This is the
   * whole point of the screen: the user leaves to flip a system toggle and
   * comes back, and the status must reflect what they just did rather than a
   * stale snapshot from mount.
   */
  const refreshOsState = useCallback(async () => {
    const [perm, enabled, chans, exempt] = await Promise.all([
      swallow(async () => (await Notifications.getPermissionsAsync()).status).then(
        (status) => status ?? null,
      ),
      areNotificationsEnabled(),
      getChannelStatus(),
      isIgnoringBatteryOptimizations(),
    ]);
    setPermission(perm);
    setOsEnabled(enabled);
    setChannels(chans);
    setBatteryExempt(exempt);
  }, []);

  useFocusEffect(
    useCallback(() => {
      void refreshOsState();
    }, [refreshOsState]),
  );

  const {
    data: prefs,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: PREFS_KEY,
    queryFn: fetchNotificationPreferences,
  });

  const mutation = useMutation({
    mutationFn: (next: NotificationPreference) =>
      updateNotificationPreferences([{ category: next.key, enabled: next.enabled }]),
    // Optimistic toggle — flip locally, roll back on failure.
    onMutate: async (next) => {
      await queryClient.cancelQueries({ queryKey: PREFS_KEY });
      const prev = queryClient.getQueryData<NotificationPreference[]>(PREFS_KEY);
      queryClient.setQueryData<NotificationPreference[]>(PREFS_KEY, (cur) =>
        (cur ?? []).map((p) => (p.key === next.key ? { ...p, enabled: next.enabled } : p)),
      );
      return { prev };
    },
    onError: (_err, _next, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(PREFS_KEY, ctx.prev);
      toast.show({ message: t('settings.notificationUpdateFailed'), tone: 'danger' });
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: PREFS_KEY });
    },
  });

  const byId = new Map(channels.map((c) => [c.id, c]));
  const trackedChannels = DIAGNOSTIC_CHANNELS.map((d) => ({ ...d, status: byId.get(d.id) }));
  const mutedChannels = trackedChannels.filter(
    (c) => c.status && (c.status.blocked || c.status.groupBlocked),
  );

  const granted = permission === 'granted';
  const allowedByOs = osEnabled !== false;

  let health: Health = 'ok';
  if (permission === null) health = 'checking';
  else if (!granted || !allowedByOs) health = 'off';
  else if (mutedChannels.length > 0) health = 'partial';

  const handleEnable = async () => {
    // `undetermined` is the only state where the OS will still show its own
    // dialog. Once denied, Android 13+ silently ignores the request, so the
    // honest action is to send the user to system settings instead of firing a
    // prompt that visibly does nothing.
    if (permission === 'undetermined') {
      await registerForPushNotifications();
      await refreshOsState();
      return;
    }
    await openAppNotificationSettings();
  };

  const handleAutostart = async () => {
    const opened = await openAutostartSettings();
    if (!opened) {
      toast.show({
        message:
          'Open Settings → Apps → Marzi Staff and turn on “Auto-start” or “Allow background activity”.',
        tone: 'info',
        durationMs: 8000,
      });
    }
  };

  const handleReRegister = async () => {
    const token = await registerForPushNotifications({ force: true });
    toast.show(
      token
        ? { message: 'This phone is registered to receive alerts.', tone: 'success' }
        : {
            message:
              'Couldn’t register this phone. Check that notifications are allowed and you are online, then try again.',
            tone: 'danger',
          },
    );
    await refreshOsState();
  };

  return (
    <SafeAreaView
      testID="staff-notification-settings"
      edges={['top']}
      style={[styles.fill, { backgroundColor: ds.colors.background }]}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <AppHeader title={t('settings.notifications')} subtitle="Control what reaches your phone" />

      <ScrollView contentContainerStyle={[styles.content, { padding: ds.sizes.screenPadding }]}>
        <StatusHero
          health={health}
          mutedCount={mutedChannels.length}
          onPrimary={() => void handleEnable()}
          onTest={() => router.push('/settings/notification-test')}
        />

        {/* What you get notified about: the server-side opt-outs. */}
        {isLoading ? <Skeleton height={120} radius={radiusRoles.card} /> : null}
        {isError ? (
          <Banner
            tone="danger"
            title="Your alert choices couldn’t be loaded."
            action={{ label: t('common.retry', 'Try again'), onPress: () => void refetch() }}
          />
        ) : null}
        {prefs && prefs.length > 0 ? (
          <SettingsGroup title="What you get notified about">
            {prefs.map((p) =>
              p.mutable ? (
                <SwitchRow
                  key={p.key}
                  label={p.label}
                  description={p.description || undefined}
                  value={p.enabled}
                  disabled={mutation.isPending}
                  onValueChange={(v) => mutation.mutate({ ...p, enabled: v })}
                />
              ) : (
                // A force-on category can't be switched off. A disabled switch
                // reads as broken; a badge reads as deliberate.
                <ListRow
                  key={p.key}
                  title={p.label}
                  subtitle={p.description || undefined}
                  trailing={<Badge tone="neutral">Always on</Badge>}
                />
              ),
            )}
          </SettingsGroup>
        ) : null}

        {/* Per-channel phone settings. Only meaningful once the app itself may
            notify, and only on Android, where channels exist. The most common
            "notifications don't work" report is ONE of these off while the
            app-level permission still reads as granted. */}
        {nativeNotificationsAvailable && granted && allowedByOs ? (
          <SettingsGroup
            title="Alert types on this phone"
            footer="These are your phone’s own settings. Tap a row to change it in Android settings."
          >
            {trackedChannels.map((c) => (
              <ChannelRow
                key={c.id}
                label={c.label}
                why={c.why}
                status={c.status}
                onPress={() => void openChannelSettings(c.id)}
              />
            ))}
          </SettingsGroup>
        ) : null}

        {/* Background delivery. The phone's battery manager, not the app, is
            the usual reason an SOS or visitor alert arrives late or never on a
            budget Android phone. Both steps open the system's own screens. */}
        {batteryExempt !== null ? (
          <SettingsGroup title="Keep alerts arriving">
            <ListRow
              leading={
                <RowIcon
                  icon={batteryExempt ? 'checkmark' : 'battery-charging-outline'}
                  tone={batteryExempt ? 'success' : 'warning'}
                />
              }
              title={
                batteryExempt
                  ? 'Battery saver will not delay alerts'
                  : 'Battery saver may delay alerts'
              }
              subtitle={
                batteryExempt
                  ? 'This phone lets Marzi Staff run in the background.'
                  : 'Tap, find Marzi Staff and choose “Don’t optimise” (or “Unrestricted”).'
              }
              trailing="chevron"
              onPress={() => void openBatteryOptimizationSettings()}
            />
            {needsAutostartStep ? (
              <ListRow
                leading={<RowIcon icon="rocket-outline" tone="warning" />}
                title="Allow auto-start"
                subtitle="Your phone stops apps that are swiped away. Turn on auto-start for Marzi Staff so alerts still reach you."
                trailing="chevron"
                onPress={() => void handleAutostart()}
              />
            ) : null}
          </SettingsGroup>
        ) : null}

        <SettingsGroup title="Still not arriving?">
          <ListRow
            leading={<RowIcon icon="settings-outline" />}
            title="Open phone notification settings"
            trailing="chevron"
            onPress={() => void openAppNotificationSettings()}
          />
          <ListRow
            leading={<RowIcon icon="refresh-outline" />}
            title="Re-register this phone for alerts"
            trailing="chevron"
            onPress={() => void handleReRegister()}
          />
        </SettingsGroup>
      </ScrollView>
    </SafeAreaView>
  );
}

/* ────────────────────────────── pieces ────────────────────────────────── */

const HERO: Record<
  Exclude<Health, 'checking'>,
  { tone: StatusTone; icon: keyof typeof Ionicons.glyphMap; title: string; cta: string | null }
> = {
  ok: { tone: 'success', icon: 'checkmark-circle', title: 'Alerts are on', cta: null },
  partial: {
    tone: 'warning',
    icon: 'alert-circle',
    title: 'Some alerts are muted',
    cta: 'Review settings',
  },
  off: {
    tone: 'danger',
    icon: 'notifications-off',
    title: 'Alerts are off',
    cta: 'Turn on alerts',
  },
};

function StatusHero({
  health,
  mutedCount,
  onPrimary,
  onTest,
}: {
  health: Health;
  mutedCount: number;
  onPrimary: () => void;
  /** Opens Test my notifications: a real push through the server, not a local one. */
  onTest: () => void;
}) {
  const ds = useDesignSystem();
  if (health === 'checking') {
    return <Skeleton height={140} radius={radiusRoles.card} />;
  }
  const meta = HERO[health];
  const tone = ds.tones[meta.tone];
  let body = 'You will get gate, task and emergency alerts on this phone.';
  if (health === 'partial') {
    body = `${mutedCount} alert ${mutedCount === 1 ? 'type is' : 'types are'} switched off in your phone settings.`;
  } else if (health === 'off') {
    body =
      'You will miss gate entries, task assignments and emergency alerts until you turn these on.';
  }
  return (
    <Card variant="tinted" tint={meta.tone} padding="lg">
      <View style={styles.hero} accessibilityLiveRegion="polite">
        <Ionicons name={meta.icon} size={28} color={tone.ink} />
        <View style={styles.flex1}>
          <Text variant="headline" style={{ color: tone.ink }}>
            {meta.title}
          </Text>
          <Text variant="body">{body}</Text>
        </View>
      </View>
      <View style={styles.heroActions}>
        {meta.cta ? (
          <Button fullWidth onPress={onPrimary}>
            {meta.cta}
          </Button>
        ) : null}
        <Button fullWidth tone="outline" icon="paper-plane-outline" onPress={onTest}>
          Test my notifications
        </Button>
      </View>
    </Card>
  );
}

const CHANNEL_TONE: Record<string, StatusTone> = {
  On: 'success',
  Silent: 'warning',
  Off: 'danger',
  'Group off': 'danger',
};

function ChannelRow({
  label,
  why,
  status,
  onPress,
}: {
  label: string;
  why: string;
  status?: ChannelStatus;
  onPress: () => void;
}) {
  const ds = useDesignSystem();
  // A channel that does not exist yet is not worth alarming about: it has
  // simply not been created on this build.
  const off = !!status && (status.blocked || status.groupBlocked);
  const quiet = !!status && !off && status.importance < IMPORTANCE_HIGH;
  let state: string | null = null;
  if (status?.groupBlocked) state = 'Group off';
  else if (status && (status.blocked || status.importance === IMPORTANCE_NONE)) state = 'Off';
  else if (quiet) state = 'Silent';
  else if (status) state = 'On';

  return (
    <Tappable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label}${state ? `, ${state}` : ''}. Opens phone settings.`}
      style={[
        styles.channel,
        { minHeight: ds.sizes.listRowMinHeight, paddingHorizontal: ds.sizes.cardPadding },
      ]}
      pressedStyle={{ backgroundColor: ds.colors.muted }}
    >
      <View style={styles.flex1}>
        <Text variant="bodyStrong">{label}</Text>
        <Text variant="caption" tone="muted">
          {why}
        </Text>
      </View>
      {state ? <StatusChip tone={CHANNEL_TONE[state]}>{state}</StatusChip> : null}
      <Ionicons name="chevron-forward" size={18} color={ds.colors['muted-foreground']} />
    </Tappable>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  flex1: { flex: 1 },
  content: { gap: 20 },
  hero: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  heroActions: { gap: 10, marginTop: 16 },
  channel: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
});
