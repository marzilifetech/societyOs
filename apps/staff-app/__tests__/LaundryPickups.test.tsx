/**
 * Staff → Laundry pickups (BRD §4.6): the bookings to collect, soonest
 * first, each leading to the pickup screen; and what was collected.
 *
 * What would make these fail: the list filtered on the phone instead of by
 * the server; a booking without the flat, the resident or when to collect;
 * Pick up opening another booking, or offered on one already picked up; a
 * failed load shown as an empty list, or without Try again.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastHost } from '@marzi/ui-native';

jest.mock('nativewind', () => ({ useColorScheme: () => ({ colorScheme: 'light' }) }));

const mockGet = jest.fn();
jest.mock('../src/lib/api', () => ({
  api: { get: (...args: unknown[]) => mockGet(...args) },
}));

import LaundryPickupsScreen from '../app/laundry';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

function renderList() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={metrics}>
        <DesignSystemRoot fontsReady>
          <ToastHost>
            <LaundryPickupsScreen />
          </ToastHost>
        </DesignSystemRoot>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
}

const ASHA = {
  id: 'b-1',
  status: 'SCHEDULED',
  type: 'WASH_AND_IRON',
  itemCount: 6,
  scheduledAt: '2026-12-14T04:30:00.000Z',
  date: '2026-12-14',
  timeSlot: '10:00',
  resident: { user: { name: 'Asha Rao' }, flat: { block: 'A', number: '101' } },
};
const KIRAN = {
  ...ASHA,
  id: 'b-2',
  type: 'DRY_CLEAN',
  timeSlot: '14:00',
  resident: { user: { name: 'Kiran Shah' }, flat: { block: 'B', number: '202' } },
};

const SCHEDULED = '/laundry/staff/bookings?status=SCHEDULED';
const PICKED_UP = '/laundry/staff/bookings?status=PICKED_UP';

beforeEach(() => jest.clearAllMocks());

it('shows a placeholder while the list loads', () => {
  mockGet.mockReturnValue(new Promise(() => undefined));
  renderList();
  expect(screen.getByTestId('laundry-loading')).toBeTruthy();
});

it('asks the server for the bookings to pick up, and shows each with flat, resident and when', async () => {
  mockGet.mockResolvedValue([ASHA, KIRAN]);
  renderList();
  expect(await screen.findByText('A-101 · Asha Rao')).toBeTruthy();
  expect(mockGet).toHaveBeenCalledWith(SCHEDULED);
  expect(screen.getByText('Wash & iron · 6 items')).toBeTruthy();
  expect(screen.getByText('Mon 14 Dec · 10:00')).toBeTruthy();
  expect(screen.getByText('B-202 · Kiran Shah')).toBeTruthy();
});

it('Pick up opens the pickup screen for that booking', async () => {
  mockGet.mockResolvedValue([ASHA, KIRAN]);
  renderList();
  fireEvent.press(await screen.findByRole('button', { name: 'Pick up laundry for B-202' }));
  expect(router.push).toHaveBeenCalledWith('/laundry/b-2/pickup');
});

it('says so when nothing is waiting', async () => {
  mockGet.mockResolvedValue([]);
  renderList();
  expect(await screen.findByText('No pickups waiting')).toBeTruthy();
});

it('shows what was picked up from the server, with no Pick up button', async () => {
  mockGet.mockImplementation(async (path: string) =>
    path === PICKED_UP ? [{ ...ASHA, status: 'PICKED_UP' }] : [KIRAN],
  );
  renderList();
  await screen.findByText('B-202 · Kiran Shah');
  fireEvent.press(screen.getByRole('tab', { name: 'Picked up' }));
  expect(await screen.findByText('A-101 · Asha Rao')).toBeTruthy();
  expect(mockGet).toHaveBeenCalledWith(PICKED_UP);
  expect(screen.queryByRole('button', { name: /^Pick up laundry/ })).toBeNull();
});

it('a failed load says so and offers Try again', async () => {
  mockGet.mockRejectedValueOnce(new Error('offline')).mockResolvedValue([ASHA]);
  renderList();
  expect(await screen.findByText('Could not load laundry bookings.')).toBeTruthy();
  fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
  await waitFor(() => expect(screen.getByText('A-101 · Asha Rao')).toBeTruthy());
});
