/**
 * Staff → Active SOS alerts (where an SOS push lands), on the design system.
 *
 * What would make these fail: the alert a push pointed at not shown first;
 * "I'm responding" not reaching the server; an alert closed on the first tap
 * (it must only close once the person is safe); Call or Directions going
 * nowhere; a staff member's alert described by a flat they do not have;
 * light-only colours at night; a new alert waiting for the next poll instead
 * of appearing when the server announces it.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { Linking, StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { palettes } from '@marzi/tokens/native';
import { ToastHost } from '@marzi/ui-native';

const mockParams: { focus?: string } = {};
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
  useLocalSearchParams: () => mockParams,
}));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'en' } }),
  initReactI18next: { type: '3rdParty', init: jest.fn() },
}));
const mockScheme = { colorScheme: 'light' as 'light' | 'dark' };
jest.mock('nativewind', () => ({ useColorScheme: () => mockScheme }));

const mockPatch = jest.fn();
jest.mock('../src/lib/api', () => ({
  api: { patch: (...args: unknown[]) => mockPatch(...args) },
}));
const mockList = jest.fn();
jest.mock('../src/lib/unwrapped-get', () => ({
  getUnwrappedArray: (...args: unknown[]) => mockList(...args),
}));
const mockLive = new Map<string, (data: unknown) => void>();
jest.mock('../src/lib/socket', () => ({
  subscribe: (event: string, listener: (data: unknown) => void) => {
    mockLive.set(event, listener);
    return () => mockLive.delete(event);
  },
}));
jest.mock('../src/store/auth.store', () => ({
  useAuthStore: (select: (s: unknown) => unknown) => select({ user: { id: 'me' } }),
}));

import SosAlertsScreen from '../app/sos/alerts';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

function renderAlerts() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={metrics}>
        <DesignSystemRoot fontsReady>
          <ToastHost>
            <SosAlertsScreen />
          </ToastHost>
        </DesignSystemRoot>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
}

const resident = (name: string, extra: Record<string, unknown> = {}) => ({
  id: `u-${name}`,
  name,
  phone: '+919800000001',
  role: 'RESIDENT',
  resident: { flat: { block: 'B', number: '204' } },
  staffMember: null,
  ...extra,
});

const ASHA = {
  id: 'a1',
  status: 'ACTIVE',
  lat: 18.5,
  lng: 73.8,
  note: 'Fell in the bathroom',
  createdAt: new Date().toISOString(),
  acknowledgedAt: null,
  acknowledgedBy: null,
  resident: resident('Asha Rao'),
};
const RAJU = {
  id: 'a2',
  status: 'ACKNOWLEDGED',
  lat: null,
  lng: null,
  note: null,
  createdAt: new Date().toISOString(),
  acknowledgedAt: new Date().toISOString(),
  acknowledgedBy: 'me',
  resident: resident('Raju Das', {
    role: 'STAFF',
    resident: null,
    staffMember: { designation: 'Guard' },
  }),
};

beforeEach(() => {
  jest.clearAllMocks();
  delete mockParams.focus;
  mockScheme.colorScheme = 'light';
  mockList.mockResolvedValue([ASHA, RAJU]);
  mockPatch.mockResolvedValue({});
});

it('shows the alert a push pointed at first', async () => {
  mockParams.focus = 'a2';
  renderAlerts();
  await screen.findByText('Raju Das');
  const names = screen.getAllByText(/^(Asha Rao|Raju Das)$/).map((n) => n.props.children);
  expect(names).toEqual(['Raju Das', 'Asha Rao']);
});

it('describes each person in words: a flat for a resident, a role for staff', async () => {
  renderAlerts();
  expect(await screen.findByText('Flat B-204')).toBeTruthy();
  expect(screen.getByText('Staff · Guard')).toBeTruthy();
  expect(screen.getByText('Needs help')).toBeTruthy();
  expect(screen.getByText('You are responding')).toBeTruthy();
});

it('marks the guard as responding', async () => {
  renderAlerts();
  await screen.findByText('Asha Rao');
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name: 'I’m responding' }));
  });
  expect(mockPatch).toHaveBeenCalledWith('/sos/a1/acknowledge', {});
});

it('closes an alert only after asking', async () => {
  renderAlerts();
  await screen.findByText('Raju Das');
  fireEvent.press(screen.getByRole('button', { name: 'Mark safe and close' }));
  expect(mockPatch).not.toHaveBeenCalled();
  await act(async () => {
    fireEvent.press(
      within(screen.getByTestId('resolve-dialog')).getByRole('button', { name: 'Close alert' }),
    );
  });
  expect(mockPatch).toHaveBeenCalledWith('/sos/a2/resolve', {});
});

it('calls the person and opens directions', async () => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  renderAlerts();
  await screen.findByText('Asha Rao');
  fireEvent.press(screen.getByRole('button', { name: 'Call Asha Rao' }));
  expect(open).toHaveBeenCalledWith('tel:+919800000001');
  fireEvent.press(screen.getByRole('button', { name: 'Directions to Asha Rao' }));
  expect(open).toHaveBeenCalledWith('https://www.google.com/maps/search/?api=1&query=18.5,73.8');
});

it('draws from the dark palette at night', async () => {
  mockScheme.colorScheme = 'dark';
  renderAlerts();
  await screen.findByText('Asha Rao');
  const bg = StyleSheet.flatten(screen.getByTestId('staff-sos-alerts').props.style).backgroundColor;
  expect(bg).toBe(palettes.dark.background);
});

it('shows a new alert as soon as the server announces it', async () => {
  mockList.mockResolvedValueOnce([RAJU]);
  renderAlerts();
  await screen.findByText('Raju Das');
  expect(screen.queryByText('Asha Rao')).toBeNull();

  await act(async () => {
    mockLive.get('sos:new')?.({ id: 'a1' });
  });

  expect(await screen.findByText('Asha Rao')).toBeTruthy();
});
