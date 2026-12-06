/**
 * Booking an amenity: a day, a free time, then Book.
 *
 * What would make these fail: offering this morning's slots in the
 * afternoon; offering a time someone has already booked (the server's
 * availability was never asked); a day or a time a screen reader cannot tell
 * is chosen; a Book button that sits disabled without saying why; an alert
 * on success or failure; a clash that leaves the taken time on offer.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Alert } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastHost } from '@marzi/ui-native';

jest.unmock('@tanstack/react-query');
const mockReplace = jest.fn();
jest.mock('expo-router', () => ({
  router: {
    push: jest.fn(),
    back: jest.fn(),
    replace: (...a: unknown[]) => mockReplace(...a),
    canGoBack: () => true,
  },
  useSegments: () => [],
  useFocusEffect: () => {},
  useLocalSearchParams: () => ({ id: 'a1' }),
}));
const mockGet = jest.fn();
const mockPost = jest.fn();
jest.mock('../src/lib/api', () => ({
  api: {
    get: (...args: unknown[]) => mockGet(...args),
    post: (...args: unknown[]) => mockPost(...args),
  },
}));

import AmenityScreen from '../app/amenities/[id]';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

/** Exclusive use (no capacity): one booking holds the slot. */
const HALL = {
  id: 'a1',
  name: 'Party hall',
  description: 'Seats 60.',
  availableFrom: '09:00',
  availableTo: '21:00',
  capacity: 0,
  pricePerHour: 0,
  status: 'AVAILABLE',
};
let booked: Record<string, { startSlot: string; endSlot: string }[]>;

function renderBooking() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={metrics}>
        <DesignSystemRoot fontsReady>
          <ToastHost>
            <AmenityScreen />
          </ToastHost>
        </DesignSystemRoot>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
}

let alertSpy: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks();
  // 3:30 pm on Monday 7 December, on the phone's clock. Only Date is faked.
  jest.useFakeTimers({
    now: new Date(2026, 11, 7, 15, 30),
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
  booked = { '2026-12-07': [{ startSlot: '18:00', endSlot: '19:00' }], '2026-12-08': [] };
  mockGet.mockImplementation(async (path: string) => {
    if (path === '/amenities/a1') return HALL;
    const m = /^\/amenities\/a1\/availability\?date=(.+)$/.exec(path);
    if (m) return { bookedSlots: booked[m[1]] ?? [], date: m[1] };
    throw new Error(`unexpected ${path}`);
  });
  mockPost.mockResolvedValue({ id: 'b9', status: 'PENDING' });
});
afterEach(() => {
  jest.useRealTimers();
  expect(alertSpy).not.toHaveBeenCalled();
  alertSpy.mockRestore();
});

it('offers today’s times that have not started and are not taken', async () => {
  renderBooking();

  expect(await screen.findByRole('radio', { name: 'Today' })).toBeChecked();
  expect(await screen.findByRole('radio', { name: '4:00 pm to 5:00 pm' })).toBeTruthy();
  expect(mockGet).toHaveBeenCalledWith('/amenities/a1/availability?date=2026-12-07');
  // Started already: not offered.
  expect(screen.queryByRole('radio', { name: /^3:00 pm to 4:00 pm/ })).toBeNull();
  // Someone has it: shown, said, and not choosable.
  expect(screen.getByRole('radio', { name: '6:00 pm to 7:00 pm, already booked' })).toBeDisabled();
});

it('asks for a time rather than sitting disabled', async () => {
  renderBooking();
  await screen.findByRole('radio', { name: '4:00 pm to 5:00 pm' });

  fireEvent.press(screen.getByRole('button', { name: 'Book' }));
  expect(screen.getByText('Choose a time.')).toBeTruthy();
  expect(mockPost).not.toHaveBeenCalled();
});

it('books another day, says so, and shows your bookings', async () => {
  renderBooking();
  fireEvent.press(await screen.findByRole('radio', { name: '4:00 pm to 5:00 pm' }));

  // A new day clears the time chosen for the old one.
  fireEvent.press(screen.getByRole('radio', { name: 'Tomorrow' }));
  const nine = await screen.findByRole('radio', { name: '9:00 am to 10:00 am' });
  expect(mockGet).toHaveBeenCalledWith('/amenities/a1/availability?date=2026-12-08');
  expect(screen.getByRole('radio', { name: '4:00 pm to 5:00 pm' })).not.toBeChecked();

  fireEvent.press(nine);
  expect(nine).toBeChecked();
  fireEvent.press(screen.getByRole('button', { name: 'Book' }));

  expect(
    await screen.findByText('Booked: Party hall, Tomorrow, 9:00 am to 10:00 am.'),
  ).toBeTruthy();
  expect(mockPost).toHaveBeenCalledWith('/amenities/bookings', {
    amenityId: 'a1',
    date: '2026-12-08',
    startSlot: '09:00',
    endSlot: '10:00',
  });
  expect(mockReplace).toHaveBeenCalledWith('/amenities/bookings');
});

it('says when the time was taken meanwhile, and stops offering it', async () => {
  mockPost.mockImplementationOnce(async () => {
    booked['2026-12-07'] = [...booked['2026-12-07'], { startSlot: '16:00', endSlot: '17:00' }];
    throw Object.assign(new Error('That time is already booked. Pick another slot.'), {
      status: 409,
    });
  });
  renderBooking();

  fireEvent.press(await screen.findByRole('radio', { name: '4:00 pm to 5:00 pm' }));
  fireEvent.press(screen.getByRole('button', { name: 'Book' }));

  expect(await screen.findByText('Not booked')).toBeTruthy();
  expect(screen.getByText('That time is already booked. Pick another slot.')).toBeTruthy();
  expect(
    await screen.findByRole('radio', { name: '4:00 pm to 5:00 pm, already booked' }),
  ).toBeDisabled();
  expect(mockReplace).not.toHaveBeenCalled();
});
