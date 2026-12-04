import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { useEffect } from 'react';
import { Alert, AppState, Platform } from 'react-native';

import { useNotificationOnboarding, type OnboardingDeps } from '@societyos/mobile-core';

import {
  isIgnoringBatteryOptimizations,
  openBatteryOptimizationSettings,
} from '../lib/native-notifications';
import {
  registerForPushNotifications,
  setupNotificationCategories,
  setupAndroidChannels,
  subscribeToTokenRotation,
} from '../lib/notifications';
import { requestPermission } from '../lib/permissions';

const BATTERY_ASKED_KEY = 'battery_exemption_asked_v1';

/**
 * Once per install, after notifications are on: offer to exempt the app from
 * battery optimisation. On the budget Android phones guards carry, an
 * optimised idle app has its pushes held back — an SOS can arrive late.
 */
async function offerBatteryExemptionOnce(): Promise<void> {
  if (Platform.OS !== 'android') return;
  if (await AsyncStorage.getItem(BATTERY_ASKED_KEY)) return;
  if ((await isIgnoringBatteryOptimizations()) !== false) return;
  await AsyncStorage.setItem(BATTERY_ASKED_KEY, '1');
  Alert.alert(
    'Get alerts instantly',
    'Your phone may delay SOS and visitor alerts to save battery. On the next screen, find Marzi Staff and choose "Don\'t optimise". You can change this later in Settings → Notifications.',
    [
      { text: 'Later', style: 'cancel' },
      { text: 'Open settings', onPress: () => void openBatteryOptimizationSettings() },
    ],
  );
}

/** The staff app's platform calls for the shared onboarding rules. */
const deps: OnboardingDeps = {
  prepare: async () => {
    // Channels are also created natively in Application.onCreate
    // (plugins/withNativeNotifications.js); this matters for iOS categories.
    await setupAndroidChannels();
    await setupNotificationCategories();
  },
  getPermission: async () => {
    const { status, canAskAgain } = await Notifications.getPermissionsAsync();
    return { status, canAskAgain };
  },
  requestPermission: async () => (await requestPermission('notifications')).granted,
  // De-duplicated inside: repeating it on every foreground costs no network
  // once it has succeeded, and retries it if it has not.
  register: () => registerForPushNotifications(),
  afterGranted: offerBatteryExemptionOnce,
  // A failed registration (offline at sign-in, a server blip) used to stay
  // failed until the app was killed — for days on an always-on guard phone.
  subscribeForeground: (onActive) => {
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active') onActive();
    });
    return () => sub.remove();
  },
  log: (message, err) => {
    if (__DEV__) console.warn(`[push] ${message}`, err);
  },
};

/**
 * Silent, native-first notification onboarding. Renders NOTHING.
 *
 * The rules — channels first, ask only while the OS can, register whenever
 * granted, never prompt from a foreground check — live in
 * `@societyos/mobile-core` (notification-onboarding.ts), shared with the
 * resident app. Everything after the first ask lives in
 * `app/settings/notifications.tsx`, which the guard opens deliberately.
 *
 * Keyed on the signed-in user, not the process: a shared guard phone signs
 * guards in and out without restarting, and each must get this device
 * registered to THEM.
 */
export function NotificationOnboarding({ userId }: { userId: string | null }) {
  useNotificationOnboarding(userId, deps);

  // FCM can rotate the token mid-session; follow it.
  useEffect(() => {
    if (!userId) return undefined;
    const rotation = subscribeToTokenRotation();
    return () => rotation.remove();
  }, [userId]);

  return null;
}
