/**
 * "Notifications not arriving?" — the setup screen a resident reaches from
 * Settings when alerts stop. Every action hands off to a real OS screen.
 *
 * What would make these fail: "Notifications are off" flashing before the
 * permission check has answered; allowing notifications here without
 * registering this phone with the server (it used to wait for the next cold
 * start, and a failed attempt was never retried); asking the OS again when
 * it has already refused (only its settings screen can turn them on); a
 * settings screen that will not open leaving the button doing nothing.
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastHost } from '@marzi/ui-native';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  router: {
    push: (...a: unknown[]) => mockPush(...a),
    back: jest.fn(),
    replace: jest.fn(),
    canGoBack: () => true,
  },
  useSegments: () => [],
}));
const mockPermission = { status: 'granted' as string };
const mockRefresh = jest.fn();
jest.mock('../src/hooks/useNotificationPermission', () => ({
  useNotificationPermission: () => ({ status: mockPermission.status, refresh: mockRefresh }),
}));
const mockEnsure = jest.fn();
const mockOpenSettings = jest.fn();
const mockOpenChannel = jest.fn();
const mockRegister = jest.fn();
jest.mock('../src/lib/push', () => ({
  ensurePermission: () => mockEnsure(),
  openNotificationSettings: () => mockOpenSettings(),
  openChannelSettings: (id: string) => mockOpenChannel(id),
  registerWithRetry: (opts: unknown) => mockRegister(opts),
}));

import NotificationTroubleshootScreen from '../app/profile/notification-troubleshoot';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

function renderScreen() {
  return render(
    <SafeAreaProvider initialMetrics={metrics}>
      <DesignSystemRoot fontsReady>
        <ToastHost>
          <NotificationTroubleshootScreen />
        </ToastHost>
      </DesignSystemRoot>
    </SafeAreaProvider>,
  );
}

const button = (name: string | RegExp) => screen.getByRole('button', { name });

beforeEach(() => {
  jest.clearAllMocks();
  mockPermission.status = 'granted';
  mockEnsure.mockResolvedValue(true);
  mockOpenSettings.mockResolvedValue(undefined);
  mockOpenChannel.mockResolvedValue(undefined);
  mockRegister.mockResolvedValue('registered');
});

it('while the permission check is still answering, says neither on nor off', () => {
  mockPermission.status = 'unknown';
  renderScreen();
  expect(screen.queryByText('Notifications are off')).toBeNull();
  expect(screen.queryByText('Notifications are on')).toBeNull();
});

it('with alerts allowed, says so and offers the phone’s own settings', async () => {
  renderScreen();
  expect(screen.getByText('Notifications are on')).toBeTruthy();
  expect(screen.queryByRole('button', { name: /^Turn on/ })).toBeNull();
  await act(async () => {
    fireEvent.press(button(/^All notification settings/));
  });
  expect(mockOpenSettings).toHaveBeenCalled();
});

it('allowing here asks the phone, then registers this phone with the server', async () => {
  mockPermission.status = 'undetermined';
  renderScreen();
  expect(screen.getByText('Notifications are off')).toBeTruthy();
  await act(async () => {
    fireEvent.press(button('Turn on notifications'));
  });
  expect(mockEnsure).toHaveBeenCalled();
  expect(mockRegister).toHaveBeenCalled();
  expect(mockOpenSettings).not.toHaveBeenCalled();
  expect(mockRefresh).toHaveBeenCalled();
});

it('once the phone has refused, goes straight to its settings instead of asking again', async () => {
  mockPermission.status = 'denied';
  renderScreen();
  await act(async () => {
    fireEvent.press(button('Turn on in phone settings'));
  });
  expect(mockOpenSettings).toHaveBeenCalled();
  expect(mockEnsure).not.toHaveBeenCalled();
});

it('a settings screen that will not open says so, rather than doing nothing', async () => {
  mockPermission.status = 'denied';
  mockOpenSettings.mockRejectedValueOnce(new Error('no activity'));
  renderScreen();
  await act(async () => {
    fireEvent.press(button('Turn on in phone settings'));
  });
  expect(await screen.findByText(/could not open/i)).toBeTruthy();
});

it('points to the per-alert switches', () => {
  renderScreen();
  fireEvent.press(button(/^Choose what you get alerted about/));
  expect(mockPush).toHaveBeenCalledWith('/settings/notifications');
});
