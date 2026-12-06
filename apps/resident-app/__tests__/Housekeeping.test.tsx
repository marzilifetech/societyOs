/**
 * Booking a cleaning, cancelling it, and saying how it went.
 *
 * What would make these fail: statuses or kinds in the server's own words
 * ("IN_PROGRESS", "DEEP_CLEAN"); a cancel offered once someone is on the way
 * (the server refuses it) or made without asking; the rating the server has
 * always taken never offered; a booking with no kind, no time or a time
 * already gone; an alert.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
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
  useLocalSearchParams: () => ({}),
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
// The native date picker cannot be driven here: a text field stands in.
jest.mock('../src/components/common/DateField', () => {
  const { createElement } = jest.requireActual('react');
  const { TextField } = jest.requireActual('@marzi/ui-native');
  return {
    DateField: (p: { label: string; value: string; onChange: (v: string) => void }) =>
      createElement(TextField, { label: p.label, value: p.value ?? '', onChangeText: p.onChange }),
  };
});

import HousekeepingScreen from '../app/housekeeping';
import NewHousekeepingScreen from '../app/housekeeping/new';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

type Req = Record<string, unknown>;
const requests: Req[] = [
  { id: 'h1', type: 'DEEP_CLEAN', status: 'PENDING', scheduledAt: '2026-12-09T04:30:00.000Z' },
  { id: 'h2', type: 'KITCHEN', status: 'IN_PROGRESS', scheduledAt: '2026-12-07T05:30:00.000Z' },
  {
    id: 'h3',
    type: 'REGULAR',
    status: 'COMPLETED',
    scheduledAt: '2026-12-01T04:30:00.000Z',
    rating: null,
  },
  { id: 'h4', type: 'BATHROOM', status: 'CANCELLED', scheduledAt: '2026-11-25T04:30:00.000Z' },
  {
    id: 'h5',
    type: 'WINDOWS',
    status: 'COMPLETED',
    scheduledAt: '2026-11-20T04:30:00.000Z',
    rating: '4',
  },
];
let list: Req[];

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
  jest.useFakeTimers({
    now: new Date('2026-12-07T07:00:00.000Z'),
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
  list = requests;
  mockGet.mockImplementation(async (path: string) => {
    if (path === '/housekeeping') return list;
    throw new Error(`unexpected ${path}`);
  });
  mockPost.mockResolvedValue({ id: 'new' });
  mockPatch.mockResolvedValue({});
});
afterEach(() => {
  jest.useRealTimers();
  expect(alertSpy).not.toHaveBeenCalled();
  alertSpy.mockRestore();
});

describe('your cleanings', () => {
  it('says what is coming up and what is done, in words', async () => {
    renderScreen(HousekeepingScreen);

    const coming = await screen.findByTestId('housekeeping-coming');
    expect(within(coming).getByText('Deep clean')).toBeTruthy();
    expect(within(coming).getByText('Requested')).toBeTruthy();
    expect(within(coming).getByText('Kitchen')).toBeTruthy();
    expect(within(coming).getByText('Being cleaned')).toBeTruthy();

    const past = screen.getByTestId('housekeeping-past');
    expect(within(past).getByText('Regular clean')).toBeTruthy();
    expect(within(past).getByText('Cancelled')).toBeTruthy();
    expect(within(past).getByLabelText('You rated it 4 out of 5')).toBeTruthy();
    expect(screen.queryByText(/DEEP_CLEAN|IN_PROGRESS/)).toBeNull();
  });

  it('cancels one still to come, after asking, and not one already started', async () => {
    renderScreen(HousekeepingScreen);

    fireEvent.press(await screen.findByRole('button', { name: /^Cancel deep clean on / }));
    expect(screen.queryByRole('button', { name: /^Cancel kitchen on / })).toBeNull();
    expect(mockPatch).not.toHaveBeenCalled();

    const dialog = screen.getByTestId('cancel-cleaning-dialog');
    fireEvent.press(within(dialog).getByRole('button', { name: 'Cancel cleaning' }));

    expect(await screen.findByText(/^Deep clean on .* cancelled\.$/)).toBeTruthy();
    expect(mockPatch).toHaveBeenCalledWith('/housekeeping/h1/cancel', {});
  });

  it('rates a finished cleaning, with a star chosen first', async () => {
    renderScreen(HousekeepingScreen);

    fireEvent.press(await screen.findByRole('button', { name: /^Rate the regular clean on / }));
    fireEvent.press(screen.getByRole('button', { name: 'Send rating' }));
    expect(screen.getByText('Choose a rating first.')).toBeTruthy();
    expect(mockPatch).not.toHaveBeenCalled();

    fireEvent.press(screen.getByRole('radio', { name: '5 stars, Excellent' }));
    fireEvent.changeText(screen.getByLabelText('Anything to add? (optional)'), ' Very thorough ');
    fireEvent.press(screen.getByRole('button', { name: 'Send rating' }));

    expect(await screen.findByText('Thank you for rating it.')).toBeTruthy();
    expect(mockPatch).toHaveBeenCalledWith('/housekeeping/h3/rate', {
      rating: 5,
      review: 'Very thorough',
    });
  });

  it('leads to a booking when there is none', async () => {
    list = [];
    renderScreen(HousekeepingScreen);

    expect(await screen.findByText('No cleaning booked')).toBeTruthy();
    fireEvent.press(screen.getAllByRole('button', { name: 'Book a cleaning' })[0]);
    expect(mockPush).toHaveBeenCalledWith('/housekeeping/new');
  });
});

describe('booking one', () => {
  it('sends the kind, the time and any notes', async () => {
    renderScreen(NewHousekeepingScreen);

    fireEvent.press(screen.getByRole('radio', { name: 'Deep clean' }));
    fireEvent.changeText(screen.getByLabelText('When'), '2026-12-12T04:30:00.000Z');
    fireEvent.changeText(
      screen.getByLabelText('Anything they should know? (optional)'),
      ' Balcony too ',
    );
    fireEvent.press(screen.getByRole('button', { name: 'Book cleaning' }));

    expect(await screen.findByText(/^Cleaning booked: Deep clean, Sat, 12 Dec/)).toBeTruthy();
    expect(mockPost).toHaveBeenCalledWith('/housekeeping', {
      type: 'DEEP_CLEAN',
      scheduledAt: '2026-12-12T04:30:00.000Z',
      notes: 'Balcony too',
    });
    expect(mockReplace).toHaveBeenCalledWith('/housekeeping');
  });

  it('asks for a kind and a time from now on', async () => {
    renderScreen(NewHousekeepingScreen);

    fireEvent.press(screen.getByRole('button', { name: 'Book cleaning' }));
    expect(screen.getByText('Choose what to clean.')).toBeTruthy();
    expect(screen.getByText('Choose when.')).toBeTruthy();

    fireEvent.press(screen.getByRole('radio', { name: 'Kitchen' }));
    fireEvent.changeText(screen.getByLabelText('When'), '2026-12-06T04:30:00.000Z');
    fireEvent.press(screen.getByRole('button', { name: 'Book cleaning' }));
    expect(screen.getByText('Choose a time from now on.')).toBeTruthy();
    await waitFor(() => expect(mockPost).not.toHaveBeenCalled());
  });
});
