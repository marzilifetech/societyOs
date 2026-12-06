import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router, type Href } from 'expo-router';
import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { radiusRoles } from '@marzi/tokens/native';
import {
  Banner,
  Button,
  Card,
  Divider,
  ListRow,
  Screen,
  ScreenHeader,
  Skeleton,
  Text,
  useDesignSystem,
  useToast,
} from '@marzi/ui-native';

import { swallow } from '@societyos/mobile-core';

import { useNotificationPermission } from '../../src/hooks/useNotificationPermission';
import { APP_NAME } from '../../src/lib/app-version';
import { UNFINISHED_SCREENS_ENABLED } from '../../src/lib/features';
import {
  ensurePermission,
  openChannelSettings,
  openNotificationSettings,
  registerWithRetry,
} from '../../src/lib/push';

type IoniconName = keyof typeof Ionicons.glyphMap;

type Link = {
  icon: IoniconName;
  label: string;
  sub: string;
  danger?: boolean;
  onPress: () => Promise<void> | void;
};

const back = () => (router.canGoBack() ? router.back() : router.replace('/settings'));

/**
 * Notification setup. Reached from Settings, or when a resident says alerts are
 * not arriving — never pushed at them unprompted.
 *
 * Design rule: every action here hands off to a REAL OS screen rather than
 * describing where to tap. The old version spelled out paths like
 * "Settings → Apps → … → Battery → Unrestricted", which are Pixel wording and
 * do not exist on the MIUI / ColorOS / FuntouchOS skins most residents run, so
 * people went hunting for options their phone does not have. Anything we cannot
 * deep-link to reliably does not belong on this screen.
 */
export default function NotificationSetupScreen() {
  const ds = useDesignSystem();
  const toast = useToast();
  const { status, refresh } = useNotificationPermission();
  const [busy, setBusy] = useState(false);
  const mounted = useRef(true);
  useEffect(
    () => () => {
      mounted.current = false;
    },
    [],
  );
  const granted = status === 'granted';

  /** Opens an OS settings screen; one that will not open is said so. */
  const openOs = useCallback(
    async (open: () => Promise<void>) => {
      try {
        await open();
      } catch (err) {
        console.warn('[notifications] could not open the settings screen', err);
        toast.show({
          tone: 'danger',
          message: 'We could not open your phone’s settings. Please try again.',
        });
      }
    },
    [toast],
  );

  const allow = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    try {
      // 'denied' is terminal: the OS will not show its dialog again, so the
      // only route left is the settings screen. 'undetermined' still gets the
      // native prompt, which is always nicer than sending someone into Settings.
      if (status === 'denied') {
        await openOs(openNotificationSettings);
        return;
      }
      let ok = false;
      try {
        ok = await ensurePermission();
      } catch (err) {
        console.warn('[notifications] permission request failed', err);
      }
      if (ok) {
        void swallow(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success));
        // Register this phone now, retrying a failed attempt: it used to wait
        // for the next cold start, and a bad connection then meant no alerts.
        void registerWithRetry({ isCancelled: () => !mounted.current });
      } else {
        await openOs(openNotificationSettings);
      }
    } finally {
      if (mounted.current) setBusy(false);
      void refresh();
    }
  }, [busy, status, refresh, openOs]);

  const icon = (name: IoniconName, danger = false) => (
    <View
      style={[
        styles.iconCircle,
        { backgroundColor: danger ? ds.tones.danger.surface : ds.colors['band-subtle'] },
      ]}
    >
      <Ionicons
        name={name}
        size={20}
        color={danger ? ds.tones.danger.ink : ds.colors['primary-ink']}
      />
    </View>
  );

  const links = (items: Link[]) => (
    <Card padding="none">
      {items.map((item, i) => (
        <Fragment key={item.label}>
          {i > 0 ? <Divider /> : null}
          <ListRow
            title={item.label}
            subtitle={item.sub}
            leading={icon(item.icon, item.danger)}
            trailing="chevron"
            onPress={() => {
              void swallow(() => Haptics.selectionAsync());
              void item.onPress();
            }}
          />
        </Fragment>
      ))}
    </Card>
  );

  // Fine-tuning only helps once alerts can arrive, so it is hidden while
  // permission is off rather than shown as dead rows.
  const fineTune: Link[] = [
    {
      icon: 'notifications-outline',
      label: 'All notification settings',
      sub: 'Sounds, badges and lock-screen preview',
      onPress: () => openOs(openNotificationSettings),
    },
    ...(Platform.OS === 'android'
      ? [
          {
            icon: 'alert-circle-outline' as const,
            label: 'Emergency alerts',
            sub: 'Make SOS ring even in Do Not Disturb',
            danger: true,
            onPress: () => openOs(() => openChannelSettings('emergency_sos')),
          },
          {
            icon: 'people-outline' as const,
            label: 'Visitors & deliveries',
            sub: 'Someone at your gate needs approval',
            onPress: () => openOs(() => openChannelSettings('deliveries')),
          },
          {
            icon: 'megaphone-outline' as const,
            label: 'Notices & community',
            sub: 'Society announcements',
            onPress: () => openOs(() => openChannelSettings('community')),
          },
        ]
      : []),
  ];

  const stillNot: Link[] = [
    // The test screen is off on iOS (it redirects home), so its row is too.
    ...(UNFINISHED_SCREENS_ENABLED
      ? [
          {
            icon: 'flask-outline' as const,
            label: 'Test my notifications',
            sub: 'Confirm alerts reach this phone',
            onPress: () => router.push('/settings/notification-test' as Href),
          },
        ]
      : []),
    {
      icon: 'options-outline',
      label: 'Choose what you get alerted about',
      sub: 'Turn individual alert types on or off',
      onPress: () => router.push('/settings/notifications'),
    },
  ];

  let statusCard;
  if (status === 'unknown') {
    // The check has not answered: never flash "off" at someone whose alerts work.
    statusCard = <Skeleton height={120} radius={radiusRoles.card} />;
  } else if (granted) {
    statusCard = (
      <Banner
        tone="success"
        title="Notifications are on"
        body="You will hear about visitors, deliveries and emergencies."
      />
    );
  } else {
    statusCard = (
      <View style={styles.section}>
        <Banner
          tone="warning"
          title="Notifications are off"
          body={
            status === 'denied'
              ? 'Your phone is blocking every alert from this app, including emergencies. Only your phone’s settings can turn them back on.'
              : 'Right now your phone is blocking every alert from this app, including emergencies.'
          }
        />
        <Button
          icon="notifications-outline"
          fullWidth
          loading={busy}
          disabled={busy}
          onPress={() => void allow()}
        >
          {status === 'denied' ? 'Turn on in phone settings' : 'Turn on notifications'}
        </Button>
      </View>
    );
  }

  return (
    <Screen
      header={
        <ScreenHeader
          variant="large"
          title="Notification setup"
          subtitle={
            granted
              ? `${APP_NAME} can alert you. Fine-tune what you hear below.`
              : 'Two taps and you will never miss a visitor at your gate.'
          }
          onBack={back}
        />
      }
    >
      {statusCard}

      {granted ? (
        <View style={styles.section}>
          <Text variant="overline" tone="muted">
            Fine-tune
          </Text>
          {links(fineTune)}
          <Text variant="caption" tone="muted">
            These open your phone’s own settings, so the choices stick even if you reinstall.
          </Text>
        </View>
      ) : null}

      <View style={styles.section}>
        <Text variant="overline" tone="muted">
          Still not arriving?
        </Text>
        {links(stillNot)}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { gap: 8 },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: radiusRoles.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
