/**
 * Settings → Test my notifications.
 *
 * A real push through the server to every phone this resident has registered
 * — the way visitor and emergency alerts travel — with each phone's answer in
 * plain words (POST /v1/notifications/test; docs/guidelines/NOTIFICATIONS.md).
 * The logic and the words are shared with staff-app (@societyos/mobile-core);
 * the layout is the design system's NotificationSelfTest.
 *
 * It used to fire a LOCAL notification, which proved only that the phone can
 * draw one, and it printed the whole push token, which is a credential.
 */
import * as Notifications from 'expo-notifications';
import { Redirect, router } from 'expo-router';
import { useEffect, useState } from 'react';

import {
  NotificationSelfTest,
  Screen,
  ScreenHeader,
  Stack,
  Text,
  TokensProvider,
} from '@marzi/ui-native';

import {
  describeSelfTest,
  usePushSelfTest,
  type SelfTestDeps,
  type SelfTestDevice,
} from '@societyos/mobile-core';

import { getSmsRetrieverHash } from '../../src/hooks/useSmsOtpAutoRead';
import { api } from '../../src/lib/api';
import { UNFINISHED_SCREENS_ENABLED } from '../../src/lib/features';
import {
  ensureAndroidChannels,
  ensurePermission,
  openNotificationSettings,
  registerDeviceToken,
} from '../../src/lib/push';
import { useAccessibilityStore } from '../../src/store/accessibility.store';

const deps: SelfTestDeps = {
  getPermission: async () => {
    const { status, canAskAgain } = await Notifications.getPermissionsAsync();
    return { status, canAskAgain };
  },
  requestPermission: ensurePermission,
  register: async () => {
    await ensureAndroidChannels();
    // Forced: the server may have dropped this phone since it was confirmed.
    return registerDeviceToken({ force: true });
  },
  currentToken: async () => {
    const token = await Notifications.getDevicePushTokenAsync();
    return typeof token.data === 'string' ? token.data : null;
  },
  sendTest: () => api.post<{ devices: SelfTestDevice[] }>('/notifications/test'),
  log: (message, err) => console.warn(message, err),
};

// Off on iOS until iPhones receive pushes (the APNs key) — src/lib/features.ts.
export default function NotificationTestRoute() {
  if (!UNFINISHED_SCREENS_ENABLED) return <Redirect href={'/(tabs)' as never} />;
  return <NotificationTestScreen />;
}

function NotificationTestScreen() {
  const senior = useAccessibilityStore((s) => s.seniorMode);
  // The app root does not provide the design system yet (DESIGN-SYSTEM.md
  // §14), so this screen provides its own, and follows senior mode.
  return (
    <TokensProvider scale={senior ? 'senior' : 'default'}>
      <SelfTest />
    </TokensProvider>
  );
}

function SelfTest() {
  const test = usePushSelfTest(deps);
  const run = () => {
    void test.run();
  };
  const view = describeSelfTest(test.result, {
    running: test.running,
    app: 'resident',
    // Running again asks the OS — describeSelfTest offers this only while it still can.
    onTurnOn: run,
    onOpenSettings: () => {
      void openNotificationSettings();
    },
  });
  const smsHash = useSmsHash();

  return (
    <Screen header={<ScreenHeader title="Test my notifications" onBack={() => router.back()} />}>
      <Stack gap="lg">
        <Text variant="body">
          We will send a real notification to every phone you use Marzi on — the same way visitor
          and emergency alerts travel — and show what happened on each.
        </Text>
        <NotificationSelfTest {...view} running={test.running} onRun={run} />
        {smsHash ? (
          // Build-specific (package + signing key): support reads it from the
          // copy residents actually installed. It cannot be computed off-device.
          <Text variant="caption" tone="muted">
            For support — SMS code for this build: {smsHash}
          </Text>
        ) : null}
      </Stack>
    </Screen>
  );
}

function useSmsHash(): string | null {
  const [hash, setHash] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    getSmsRetrieverHash()
      .then((value) => {
        if (live) setHash(value);
      })
      .catch((err: unknown) => console.warn('[notification-test] no SMS hash', err));
    return () => {
      live = false;
    };
  }, []);
  return hash;
}
