/**
 * Staff → Settings and its sub-screens, on the design system.
 *
 * What would make these fail: a row that does not go where it says; a
 * setting whose state is shown only by a coloured knob (the hand-drawn
 * switches had no role on the theme row, and "On/Off" lived in colour); a
 * failure or refusal shown as a modal (biometrics, preference toggles and
 * re-registering all used Alert.alert); a permission's state in colour alone;
 * Help sending people to menus that no longer exist; light-only colours.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Alert, StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { palettes } from '@marzi/tokens/native';
import { ToastHost } from '@marzi/ui-native';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
  Stack: { Screen: () => null },
  useFocusEffect: (cb: () => void) => {
    const { useEffect: useMockEffect } = jest.requireActual('react');
    useMockEffect(cb, [cb]);
  },
}));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string, d?: string) => d ?? k, i18n: { language: 'hi' } }),
  initReactI18next: { type: '3rdParty', init: jest.fn() },
}));
const mockScheme = { colorScheme: 'light' as 'light' | 'dark' };
jest.mock('nativewind', () => ({
  useColorScheme: () => mockScheme,
  colorScheme: { set: jest.fn() },
}));

const mockSetLocale = jest.fn(async () => {});
jest.mock('../src/lib/i18n', () => ({
  __esModule: true,
  default: {},
  SUPPORTED_LOCALES: [
    { code: 'en', name: 'English', native: 'English' },
    { code: 'hi', name: 'Hindi', native: 'हिन्दी' },
    { code: 'te', name: 'Telugu', native: 'తెలుగు' },
  ],
  setLocale: (...args: unknown[]) => mockSetLocale(...(args as [])),
}));

const mockAuth = {
  hasHardwareAsync: jest.fn(),
  isEnrolledAsync: jest.fn(),
  authenticateAsync: jest.fn(),
};
jest.mock('expo-local-authentication', () => ({
  hasHardwareAsync: () => mockAuth.hasHardwareAsync(),
  isEnrolledAsync: () => mockAuth.isEnrolledAsync(),
  authenticateAsync: (o: unknown) => mockAuth.authenticateAsync(o),
}));

const mockCheck = jest.fn();
const mockEnsure = jest.fn();
jest.mock('../src/lib/permissions', () => ({
  checkPermission: (k: string) => mockCheck(k),
  ensurePermission: (k: string, o: unknown) => mockEnsure(k, o),
  openAppSettings: jest.fn(),
}));

jest.mock('expo-notifications', () => ({
  getPermissionsAsync: jest.fn(async () => ({ status: 'granted' })),
}));
jest.mock('../src/lib/native-notifications', () => ({
  DIAGNOSTIC_CHANNELS: [{ id: 'emergency_sos', label: 'Emergency alerts', why: 'SOS alarms' }],
  areNotificationsEnabled: jest.fn(async () => true),
  getChannelStatus: jest.fn(async () => [
    {
      id: 'emergency_sos',
      name: 'x',
      importance: 0,
      blocked: true,
      groupId: null,
      groupBlocked: false,
    },
  ]),
  nativeNotificationsAvailable: true,
  openAppNotificationSettings: jest.fn(),
  openChannelSettings: jest.fn(),
  isIgnoringBatteryOptimizations: jest.fn(async () => null),
  openBatteryOptimizationSettings: jest.fn(),
  openAutostartSettings: jest.fn(),
  needsAutostartStep: false,
}));
const mockPrefs = jest.fn();
const mockUpdatePrefs = jest.fn();
const mockRegister = jest.fn();
jest.mock('../src/lib/notifications', () => ({
  fetchNotificationPreferences: () => mockPrefs(),
  updateNotificationPreferences: (p: unknown) => mockUpdatePrefs(p),
  registerForPushNotifications: (o: unknown) => mockRegister(o),
}));

import AboutScreen from '../app/settings/about';
import HelpScreen from '../app/settings/help';
import SettingsScreen from '../app/settings';
import LanguageScreen from '../app/settings/language';
import NotificationsSettingsScreen from '../app/settings/notifications';
import PermissionsScreen from '../app/settings/permissions';
import SecuritySettingsScreen from '../app/settings/security';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';
import { useSettingsStore } from '../src/store/settings.store';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

function renderScreen(Screen: () => React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={metrics}>
        <DesignSystemRoot fontsReady>
          <ToastHost>
            <Screen />
          </ToastHost>
        </DesignSystemRoot>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
}

const actions = {
  setTheme: jest.fn(async () => {}),
  setLargeText: jest.fn(async () => {}),
  setDataSaver: jest.fn(async () => {}),
  setBiometricEnabled: jest.fn(async () => {}),
  setAutoLockMinutes: jest.fn(async () => {}),
};

const bgOf = (testID: string) =>
  StyleSheet.flatten(screen.getByTestId(testID).props.style).backgroundColor;

let alertSpy: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks();
  mockScheme.colorScheme = 'light';
  useSettingsStore.setState({
    theme: 'system',
    largeText: false,
    dataSaver: false,
    biometricEnabled: false,
    autoLockMinutes: 5,
    ...actions,
  });
  alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});

describe('settings', () => {
  it('rows go where they say, and each setting states its value', () => {
    renderScreen(SettingsScreen);
    fireEvent.press(screen.getByRole('button', { name: /^Permissions/ }));
    expect(router.push).toHaveBeenCalledWith('/settings/permissions');
    expect(screen.getByRole('button', { name: 'Screen lock, Off' })).toBeTruthy();

    fireEvent.press(screen.getByRole('tab', { name: 'settings.dark' }));
    expect(actions.setTheme).toHaveBeenCalledWith('dark');
    const large = screen.getByRole('switch', { name: 'settings.largeText' });
    expect(large.props.accessibilityState).toMatchObject({ checked: false });
    fireEvent.press(large);
    expect(actions.setLargeText).toHaveBeenCalledWith(true);
  });

  it('Data saver is a switch that states its value and turns smaller photos on', () => {
    renderScreen(SettingsScreen);
    const saver = screen.getByRole('switch', { name: 'settings.dataSaver' });
    expect(saver.props.accessibilityState).toMatchObject({ checked: false });
    fireEvent.press(saver);
    expect(actions.setDataSaver).toHaveBeenCalledWith(true);
  });

  it('draws from the dark palette at night', () => {
    mockScheme.colorScheme = 'dark';
    renderScreen(SettingsScreen);
    expect(bgOf('staff-settings')).toBe(palettes.dark.background);
  });
});

describe('language', () => {
  it('marks the current language and switches on a tap', async () => {
    renderScreen(LanguageScreen);
    expect(
      screen.getByRole('radio', { name: 'हिन्दी, Hindi' }).props.accessibilityState,
    ).toMatchObject({ checked: true });
    await act(async () => {
      fireEvent.press(screen.getByRole('radio', { name: 'తెలుగు, Telugu' }));
    });
    expect(mockSetLocale).toHaveBeenCalledWith('te');
  });
});

describe('screen lock', () => {
  it('says why biometrics cannot be turned on, beside the switch', async () => {
    mockAuth.hasHardwareAsync.mockResolvedValue(true);
    mockAuth.isEnrolledAsync.mockResolvedValue(false);
    renderScreen(SecuritySettingsScreen);
    await act(async () => {
      fireEvent.press(screen.getByRole('switch', { name: 'settings.biometric' }));
    });
    expect(screen.getByText(/No fingerprint or face unlock is set up/)).toBeTruthy();
    expect(actions.setBiometricEnabled).not.toHaveBeenCalled();
    expect(alertSpy).not.toHaveBeenCalled();
  });

  it('chooses how soon the app locks', () => {
    renderScreen(SecuritySettingsScreen);
    expect(screen.getByRole('tab', { name: '5 min' }).props.accessibilityState).toMatchObject({
      selected: true,
    });
    fireEvent.press(screen.getByRole('tab', { name: '15 min' }));
    expect(actions.setAutoLockMinutes).toHaveBeenCalledWith(15);
  });
});

describe('permissions', () => {
  it('names each state in words, with the fix that will work', async () => {
    mockCheck.mockImplementation(async (k: string) => ({
      outcome: { camera: 'blocked', location: 'denied' }[k] ?? 'granted',
    }));
    mockEnsure.mockResolvedValue({ granted: true });
    renderScreen(PermissionsScreen);
    expect(await screen.findByText('Blocked')).toBeTruthy();
    expect(screen.getByText('Not allowed')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Open phone settings for camera' })).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Allow location' }));
    });
    expect(mockEnsure).toHaveBeenCalledWith('location', { withRationale: false });
  });

  it('draws from the dark palette at night', async () => {
    mockScheme.colorScheme = 'dark';
    mockCheck.mockResolvedValue({ outcome: 'granted' });
    renderScreen(PermissionsScreen);
    await screen.findAllByText('Allowed');
    expect(bgOf('staff-permissions')).toBe(palettes.dark.background);
  });
});

describe('notification settings', () => {
  beforeEach(() => {
    mockPrefs.mockResolvedValue([
      { key: 'staff_tasks', label: 'Tasks', description: 'New jobs', enabled: true, mutable: true },
      {
        key: 'emergency_sos',
        label: 'Emergencies',
        description: '',
        enabled: true,
        mutable: false,
      },
    ]);
  });

  it('says which alert types the phone has muted, in words', async () => {
    renderScreen(NotificationsSettingsScreen);
    expect(await screen.findByText('Some alerts are muted')).toBeTruthy();
    expect(
      within(screen.getByRole('button', { name: /^Emergency alerts/ })).getByText('Off'),
    ).toBeTruthy();
    expect(screen.getByText('Always on')).toBeTruthy();
  });

  it('a preference that fails to save flips back and says so, without a pop-up', async () => {
    mockUpdatePrefs.mockRejectedValueOnce(new Error('Network Error'));
    renderScreen(NotificationsSettingsScreen);
    const tasks = await screen.findByRole('switch', { name: 'Tasks' });
    await act(async () => {
      fireEvent.press(tasks);
    });
    expect(await screen.findByText('settings.notificationUpdateFailed')).toBeTruthy();
    expect(screen.getByRole('switch', { name: 'Tasks' }).props.accessibilityState).toMatchObject({
      checked: true,
    });
    expect(alertSpy).not.toHaveBeenCalled();
  });

  it('re-registering reports the result without a pop-up', async () => {
    mockRegister.mockResolvedValue('token');
    renderScreen(NotificationsSettingsScreen);
    await screen.findByText('Some alerts are muted');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Re-register this phone for alerts' }));
    });
    expect(mockRegister).toHaveBeenCalledWith({ force: true });
    expect(await screen.findByText('This phone is registered to receive alerts.')).toBeTruthy();
    expect(alertSpy).not.toHaveBeenCalled();
  });

  it('leads to the real notification test', async () => {
    renderScreen(NotificationsSettingsScreen);
    await screen.findByText('Some alerts are muted');
    fireEvent.press(screen.getByRole('button', { name: 'Test my notifications' }));
    expect(router.push).toHaveBeenCalledWith('/settings/notification-test');
  });
});

describe('help and about', () => {
  it('answers point at menus that exist', () => {
    renderScreen(HelpScreen);
    const q = screen.getByRole('button', { name: 'How do I turn on fingerprint unlock?' });
    expect(q.props.accessibilityState).toMatchObject({ expanded: false });
    fireEvent.press(q);
    expect(screen.getByText(/Settings → Screen lock/)).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Can I change the app language?' }));
    expect(screen.getByText(/Telugu/)).toBeTruthy();
  });

  it('about draws from the dark palette at night', () => {
    mockScheme.colorScheme = 'dark';
    renderScreen(AboutScreen);
    expect(screen.getByRole('link', { name: 'Privacy Policy' })).toBeTruthy();
    expect(bgOf('staff-about')).toBe(palettes.dark.background);
  });
});
