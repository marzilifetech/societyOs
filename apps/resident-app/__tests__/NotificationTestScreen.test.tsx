/**
 * Settings → Test my notifications.
 *
 * Before: the screen fired a LOCAL notification, which proves only that the
 * phone can draw one — never that the server, Firebase or Apple can reach it.
 * It also printed the whole push token, which is a credential.
 *
 * What would make these fail:
 *  - going back to a local notification, or skipping the server test;
 *  - sending before re-registering this phone (and trusting the in-process
 *    "already registered" cache — the server may have dropped the row);
 *  - sending while notifications are off, or offering a "Turn on" that the OS
 *    will no longer show (it must open settings);
 *  - the screen ignoring senior mode;
 *  - the whole token on screen again.
 */

import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as Notifications from 'expo-notifications';
import { StyleSheet } from 'react-native';

const mockBack = jest.fn();
jest.mock('expo-router', () => ({
  router: { back: (...args: unknown[]) => mockBack(...args) },
  Redirect: () => null,
}));

const TOKEN = 'fcm-token-of-this-phone-abc123';
jest.mock('expo-notifications', () => ({
  getPermissionsAsync: jest.fn(),
  getDevicePushTokenAsync: jest.fn(),
  scheduleNotificationAsync: jest.fn(),
}));

jest.mock('../src/lib/api', () => ({ api: { post: jest.fn() } }));

jest.mock('../src/lib/push', () => ({
  ensureAndroidChannels: jest.fn().mockResolvedValue(undefined),
  ensurePermission: jest.fn().mockResolvedValue(false),
  openNotificationSettings: jest.fn().mockResolvedValue(undefined),
  registerDeviceToken: jest.fn().mockResolvedValue('registered'),
}));

jest.mock('../src/lib/features', () => ({ UNFINISHED_SCREENS_ENABLED: true }));

jest.mock('../src/hooks/useSmsOtpAutoRead', () => ({
  getSmsRetrieverHash: jest.fn().mockResolvedValue('Hk3Xq9LmP2w'),
}));

import NotificationTestScreen from '../app/settings/notification-test';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';
import { api } from '../src/lib/api';
import { openNotificationSettings, registerDeviceToken } from '../src/lib/push';
import { useAccessibilityStore } from '../src/store/accessibility.store';

const post = api.post as jest.Mock;
const permissions = Notifications.getPermissionsAsync as jest.Mock;

function phone(tokenSuffix: string, ok: boolean, extra: Record<string, unknown> = {}) {
  return { tokenSuffix, provider: 'fcm', appType: 'resident', ok, ...extra };
}

beforeEach(() => {
  jest.clearAllMocks();
  useAccessibilityStore.setState({ seniorMode: false });
  permissions.mockResolvedValue({ status: 'granted', canAskAgain: true });
  (Notifications.getDevicePushTokenAsync as jest.Mock).mockResolvedValue({
    type: 'android',
    data: TOKEN,
  });
  post.mockResolvedValue({ devices: [phone('abc123', true)] });
});

it('sends a real push through the server after re-registering this phone — not a local one', async () => {
  render(<NotificationTestScreen />);
  fireEvent.press(screen.getByRole('button', { name: 'Send a test notification' }));

  expect(await screen.findByText('Sent to this phone')).toBeTruthy();
  expect(registerDeviceToken).toHaveBeenCalledWith({ force: true });
  expect(post).toHaveBeenCalledWith('/notifications/test');
  expect((registerDeviceToken as jest.Mock).mock.invocationCallOrder[0]).toBeLessThan(
    post.mock.invocationCallOrder[0],
  );
  expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
  expect(screen.getByLabelText('This phone. Sent')).toBeTruthy();
});

it('lists each phone, and a failure says what to do', async () => {
  post.mockResolvedValue({
    devices: [
      phone('abc123', false, { reason: 'fcm:registration-token-not-registered' }),
      phone('ios001', true, { provider: 'apns' }),
    ],
  });
  render(<NotificationTestScreen />);
  fireEvent.press(screen.getByRole('button', { name: 'Send a test notification' }));

  expect(await screen.findByText('Not sent to this phone')).toBeTruthy();
  expect(screen.getByText('Your iPhone')).toBeTruthy();
  expect(screen.getByText('fcm:registration-token-not-registered')).toBeTruthy();
});

it('notifications off for good: no test is sent, and the action opens settings', async () => {
  permissions.mockResolvedValue({ status: 'denied', canAskAgain: false });
  render(<NotificationTestScreen />);
  fireEvent.press(screen.getByRole('button', { name: 'Send a test notification' }));

  expect(await screen.findByText('Notifications are turned off')).toBeTruthy();
  fireEvent.press(screen.getByText('Open notification settings'));
  expect(openNotificationSettings).toHaveBeenCalledTimes(1);
  expect(post).not.toHaveBeenCalled();
});

it('never shows the whole push token; keeps the build’s SMS code for support', async () => {
  render(<NotificationTestScreen />);
  fireEvent.press(screen.getByRole('button', { name: 'Send a test notification' }));
  await screen.findByText('Sent to this phone');
  expect(screen.queryByText(new RegExp(TOKEN))).toBeNull();
  expect(screen.getByText(/Hk3Xq9LmP2w/)).toBeTruthy();
});

it('follows senior mode from the app root', async () => {
  const introSize = () =>
    StyleSheet.flatten(screen.getByText(/real notification/).props.style).fontSize as number;
  const atRoot = () => (
    <DesignSystemRoot fontsReady>
      <NotificationTestScreen />
    </DesignSystemRoot>
  );
  const { unmount } = render(atRoot());
  const regular = introSize();
  unmount();
  useAccessibilityStore.setState({ seniorMode: true });
  render(atRoot());
  expect(introSize()).toBeGreaterThan(regular);
  await waitFor(() => expect(screen.getByText(/Hk3Xq9LmP2w/)).toBeTruthy());
});

it('back goes back', () => {
  render(<NotificationTestScreen />);
  fireEvent.press(screen.getByLabelText('Go back'));
  expect(mockBack).toHaveBeenCalledTimes(1);
});
