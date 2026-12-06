/**
 * Staff → Profile: signing out and deleting the account, on the design
 * system.
 *
 * What would make these fail: signing out on the first tap; an account
 * deletion that failed on the server still signing the person out as if it
 * had worked (a DPDP and Play policy problem), or saying nothing; a deletion
 * that worked leaving the session behind; light-only colours at night.
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { palettes } from '@marzi/tokens/native';

jest.mock('@tanstack/react-query', () => ({
  useQuery: () => ({ data: undefined, isLoading: false, refetch: jest.fn() }),
  useMutation: () => ({ mutate: jest.fn(), isPending: false }),
  useQueryClient: () => ({ invalidateQueries: jest.fn() }),
}));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, opts?: { defaultValue?: string }) => opts?.defaultValue ?? key,
    i18n: { language: 'en', changeLanguage: jest.fn() },
  }),
  initReactI18next: { type: '3rdParty', init: jest.fn() },
}));
const mockScheme = { colorScheme: 'light' as 'light' | 'dark' };
jest.mock('nativewind', () => ({ useColorScheme: () => mockScheme }));

const mockPost = jest.fn();
jest.mock('../src/lib/api', () => ({
  api: { get: jest.fn(), put: jest.fn(), post: (...args: unknown[]) => mockPost(...args) },
}));
const mockUnregister = jest.fn().mockResolvedValue(undefined);
jest.mock('../src/lib/notifications', () => ({
  unregisterDeviceToken: () => mockUnregister(),
}));
jest.mock('../src/lib/photo-upload', () => ({ uploadViaMedia: jest.fn() }));
jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));
jest.mock('expo-image-manipulator', () => ({ manipulateAsync: jest.fn(), SaveFormat: {} }));
const mockClearAuth = jest.fn().mockResolvedValue(undefined);
jest.mock('../src/store/auth.store', () => ({
  useAuthStore: () => ({
    user: { id: 'u1', name: 'Ramesh Kumar', role: 'STAFF', phone: '+919800000000' },
    clearAuth: mockClearAuth,
  }),
}));

import ProfileScreen from '../app/(tabs)/profile';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

const renderProfile = () =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <DesignSystemRoot fontsReady>
        <ProfileScreen />
      </DesignSystemRoot>
    </SafeAreaProvider>,
  );

beforeEach(() => {
  jest.clearAllMocks();
  mockScheme.colorScheme = 'light';
});

it('asks before signing out, then returns to sign-in', async () => {
  renderProfile();
  fireEvent.press(screen.getByRole('button', { name: 'profile.logout' }));
  expect(mockClearAuth).not.toHaveBeenCalled();
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name: 'Sign out' }));
  });
  expect(mockClearAuth).toHaveBeenCalled();
  expect(router.replace).toHaveBeenCalledWith('/(auth)/society-select');
});

it('keeps the person signed in, and says so, when deletion fails', async () => {
  mockPost.mockRejectedValue(new Error('Network Error'));
  renderProfile();
  fireEvent.press(screen.getByRole('button', { name: 'profile.deleteAccount' }));
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name: 'Delete my account' }));
  });
  expect(mockPost).toHaveBeenCalledWith('/auth/delete', {});
  expect(mockClearAuth).not.toHaveBeenCalled();
  expect(screen.getByText('Account not deleted')).toBeTruthy();
  expect(screen.getByText(/Your account still exists/)).toBeTruthy();
});

it('ends the session once the account is deleted', async () => {
  mockPost.mockResolvedValue({});
  renderProfile();
  fireEvent.press(screen.getByRole('button', { name: 'profile.deleteAccount' }));
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name: 'Delete my account' }));
  });
  expect(mockUnregister).toHaveBeenCalled();
  expect(mockClearAuth).toHaveBeenCalledWith({ revokeOnServer: false });
  expect(router.replace).toHaveBeenCalledWith('/(auth)/society-select');
});

it('draws from the dark palette at night', () => {
  mockScheme.colorScheme = 'dark';
  renderProfile();
  const bg = StyleSheet.flatten(screen.getByTestId('staff-profile').props.style).backgroundColor;
  expect(bg).toBe(palettes.dark.background);
});
