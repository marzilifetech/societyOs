/**
 * Settings → Notifications: which alerts the resident gets, grouped by where
 * they come from, each switch saving the moment it is flipped.
 *
 * What would make these fail: a switch a screen reader cannot name or read
 * the state of; a change that waits for a Save button (backing out lost
 * it); a failed save that only flips the switch back with a buzz, so the
 * resident never learns it did not stick; an alert that cannot be turned
 * off drawn as a switch; switches offered while the phone blocks every
 * alert, with no way to fix that; a category the backend adds later
 * vanishing; a failed load shown as an empty list.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Alert } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastHost } from '@marzi/ui-native';

// The setup file stubs react-query; the preferences ARE a query + mutation.
jest.unmock('@tanstack/react-query');
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  useSegments: () => [],
}));
const mockGet = jest.fn();
const mockPatch = jest.fn();
jest.mock('../src/lib/api', () => ({
  api: {
    get: (...args: unknown[]) => mockGet(...args),
    patch: (...args: unknown[]) => mockPatch(...args),
  },
}));
const mockPermission = { status: 'granted' as string };
jest.mock('../src/hooks/useNotificationPermission', () => ({
  useNotificationPermission: () => ({ status: mockPermission.status, refresh: jest.fn() }),
}));
const mockOpenSettings = jest.fn();
jest.mock('../src/lib/push', () => ({
  openNotificationSettings: () => mockOpenSettings(),
}));

import NotificationSettingsScreen from '../app/settings/notifications';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

function renderPrefs() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={metrics}>
        <DesignSystemRoot fontsReady>
          <ToastHost>
            <NotificationSettingsScreen />
          </ToastHost>
        </DesignSystemRoot>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
}

const pref = (key: string, label: string, extra: Record<string, unknown> = {}) => ({
  key,
  label,
  description: `${label} alerts`,
  importance: 'normal',
  mutable: true,
  enabled: true,
  ...extra,
});

const PREFS = [
  pref('visitors_gate', 'Visitors at the gate'),
  pref('notices', 'Notices', { enabled: false }),
  pref('sos', 'Emergency alerts', { mutable: false }),
  pref('marketplace', 'Marketplace'),
];

const sw = (name: string) => screen.getByRole('switch', { name });

let alertSpy: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks();
  mockPermission.status = 'granted';
  mockGet.mockResolvedValue(PREFS);
  mockPatch.mockResolvedValue(undefined);
  mockOpenSettings.mockResolvedValue(undefined);
  alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});

it('groups the switches by where the alert comes from, each named and stateful', async () => {
  renderPrefs();
  expect(await screen.findByText('At your gate')).toBeTruthy();
  expect(sw('Visitors at the gate').props.accessibilityState).toMatchObject({ checked: true });
  expect(sw('Notices').props.accessibilityState).toMatchObject({ checked: false });
  expect(mockGet).toHaveBeenCalledWith('/notifications/preferences');
});

it('a flipped switch saves at once, and says it did', async () => {
  renderPrefs();
  await screen.findByText('At your gate');
  await act(async () => {
    fireEvent.press(sw('Visitors at the gate'));
  });
  expect(mockPatch).toHaveBeenCalledWith('/notifications/preferences', {
    prefs: [{ category: 'visitors_gate', enabled: false }],
  });
  expect(await screen.findByText(/Saved/)).toBeTruthy();
});

it('a failed save puts the switch back and says so, not only with a buzz', async () => {
  mockPatch.mockRejectedValueOnce(new Error('Network Error'));
  renderPrefs();
  await screen.findByText('At your gate');
  await act(async () => {
    fireEvent.press(sw('Visitors at the gate'));
  });
  expect(await screen.findByText(/Not saved/)).toBeTruthy();
  expect(sw('Visitors at the gate').props.accessibilityState).toMatchObject({ checked: true });
  expect(alertSpy).not.toHaveBeenCalled();
});

it('an alert that cannot be turned off is said so, without a switch', async () => {
  renderPrefs();
  expect(await screen.findByText('Emergency alerts')).toBeTruthy();
  expect(screen.queryByRole('switch', { name: 'Emergency alerts' })).toBeNull();
  expect(screen.getByText('Always on')).toBeTruthy();
});

it('a category the backend adds later still shows, under Other', async () => {
  renderPrefs();
  expect(await screen.findByText('Other')).toBeTruthy();
  expect(sw('Marketplace')).toBeTruthy();
});

it('while the phone blocks alerts, it says so and offers the fix; switches wait', async () => {
  mockPermission.status = 'denied';
  renderPrefs();
  expect(await screen.findByText('Notifications are turned off')).toBeTruthy();
  expect(
    (await screen.findByRole('switch', { name: 'Visitors at the gate' })).props.accessibilityState,
  ).toMatchObject({ disabled: true });
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name: 'Turn on notifications' }));
  });
  expect(mockOpenSettings).toHaveBeenCalled();
});

it('a failed load is an error with a retry, not an empty list', async () => {
  mockGet.mockRejectedValue(new Error('Network Error'));
  renderPrefs();
  expect(await screen.findByRole('button', { name: 'Try again' })).toBeTruthy();
  expect(screen.queryByText('At your gate')).toBeNull();
});
