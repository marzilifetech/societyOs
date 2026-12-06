/**
 * Settings: whose account this is, every place about "me and my home", and
 * the two account actions (sign out; delete the account, which App Store
 * Guideline 5.1.1(v) requires inside the app).
 *
 * What would make these fail: the identity card reading only the sign-in
 * copy of the name (an edited name stayed stale until the next sign-in); a
 * row a screen reader hears without what it is for; a web page opened as an
 * app route; signing out or deleting without asking first, or asking in a
 * system pop-up that ignores senior mode; claiming a deletion that failed
 * (the resident must stay signed in and be told, with the support address).
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Alert } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

// The setup file stubs react-query; the profile and the deletion ARE queries.
jest.unmock('@tanstack/react-query');
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  useSegments: () => [],
}));
const mockGet = jest.fn();
const mockPost = jest.fn();
jest.mock('../src/lib/api', () => ({
  api: {
    get: (...args: unknown[]) => mockGet(...args),
    post: (...args: unknown[]) => mockPost(...args),
  },
}));
const mockOpenWebPage = jest.fn();
jest.mock('../src/lib/links', () => ({
  ...jest.requireActual('../src/lib/links'),
  openWebPage: (...args: unknown[]) => mockOpenWebPage(...args),
}));
const mockClearAuth = jest.fn();
jest.mock('../src/store/auth.store', () => {
  const state = {
    user: { id: 'u1', name: 'Ramesh', phone: '+91 90000 00001' },
    clearAuth: () => mockClearAuth(),
  };
  const useAuthStore = (sel?: (s: typeof state) => unknown) => (sel ? sel(state) : state);
  useAuthStore.getState = () => state;
  return { useAuthStore };
});

import SettingsScreen from '../app/settings';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';
import { SUPPORT_URL } from '../src/lib/links';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

function renderSettings() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={metrics}>
        <DesignSystemRoot fontsReady>
          <SettingsScreen />
        </DesignSystemRoot>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
}

let alertSpy: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks();
  mockGet.mockResolvedValue({ user: { name: 'Ramesh Kumar' } });
  mockPost.mockResolvedValue({});
  mockClearAuth.mockResolvedValue(undefined);
  alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});

it('shows the name as it is now, with its initials — not the sign-in copy', async () => {
  renderSettings();
  expect(await screen.findByText('Ramesh Kumar')).toBeTruthy();
  expect(screen.getByText('RK')).toBeTruthy();
  expect(mockGet).toHaveBeenCalledWith('/residents/me');
});

it('falls back to the sign-in name while the profile loads', () => {
  mockGet.mockReturnValue(new Promise(() => {}));
  renderSettings();
  expect(screen.getByText('Ramesh')).toBeTruthy();
});

it('each row says what it is for, and goes there', async () => {
  renderSettings();
  fireEvent.press(
    await screen.findByRole('button', { name: 'Family members, People living with you' }),
  );
  expect(router.push).toHaveBeenCalledWith('/family');
});

it('emergency contacts can be found — nothing linked to them before', async () => {
  renderSettings();
  fireEvent.press(
    await screen.findByRole('button', {
      name: 'Emergency contacts, Family, security and national numbers',
    }),
  );
  expect(router.push).toHaveBeenCalledWith('/security');
});

it('a web page opens in the in-app browser, not as an app route', async () => {
  renderSettings();
  fireEvent.press(await screen.findByRole('button', { name: /^Help & contact/ }));
  expect(mockOpenWebPage).toHaveBeenCalledWith(SUPPORT_URL);
  expect(router.push).not.toHaveBeenCalled();
});

it('sign out asks first, in words, then signs out', async () => {
  renderSettings();
  fireEvent.press(await screen.findByRole('button', { name: /^Sign out/ }));
  expect(mockClearAuth).not.toHaveBeenCalled();
  const dialog = screen.getByTestId('sign-out-dialog');
  await act(async () => {
    fireEvent.press(within(dialog).getByRole('button', { name: 'Sign out' }));
  });
  expect(mockClearAuth).toHaveBeenCalled();
  expect(router.replace).toHaveBeenCalledWith('/(auth)/society-select');
  expect(alertSpy).not.toHaveBeenCalled();
});

it('deleting the account asks first, deletes, then signs out', async () => {
  renderSettings();
  fireEvent.press(await screen.findByRole('button', { name: /^Delete account/ }));
  expect(mockPost).not.toHaveBeenCalled();
  const sheet = screen.getByTestId('delete-sheet');
  await act(async () => {
    fireEvent.press(within(sheet).getByRole('button', { name: 'Delete my account' }));
  });
  expect(mockPost).toHaveBeenCalledWith('/auth/delete', {});
  expect(mockClearAuth).toHaveBeenCalled();
  expect(router.replace).toHaveBeenCalledWith('/(auth)/society-select');
  expect(alertSpy).not.toHaveBeenCalled();
});

it('a failed deletion keeps the resident signed in, and says so with the support address', async () => {
  mockPost.mockRejectedValueOnce(new Error('Network Error'));
  renderSettings();
  fireEvent.press(await screen.findByRole('button', { name: /^Delete account/ }));
  await act(async () => {
    fireEvent.press(
      within(screen.getByTestId('delete-sheet')).getByRole('button', {
        name: 'Delete my account',
      }),
    );
  });
  const sheet = screen.getByTestId('delete-sheet');
  expect(await within(sheet).findByText('Your account was not deleted')).toBeTruthy();
  expect(within(sheet).getByText(/support@marzi\.in/)).toBeTruthy();
  expect(mockClearAuth).not.toHaveBeenCalled();
  expect(router.replace).not.toHaveBeenCalled();
  expect(alertSpy).not.toHaveBeenCalled();
});
