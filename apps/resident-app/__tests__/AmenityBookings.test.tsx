/**
 * Your amenity bookings: coming up, and past or cancelled.
 *
 * What would make these fail: every booking labelled "Pending" forever
 * (nothing on the server ever confirms one; a booking holds its slot from
 * the moment it is made); a cancel in an alert, or without asking; a cancel
 * offered on a past booking; a failure that goes unsaid.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { Alert } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastHost } from '@marzi/ui-native';

jest.unmock('@tanstack/react-query');
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  router: {
    push: (...a: unknown[]) => mockPush(...a),
    back: jest.fn(),
    replace: jest.fn(),
    canGoBack: () => true,
  },
  useSegments: () => [],
  useFocusEffect: () => {},
}));
const mockGet = jest.fn();
const mockDelete = jest.fn();
jest.mock('../src/lib/api', () => ({
  api: {
    get: (...args: unknown[]) => mockGet(...args),
    delete: (...args: unknown[]) => mockDelete(...args),
  },
}));

import BookingsScreen from '../app/amenities/bookings';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

type Booking = { id: string; status: string; [k: string]: unknown };
let server: Booking[];

function renderBookings() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={metrics}>
        <DesignSystemRoot fontsReady>
          <ToastHost>
            <BookingsScreen />
          </ToastHost>
        </DesignSystemRoot>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
}

let alertSpy: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers({
    now: new Date(2026, 11, 7, 10, 0),
    doNotFake: [
      'nextTick',
      'setImmediate',
      'clearImmediate',
      'setTimeout',
      'clearTimeout',
      'setInterval',
      'clearInterval',
      'queueMicrotask',
      'requestAnimationFrame',
      'cancelAnimationFrame',
      'requestIdleCallback',
      'cancelIdleCallback',
      'hrtime',
      'performance',
    ],
  });
  alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  server = [
    {
      id: 'b1',
      status: 'PENDING',
      date: '2026-12-08T00:00:00.000Z',
      startSlot: '18:00',
      endSlot: '19:00',
      amenity: { name: 'Party hall' },
    },
    {
      id: 'b2',
      status: 'PENDING',
      date: '2026-12-01T00:00:00.000Z',
      startSlot: '07:00',
      endSlot: '08:00',
      amenity: { name: 'Badminton court' },
    },
  ];
  mockGet.mockImplementation(async () => server.map((b) => ({ ...b })));
  mockDelete.mockImplementation(async (path: string) => {
    const id = path.split('/').pop();
    server = server.map((b) => (b.id === id ? { ...b, status: 'CANCELLED' } : b));
    return server.find((b) => b.id === id);
  });
});
afterEach(() => {
  jest.useRealTimers();
  expect(alertSpy).not.toHaveBeenCalled();
  alertSpy.mockRestore();
});

const booking = (id: string) => within(screen.getByTestId(`booking-${id}`));

it('shows coming bookings as booked, and past ones without a cancel', async () => {
  renderBookings();

  expect(await screen.findByText('Coming up')).toBeTruthy();
  expect(mockGet).toHaveBeenCalledWith('/amenities/bookings/my');
  expect(booking('b1').getByText('Party hall')).toBeTruthy();
  expect(booking('b1').getByText('Tomorrow, 6:00 pm to 7:00 pm')).toBeTruthy();
  expect(booking('b1').getByText('Booked')).toBeTruthy();
  expect(screen.queryByText('Pending')).toBeNull();

  expect(screen.getByText('Past')).toBeTruthy();
  expect(booking('b2').queryByRole('button', { name: /Cancel/ })).toBeNull();
});

it('cancels a coming booking only after asking', async () => {
  renderBookings();
  await screen.findByText('Coming up');

  fireEvent.press(booking('b1').getByRole('button', { name: 'Cancel this booking' }));
  expect(mockDelete).not.toHaveBeenCalled();
  fireEvent.press(
    within(screen.getByTestId('cancel-booking-dialog')).getByRole('button', {
      name: 'Cancel booking',
    }),
  );

  expect(await screen.findByText('Booking cancelled.')).toBeTruthy();
  expect(mockDelete).toHaveBeenCalledWith('/amenities/bookings/b1');
  expect(await booking('b1').findByText('Cancelled')).toBeTruthy();
  expect(booking('b1').queryByRole('button', { name: 'Cancel this booking' })).toBeNull();
});

it('says when a cancel did not go through', async () => {
  mockDelete.mockRejectedValueOnce(new Error('Network down'));
  renderBookings();
  await screen.findByText('Coming up');

  fireEvent.press(booking('b1').getByRole('button', { name: 'Cancel this booking' }));
  fireEvent.press(
    within(screen.getByTestId('cancel-booking-dialog')).getByRole('button', {
      name: 'Cancel booking',
    }),
  );
  expect(await screen.findByText('Not cancelled. Network down')).toBeTruthy();
});

it('has a way to book when there are none', async () => {
  server = [];
  renderBookings();

  expect(await screen.findByText('No bookings yet')).toBeTruthy();
  fireEvent.press(screen.getByRole('button', { name: 'Book an amenity' }));
  expect(mockPush).toHaveBeenCalledWith('/amenities');
});

it('shows a load failure as one, and tries again', async () => {
  mockGet.mockRejectedValueOnce(new Error('Network down'));
  renderBookings();

  fireEvent.press(await screen.findByRole('button', { name: 'Try again' }));
  expect(await screen.findByText('Party hall')).toBeTruthy();
});
