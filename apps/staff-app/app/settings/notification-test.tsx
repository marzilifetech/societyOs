/**
 * Settings → Notifications → Test my notifications.
 *
 * A real push through the server to every phone this staff member has
 * registered — the way gate, task and emergency alerts travel — with each
 * phone's answer in plain words (POST /v1/notifications/test;
 * docs/guidelines/NOTIFICATIONS.md). The logic and the words are shared with
 * resident-app (@societyos/mobile-core); the layout is the design system's
 * NotificationSelfTest.
 *
 * The old "Send a test" fired a LOCAL notification, which proved only that
 * the phone can draw one.
 */
import * as Notifications from 'expo-notifications';
import { router, Stack as RouterStack } from 'expo-router';
import { useColorScheme } from 'nativewind';
import { useTranslation } from 'react-i18next';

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

import { api } from '../../src/lib/api';
import i18nInstance from '../../src/lib/i18n';
import { openAppNotificationSettings } from '../../src/lib/native-notifications';
import { registerForPushNotifications } from '../../src/lib/notifications';
import { requestPermission } from '../../src/lib/permissions';

const deps: SelfTestDeps = {
  getPermission: async () => {
    const { status, canAskAgain } = await Notifications.getPermissionsAsync();
    return { status, canAskAgain };
  },
  requestPermission: async () => (await requestPermission('notifications')).granted,
  // Forced: the server may have dropped this phone since it was confirmed.
  register: () => registerForPushNotifications({ force: true }),
  currentToken: async () => {
    const token = await Notifications.getDevicePushTokenAsync();
    return typeof token.data === 'string' ? token.data : null;
  },
  sendTest: () => api.post<{ devices: SelfTestDevice[] }>('/notifications/test'),
  log: (message, err) => console.warn(message, err),
};

export default function NotificationTestScreen() {
  const { colorScheme } = useColorScheme();
  const { i18n } = useTranslation(undefined, { i18n: i18nInstance });
  // The app root does not provide the design system yet (DESIGN-SYSTEM.md
  // §14), so this screen provides its own: dark mode for night duty, and the
  // reader's language so Indic scripts get their face and taller lines.
  return (
    <TokensProvider scheme={colorScheme === 'dark' ? 'dark' : 'light'} language={i18n.language}>
      <RouterStack.Screen options={{ headerShown: false }} />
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
    app: 'staff',
    // Running again asks the OS — describeSelfTest offers this only while it still can.
    onTurnOn: run,
    onOpenSettings: () => {
      void openAppNotificationSettings();
    },
  });

  return (
    <Screen header={<ScreenHeader title="Test my notifications" onBack={() => router.back()} />}>
      <Stack gap="lg">
        <Text variant="body">
          We will send a real notification to every phone you use the staff app on — the same way
          gate, task and emergency alerts travel — and show what happened on each.
        </Text>
        <NotificationSelfTest {...view} running={test.running} onRun={run} />
      </Stack>
    </Screen>
  );
}
