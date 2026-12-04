/**
 * Settings → Notifications → Test my notifications.
 *
 * Before: "Send a test" fired a LOCAL notification — proof only that the
 * phone can draw one, never that the server, Firebase or Apple can reach a
 * guard on night duty.
 *
 * What would make these fail:
 *  - going back to a local notification, or skipping the server test;
 *  - sending before re-registering this phone with `force` (the in-process
 *    cache would skip it, and the server may have dropped the row);
 *  - sending while notifications are off, or a "Turn on" the OS will ignore;
 *  - the screen ignoring dark mode (staff's night setting) or Hindi's taller
 *    lines.
 */

import { fireEvent, render, screen } from '@testing-library/react-native';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { StyleSheet } from 'react-native';

import { palettes } from '@marzi/tokens/native';

jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);

const mockScheme = { colorScheme: 'light' as 'light' | 'dark' };
jest.mock('nativewind', () => ({ useColorScheme: () => mockScheme }));

const mockI18n = { language: 'en' };
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: mockI18n }),
}));

jest.mock('expo-notifications', () => ({
  getPermissionsAsync: jest.fn(),
  getDevicePushTokenAsync: jest.fn(),
  scheduleNotificationAsync: jest.fn(),
}));

jest.mock('../src/lib/api', () => ({ api: { post: jest.fn() } }));
jest.mock('../src/lib/notifications', () => ({
  registerForPushNotifications: jest.fn().mockResolvedValue('token'),
}));
jest.mock('../src/lib/permissions', () => ({
  requestPermission: jest.fn().mockResolvedValue({ outcome: 'denied', granted: false }),
}));
jest.mock('../src/lib/native-notifications', () => ({
  openAppNotificationSettings: jest.fn().mockResolvedValue(undefined),
}));

import NotificationTestScreen from '../app/settings/notification-test';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';
import { api } from '../src/lib/api';
import { openAppNotificationSettings } from '../src/lib/native-notifications';
import { registerForPushNotifications } from '../src/lib/notifications';

const post = api.post as jest.Mock;
const permissions = Notifications.getPermissionsAsync as jest.Mock;
const intro = () => StyleSheet.flatten(screen.getByText(/real notification/).props.style);

beforeEach(() => {
  jest.clearAllMocks();
  mockScheme.colorScheme = 'light';
  mockI18n.language = 'en';
  permissions.mockResolvedValue({ status: 'granted', canAskAgain: true });
  (Notifications.getDevicePushTokenAsync as jest.Mock).mockResolvedValue({
    type: 'android',
    data: 'fcm-token-of-this-guard-phone-def456',
  });
  post.mockResolvedValue({
    devices: [{ tokenSuffix: 'def456', provider: 'fcm', appType: 'staff', ok: true }],
  });
});

it('sends a real push through the server after re-registering this phone — not a local one', async () => {
  render(<NotificationTestScreen />);
  fireEvent.press(screen.getByRole('button', { name: 'Send a test notification' }));

  expect(await screen.findByText('Sent to this phone')).toBeTruthy();
  expect(registerForPushNotifications).toHaveBeenCalledWith({ force: true });
  expect(post).toHaveBeenCalledWith('/notifications/test');
  expect((registerForPushNotifications as jest.Mock).mock.invocationCallOrder[0]).toBeLessThan(
    post.mock.invocationCallOrder[0],
  );
  expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
});

it('notifications off for good: no test is sent, and the action opens settings', async () => {
  permissions.mockResolvedValue({ status: 'denied', canAskAgain: false });
  render(<NotificationTestScreen />);
  fireEvent.press(screen.getByRole('button', { name: 'Send a test notification' }));

  expect(await screen.findByText('Notifications are turned off')).toBeTruthy();
  fireEvent.press(screen.getByText('Open notification settings'));
  expect(openAppNotificationSettings).toHaveBeenCalledTimes(1);
  expect(post).not.toHaveBeenCalled();
});

const atRoot = () => (
  <DesignSystemRoot fontsReady>
    <NotificationTestScreen />
  </DesignSystemRoot>
);

it('follows dark mode from the app root — night duty', () => {
  mockScheme.colorScheme = 'dark';
  render(atRoot());
  expect(intro().color).toBe(palettes.dark.foreground);
});

it('gives Hindi its taller lines, from the app root', () => {
  const { unmount } = render(atRoot());
  const latin = intro().lineHeight as number;
  unmount();
  mockI18n.language = 'hi';
  render(atRoot());
  expect(intro().lineHeight).toBeGreaterThan(latin);
});

it('back goes back', () => {
  render(<NotificationTestScreen />);
  fireEvent.press(screen.getByLabelText('Go back'));
  expect(router.back).toHaveBeenCalledTimes(1);
});
