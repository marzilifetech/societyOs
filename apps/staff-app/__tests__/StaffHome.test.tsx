/**
 * Staff → Home, on the design system.
 *
 * What would make these fail: a resident's number in the staff app offered
 * "Try again" (it can never work) instead of signing in with another number;
 * an open SOS not shown first, or not leading to the alerts; Visitors shown
 * to staff who are not security, or hidden from those who are; a job the
 * office cancelled counted as pending, or "done today" read from a field the
 * API never sends; and the screen keeping light-only colours at night.
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { palettes } from '@marzi/tokens/native';

type QueryState = {
  data?: unknown;
  isLoading?: boolean;
  isError?: boolean;
  error?: unknown;
};
const mockQueries: Record<string, QueryState> = {};
jest.mock('@tanstack/react-query', () => ({
  useQuery: ({ queryKey }: { queryKey: readonly unknown[] }) => ({
    isLoading: false,
    isError: false,
    isFetching: false,
    error: null,
    refetch: jest.fn().mockResolvedValue(undefined),
    ...mockQueries[queryKey.join('/')],
  }),
  useQueryClient: () => ({ invalidateQueries: jest.fn() }),
}));

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, opts?: Record<string, unknown>) =>
      (opts?.defaultValue as string | undefined) ?? key,
    i18n: { language: 'en' },
  }),
  initReactI18next: { type: '3rdParty', init: jest.fn() },
}));

const mockHealth = { on: false };
jest.mock('../src/lib/features', () => ({
  get HEALTH_ENABLED() {
    return mockHealth.on;
  },
}));

const mockScheme = { colorScheme: 'light' as 'light' | 'dark' };
jest.mock('nativewind', () => ({ useColorScheme: () => mockScheme }));

const mockClearAuth = jest.fn().mockResolvedValue(undefined);
jest.mock('../src/store/auth.store', () => {
  const state = () => ({
    user: { id: 'u1', name: 'Asha Rao', role: 'STAFF', phone: '+919800000000' },
    clearAuth: mockClearAuth,
  });
  const useAuthStore = (select: (s: ReturnType<typeof state>) => unknown) => select(state());
  useAuthStore.getState = state;
  return { useAuthStore };
});

import StaffHomeScreen from '../app/(tabs)';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

function renderHome() {
  return render(
    <SafeAreaProvider initialMetrics={metrics}>
      <DesignSystemRoot fontsReady>
        <StaffHomeScreen />
      </DesignSystemRoot>
    </SafeAreaProvider>,
  );
}

const today = new Date().toISOString();
const task = (id: string, status: string, extra: Record<string, unknown> = {}) => ({
  id,
  status,
  category: `Job ${id}`,
  description: `Fix ${id}`,
  ...extra,
});

beforeEach(() => {
  jest.clearAllMocks();
  for (const key of Object.keys(mockQueries)) delete mockQueries[key];
  mockScheme.colorScheme = 'light';
  mockHealth.on = false;
});

it('sends a number without staff access back to sign-in, not to Try again', async () => {
  const forbidden = { isError: true, error: { status: 403 } };
  mockQueries['staff-summary'] = forbidden;
  mockQueries['my-tasks'] = forbidden;
  renderHome();

  expect(screen.getByText('This account doesn’t have staff access.')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name: 'Sign in with a different number' }));
  });
  expect(mockClearAuth).toHaveBeenCalled();
  expect(router.replace).toHaveBeenCalledWith('/(auth)/society-select');
});

it('puts an open SOS first and opens the alerts from it', () => {
  mockQueries['sos/active'] = { data: [{ id: 's1', status: 'ACTIVE' }] };
  renderHome();
  fireEvent.press(screen.getByRole('button', { name: /SOS alert needs help/ }));
  expect(router.push).toHaveBeenCalledWith('/sos/alerts');
});

it('shows Visitors, with the waiting count, to security staff only', () => {
  mockQueries['staff-profile-brief'] = { data: { department: 'SECURITY' } };
  mockQueries['staff-visitors-pending-count'] = { data: [{ id: 'v1' }, { id: 'v2' }] };
  renderHome();
  expect(screen.getByRole('button', { name: 'Visitors (2)' })).toBeTruthy();
  screen.unmount();

  mockQueries['staff-profile-brief'] = { data: { department: 'HOUSEKEEPING' } };
  renderHome();
  expect(screen.queryByRole('button', { name: /Visitors/ })).toBeNull();
});

it('gives security staff an Enter code tile that opens the scanner on the code field', () => {
  mockQueries['staff-profile-brief'] = { data: { department: 'SECURITY' } };
  renderHome();
  fireEvent.press(screen.getByRole('button', { name: 'Enter code' }));
  expect(router.push).toHaveBeenCalledWith('/scan/qr?entry=code');
  screen.unmount();

  mockQueries['staff-profile-brief'] = { data: { department: 'HOUSEKEEPING' } };
  renderHome();
  expect(screen.queryByRole('button', { name: 'Enter code' })).toBeNull();
});

it('gives security staff a Parcels tile that opens the parcel list; nobody else sees it', () => {
  mockQueries['staff-profile-brief'] = { data: { department: 'SECURITY' } };
  renderHome();
  fireEvent.press(screen.getByRole('button', { name: 'Parcels' }));
  expect(router.push).toHaveBeenCalledWith('/parcels');
  screen.unmount();

  mockQueries['staff-profile-brief'] = { data: { department: 'HOUSEKEEPING' } };
  renderHome();
  expect(screen.queryByRole('button', { name: 'Parcels' })).toBeNull();
});

it('gives security staff a Parking tile that opens guest parking; nobody else sees it', () => {
  mockQueries['staff-profile-brief'] = { data: { department: 'SECURITY' } };
  renderHome();
  fireEvent.press(screen.getByRole('button', { name: 'Parking' }));
  expect(router.push).toHaveBeenCalledWith('/parking');
  screen.unmount();

  mockQueries['staff-profile-brief'] = { data: { department: 'HOUSEKEEPING' } };
  renderHome();
  expect(screen.queryByRole('button', { name: 'Parking' })).toBeNull();
});

it('gives security staff a Report incident tile; nobody else sees it', () => {
  mockQueries['staff-profile-brief'] = { data: { department: 'SECURITY' } };
  renderHome();
  fireEvent.press(screen.getByRole('button', { name: 'Report incident' }));
  expect(router.push).toHaveBeenCalledWith('/incidents/new');
  screen.unmount();

  mockQueries['staff-profile-brief'] = { data: { department: 'HOUSEKEEPING' } };
  renderHome();
  expect(screen.queryByRole('button', { name: 'Report incident' })).toBeNull();
});

it('gives security staff a Rounds tile that opens patrol rounds; nobody else sees it', () => {
  mockQueries['staff-profile-brief'] = { data: { department: 'SECURITY' } };
  renderHome();
  fireEvent.press(screen.getByRole('button', { name: 'Rounds' }));
  expect(router.push).toHaveBeenCalledWith('/rounds');
  screen.unmount();

  mockQueries['staff-profile-brief'] = { data: { department: 'HOUSEKEEPING' } };
  renderHome();
  expect(screen.queryByRole('button', { name: 'Rounds' })).toBeNull();
});

it('gives security staff a Daily help tile that opens the gate list; nobody else sees it', () => {
  mockQueries['staff-profile-brief'] = { data: { department: 'SECURITY' } };
  renderHome();
  fireEvent.press(screen.getByRole('button', { name: 'Daily help' }));
  expect(router.push).toHaveBeenCalledWith('/daily-help');
  screen.unmount();

  mockQueries['staff-profile-brief'] = { data: { department: 'HOUSEKEEPING' } };
  renderHome();
  expect(screen.queryByRole('button', { name: 'Daily help' })).toBeNull();
});

it('gives security staff a Gate log tile that opens the log; nobody else sees it', () => {
  mockQueries['staff-profile-brief'] = { data: { department: 'SECURITY' } };
  renderHome();
  fireEvent.press(screen.getByRole('button', { name: 'Gate log' }));
  expect(router.push).toHaveBeenCalledWith('/visitors/log');
  screen.unmount();

  mockQueries['staff-profile-brief'] = { data: { department: 'HOUSEKEEPING' } };
  renderHome();
  expect(screen.queryByRole('button', { name: 'Gate log' })).toBeNull();
});

it('gives housekeeping staff a Laundry tile that opens pickups; security staff do not see it', () => {
  mockQueries['staff-profile-brief'] = { data: { categories: ['housekeeping'] } };
  renderHome();
  fireEvent.press(screen.getByRole('button', { name: 'Laundry' }));
  expect(router.push).toHaveBeenCalledWith('/laundry');
  screen.unmount();

  mockQueries['staff-profile-brief'] = { data: { department: 'SECURITY' } };
  renderHome();
  expect(screen.queryByRole('button', { name: 'Laundry' })).toBeNull();
});

it('a doctor on the APK build gets the doctor portal; the Play build never shows it', () => {
  mockHealth.on = true;
  mockQueries['staff-profile-brief'] = { data: { designation: 'DOCTOR' } };
  renderHome();
  fireEvent.press(
    screen.getByRole('button', { name: 'Doctor portal. Appointments and availability.' }),
  );
  expect(router.push).toHaveBeenCalledWith('/doctor');
  screen.unmount();

  mockHealth.on = false;
  renderHome();
  expect(screen.queryByText('Doctor portal')).toBeNull();
});

it('the portal is for doctors only, even on the APK build', () => {
  mockHealth.on = true;
  mockQueries['staff-profile-brief'] = { data: { designation: 'Security Guard' } };
  renderHome();
  expect(screen.queryByText('Doctor portal')).toBeNull();
});

it('counts work still to do and work done today', () => {
  mockQueries['my-tasks'] = {
    data: [
      task('a', 'ASSIGNED'),
      task('b', 'IN_PROGRESS'),
      task('c', 'CANCELLED'),
      task('d', 'COMPLETED', { resolvedAt: today }),
      task('e', 'COMPLETED', { completedAt: today }),
    ],
  };
  renderHome();
  expect(screen.getByLabelText('home.statTasks: 3')).toBeTruthy();
  expect(screen.getByLabelText('home.statDone: 1')).toBeTruthy();
  expect(screen.getByLabelText('home.statPending: 2')).toBeTruthy();
  expect(screen.getByText('Job a')).toBeTruthy();
  expect(screen.queryByText('Job c')).toBeNull();
});

it('opens a task from its card', () => {
  mockQueries['my-tasks'] = { data: [task('a', 'ASSIGNED')] };
  renderHome();
  fireEvent.press(screen.getByRole('button', { name: /Job a/ }));
  expect(router.push).toHaveBeenCalledWith('/tasks/a');
});

it('draws from the dark palette at night', () => {
  mockScheme.colorScheme = 'dark';
  renderHome();
  const bg = StyleSheet.flatten(screen.getByTestId('staff-home').props.style).backgroundColor;
  expect(bg).toBe(palettes.dark.background);
});
