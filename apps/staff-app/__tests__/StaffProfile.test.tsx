/**
 * Staff → Profile shows what a person does, in words. The header read the
 * sign-in role ("STAFF", for every staff member) and a department that is
 * never filled in; the Team row printed its code ("SECURITY").
 *
 * What would make these fail: the role or a code shown again; the
 * designation missing from the header; Messages, Training, Recognition or
 * Notices unreachable again (BRD §4.6 — the screens existed, nothing linked
 * to three of them), or a row opening the wrong screen.
 */
import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

let mockProfile: unknown;
jest.mock('@tanstack/react-query', () => ({
  useQuery: ({ queryKey }: { queryKey: unknown[] }) => ({
    data: queryKey[0] === 'staff-profile' ? mockProfile : undefined,
    isLoading: false,
    refetch: jest.fn(),
  }),
  useMutation: () => ({ mutate: jest.fn(), isPending: false }),
  useQueryClient: () => ({ invalidateQueries: jest.fn() }),
}));
// Translations: the key, or its default when one is given (as i18next does
// for a key a locale lacks).
jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, opts?: { defaultValue?: string }) => opts?.defaultValue ?? key,
    i18n: { language: 'en', changeLanguage: jest.fn() },
  }),
  initReactI18next: { type: '3rdParty', init: jest.fn() },
}));
jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);
jest.mock('../src/lib/api', () => ({ api: { get: jest.fn(), put: jest.fn() } }));
jest.mock('../src/lib/notifications', () => ({ unregisterDeviceToken: jest.fn() }));
jest.mock('../src/lib/photo-upload', () => ({ uploadViaMedia: jest.fn() }));
jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));
jest.mock('expo-image-manipulator', () => ({ manipulateAsync: jest.fn(), SaveFormat: {} }));
jest.mock('../src/store/auth.store', () => ({
  useAuthStore: () => ({
    user: { id: 'u1', name: 'Ramesh Kumar', role: 'STAFF', phone: '+919800000000' },
    clearAuth: jest.fn(),
  }),
}));

import ProfileScreen from '../app/(tabs)/profile';

it('the header says what the person does, and the Team row is in words', () => {
  mockProfile = { designation: 'Security Guard', team: 'SECURITY' };
  render(<ProfileScreen />);

  // Under the name, and on the Designation row.
  expect(screen.getAllByText('Security Guard')).toHaveLength(2);
  expect(screen.getByText('Security')).toBeTruthy();
  expect(screen.queryByText('STAFF')).toBeNull();
  expect(screen.queryByText('SECURITY')).toBeNull();
});

it('a designation stored as a code reads in words', () => {
  mockProfile = { designation: 'HOUSEKEEPING_STAFF', team: 'HOUSEKEEPING' };
  render(<ProfileScreen />);

  expect(screen.getAllByText('Housekeeping staff')).toHaveLength(2);
  expect(screen.getByText('Housekeeping')).toBeTruthy();
  expect(screen.queryByText('HOUSEKEEPING_STAFF')).toBeNull();
});

it.each([
  ['profile.messages', '/community/messages'],
  ['profile.training', '/community/training'],
  ['profile.recognition', '/community/recognition'],
  ['profile.notices', '/community/notices'],
])('the %s row opens %s', (label, href) => {
  mockProfile = { designation: 'Security Guard', team: 'SECURITY' };
  render(<ProfileScreen />);
  fireEvent.press(screen.getByRole('button', { name: label }));
  expect(router.push).toHaveBeenCalledWith(href);
});
