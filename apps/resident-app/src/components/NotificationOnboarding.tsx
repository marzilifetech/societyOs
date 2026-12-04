import * as Notifications from 'expo-notifications';

import { useNotificationOnboarding, type OnboardingDeps } from '@societyos/mobile-core';

import {
  ensureAndroidChannels,
  ensurePermission,
  registerDeviceToken,
  setupNotificationCategories,
} from '../lib/push';

/** The resident app's platform calls for the shared onboarding rules. */
const deps: OnboardingDeps = {
  prepare: async () => {
    await ensureAndroidChannels();
    await setupNotificationCategories();
  },
  getPermission: async () => {
    const { status, canAskAgain } = await Notifications.getPermissionsAsync();
    return { status, canAskAgain };
  },
  requestPermission: ensurePermission,
  register: registerDeviceToken,
  // No foreground hook here: app/_layout.tsx already re-registers on every
  // foreground (subscribeToForegroundRegistration) and retries at launch.
  log: (message, err) => {
    if (__DEV__) console.warn(`[push] ${message}`, err);
  },
};

/**
 * Notification setup, run once the user is signed in. Renders nothing.
 *
 * The OS's own dialog, asked once, right after sign-in — the moment the
 * request explains itself. The old custom "may we send you notifications?"
 * modal and the permanent amber strip above every screen are gone. If the
 * resident says no, there is no nagging; recovery lives in Settings →
 * Notifications.
 *
 * The rules (channels first, ask only while the OS can, register whenever
 * granted) live in `@societyos/mobile-core` (notification-onboarding.ts),
 * shared with the staff app.
 */
export function NotificationOnboarding({ active }: { active: boolean }) {
  useNotificationOnboarding(active ? 'signed-in' : null, deps);
  return null;
}
