/**
 * Your laundry bookings, and booking one.
 *
 * What would make these fail: a booking shown as "2026-12-08 at 11:00"; a
 * cancel without asking, or offered once the laundry is picked up; a slot
 * offered after it has been taken, or booking without a time; an alert for
 * any of it.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { Alert } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastHost } from '@marzi/ui-native';

jest.unmock('@tanstack/react-query');
const mockPush = jest.fn();
const mockReplace = jest.fn();
jest.mock('expo-router', () => ({
  router: {
    push: (...a: unknown[]) => mockPush(...a),
    back: jest.fn(),
    replace: (...a: unknown[]) => mockReplace(...a),
    canGoBack: () => true,
  },
  useSegments: () => [],
  useFocusEffect: () => {},
}));
const mockGet = jest.fn();
const mockPost = jest.fn();
const mockPatch = jest.fn();
jest.mock('../src/lib/api', () => ({
  api: {
    get: (...args: unknown[]) => mockGet(...args),
    post: (...args: unknown[]) => mockPost(...args),
    patch: (...args: unknown[]) => mockPatch(...args),
  },
}));

import LaundryScreen from '../app/laundry';
import BookLaundryScreen from '../app/laundry/book';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

type Booking = { id: string; date: string; timeSlot: string; type: string; status: string };
let bookings: Booking[];
let slots: Record<string, string[]>;
let failBookings: boolean;

function serve() {
  mockGet.mockImplementation(async (path: string) => {
    if (path === '/laundry/bookings/my') {
      if (failBookings) throw new Error('Could not reach the server.');
      return bookings;
    }
    const m = path.match(/^\/laundry\/slots\?date=(.+)$/);
    if (m) return slots[m[1]] ?? [];
    throw new Error(`unexpected ${path}`);
  });
  mockPatch.mockImplementation(async (path: string) => {
    const id = path.split('/')[3];
    bookings = bookings.map((b) => (b.id === id ? { ...b, status: 'CANCELLED' } : b));
    return {};
  });
}

function renderScreen(Screen: () => React.JSX.Element) {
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

let alertSpy: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks();
  alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  // Monday 7 December 2026, 12:30 pm.
  jest.useFakeTimers({
    now: new Date(2026, 11, 7, 12, 30),
    doNotFake: [
      'setTimeout',
      'clearTimeout',
      'setInterval',
      'clearInterval',
      'setImmediate',
      'clearImmediate',
      'nextTick',
      'queueMicrotask',
      'requestAnimationFrame',
      'cancelAnimationFrame',
      'requestIdleCallback',
      'cancelIdleCallback',
      'hrtime',
      'performance',
    ],
  });
  failBookings = false;
  bookings = [
    { id: 'b1', date: '2026-12-08', timeSlot: '11:00', type: 'WASH_AND_IRON', status: 'SCHEDULED' },
    { id: 'b2', date: '2026-12-07', timeSlot: '09:00', type: 'DRY_CLEAN', status: 'PICKED_UP' },
    { id: 'b3', date: '2026-12-01', timeSlot: '14:00', type: 'IRON_ONLY', status: 'DELIVERED' },
  ];
  slots = {
    '2026-12-07': ['14:00', '16:00'],
    '2026-12-08': ['09:00', '11:00', '14:00', '16:00'],
  };
  serve();
});
afterEach(() => {
  jest.useRealTimers();
  expect(alertSpy).not.toHaveBeenCalled();
  alertSpy.mockRestore();
});

describe('your bookings', () => {
  it('says what, when and where each one is, in words', async () => {
    renderScreen(LaundryScreen);

    const coming = await screen.findByTestId('laundry-coming');
    expect(within(coming).getByText('Wash and iron')).toBeTruthy();
    expect(within(coming).getByText('Tomorrow, 11:00 am')).toBeTruthy();
    expect(within(coming).getByText('Booked')).toBeTruthy();
    expect(within(coming).getByText('Dry cleaning')).toBeTruthy();
    expect(within(coming).getByText('Picked up')).toBeTruthy();

    const past = screen.getByTestId('laundry-past');
    expect(within(past).getByText('Ironing only')).toBeTruthy();
    expect(within(past).getByText('Delivered')).toBeTruthy();
  });

  it('cancels only after asking, and only before pickup', async () => {
    renderScreen(LaundryScreen);

    const cancel = await screen.findByRole('button', {
      name: 'Cancel laundry on Tomorrow, 11:00 am',
    });
    expect(screen.getAllByRole('button', { name: /^Cancel laundry/ })).toHaveLength(1);

    fireEvent.press(cancel);
    expect(mockPatch).not.toHaveBeenCalled();
    fireEvent.press(
      within(screen.getByTestId('cancel-laundry-dialog')).getByRole('button', {
        name: 'Cancel booking',
      }),
    );

    expect(await screen.findByText('Laundry on Tomorrow, 11:00 am cancelled.')).toBeTruthy();
    expect(mockPatch).toHaveBeenCalledWith('/laundry/bookings/b1/cancel', {});
  });

  it('leads to booking when there is nothing booked', async () => {
    bookings = [];
    renderScreen(LaundryScreen);

    expect(await screen.findByText('No laundry booked')).toBeTruthy();
    fireEvent.press(screen.getAllByRole('button', { name: 'Book laundry' })[0]);
    expect(mockPush).toHaveBeenCalledWith('/laundry/book');
  });

  it('offers a retry when they did not load', async () => {
    failBookings = true;
    renderScreen(LaundryScreen);

    const retry = await screen.findByRole('button', { name: 'Try again' });
    failBookings = false;
    fireEvent.press(retry);
    expect(await screen.findByText('Wash and iron')).toBeTruthy();
  });
});

describe('booking', () => {
  it('books the day, service and time chosen', async () => {
    mockPost.mockResolvedValue({ id: 'b9' });
    renderScreen(BookLaundryScreen);

    fireEvent.press(await screen.findByRole('radio', { name: 'Tomorrow' }));
    fireEvent.press(screen.getByRole('radio', { name: 'Wash and iron' }));
    fireEvent.press(await screen.findByRole('radio', { name: '11:00 am' }));
    fireEvent.press(screen.getByRole('button', { name: 'Book laundry' }));

    expect(await screen.findByText('Laundry booked: Tomorrow, 11:00 am.')).toBeTruthy();
    expect(mockPost).toHaveBeenCalledWith('/laundry/bookings', {
      date: '2026-12-08',
      timeSlot: '11:00',
      type: 'WASH_AND_IRON',
    });
    expect(mockReplace).toHaveBeenCalledWith('/laundry');
  });

  it('asks for a time instead of booking without one', async () => {
    renderScreen(BookLaundryScreen);

    await screen.findByRole('radio', { name: '2:00 pm' });
    fireEvent.press(screen.getByRole('button', { name: 'Book laundry' }));
    expect(screen.getByText('Choose a time.')).toBeTruthy();
    expect(mockPost).not.toHaveBeenCalled();
  });

  it('says when a day has no times left', async () => {
    slots['2026-12-07'] = [];
    renderScreen(BookLaundryScreen);

    expect(await screen.findByText('No times left today. Try another day.')).toBeTruthy();
  });

  it('when the slot was just taken, says so and offers only what is left', async () => {
    mockPost.mockImplementation(async () => {
      slots['2026-12-07'] = ['16:00'];
      throw Object.assign(new Error('That slot was just booked. Pick another time.'), {
        status: 409,
      });
    });
    renderScreen(BookLaundryScreen);

    fireEvent.press(await screen.findByRole('radio', { name: '2:00 pm' }));
    fireEvent.press(screen.getByRole('button', { name: 'Book laundry' }));

    expect(await screen.findByText('That slot was just booked. Pick another time.')).toBeTruthy();
    await screen.findByRole('radio', { name: '4:00 pm' });
    expect(screen.queryByRole('radio', { name: '2:00 pm' })).toBeNull();
    expect(mockReplace).not.toHaveBeenCalled();
  });
});
