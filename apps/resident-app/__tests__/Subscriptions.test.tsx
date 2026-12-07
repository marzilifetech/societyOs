/**
 * Subscriptions (newspaper and milk deliveries): list them, add one, pause,
 * resume or stop one.
 *
 * What would make these fail: the add request changing shape; a blank
 * provider sent to the API, or refused through a pop-up instead of at the
 * field; Pause, Resume or Stop calling a different route or verb (the API
 * takes PATCH to pause or cancel but POST to resume); stopping a delivery
 * without asking first; a failed action passing silently; a failed load shown
 * as "no subscriptions".
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastHost } from '@marzi/ui-native';

jest.unmock('@tanstack/react-query');
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({}),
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

import SubscriptionsScreen from '../app/subscriptions';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

function renderScreen() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={metrics}>
        <DesignSystemRoot fontsReady>
          <ToastHost>
            <SubscriptionsScreen />
          </ToastHost>
        </DesignSystemRoot>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
}

const sub = (id: string, status: string, extra: Record<string, unknown> = {}) => ({
  id,
  type: 'NEWSPAPER',
  provider: 'The Hindu',
  quantity: 1,
  frequency: 'DAILY',
  status,
  startDate: '2026-11-01T00:00:00.000Z',
  ...extra,
});

beforeEach(() => {
  jest.clearAllMocks();
  mockPost.mockResolvedValue({});
  mockPatch.mockResolvedValue({});
});

it('lists deliveries in words, cancelled ones apart', async () => {
  mockGet.mockResolvedValue([
    sub('a', 'ACTIVE'),
    sub('b', 'CANCELLED', { type: 'MILK', provider: 'Amul' }),
  ]);
  renderScreen();

  expect(await screen.findByText('The Hindu')).toBeTruthy();
  expect(mockGet).toHaveBeenCalledWith('/subscriptions');
  expect(screen.getByText('Newspaper · Quantity 1 · Daily')).toBeTruthy();
  expect(screen.getByText('Stopped deliveries')).toBeTruthy();
  expect(screen.getByText('Stopped')).toBeTruthy();
  expect(screen.getByText('Amul')).toBeTruthy();
  // Only the active one can be paused.
  expect(screen.getAllByRole('button', { name: 'Pause The Hindu' })).toHaveLength(1);
  expect(screen.queryByRole('button', { name: /Amul/ })).toBeNull();
});

it('adds a delivery with the same request as before, and asks for the provider at the field', async () => {
  mockGet.mockResolvedValue([]);
  renderScreen();

  fireEvent.press(await screen.findByRole('button', { name: 'Add a delivery' }));
  fireEvent.press(screen.getByRole('button', { name: 'Add delivery' }));
  expect(await screen.findByText('Enter who delivers it.')).toBeTruthy();
  expect(mockPost).not.toHaveBeenCalled();

  fireEvent.press(screen.getByRole('radio', { name: 'Milk' }));
  fireEvent.changeText(screen.getByLabelText('Who delivers it'), '  Mother Dairy ');
  fireEvent.changeText(screen.getByLabelText('How many'), '2');
  fireEvent.press(screen.getByRole('radio', { name: 'Weekly' }));
  fireEvent.press(screen.getByRole('button', { name: 'Add delivery' }));

  await waitFor(() =>
    expect(mockPost).toHaveBeenCalledWith('/subscriptions', {
      type: 'MILK',
      provider: 'Mother Dairy',
      quantity: 2,
      frequency: 'WEEKLY',
    }),
  );
});

it('pause is a PATCH, resume a POST', async () => {
  mockGet.mockResolvedValue([
    sub('a', 'ACTIVE'),
    sub('p', 'PAUSED', { provider: 'Amul', type: 'MILK' }),
  ]);
  renderScreen();

  fireEvent.press(await screen.findByRole('button', { name: 'Pause The Hindu' }));
  await waitFor(() => expect(mockPatch).toHaveBeenCalledWith('/subscriptions/a/pause', {}));
  fireEvent.press(screen.getByRole('button', { name: 'Resume Amul' }));
  await waitFor(() => expect(mockPost).toHaveBeenCalledWith('/subscriptions/p/resume', {}));
});

it('stopping a delivery asks first', async () => {
  mockGet.mockResolvedValue([sub('a', 'ACTIVE')]);
  renderScreen();

  fireEvent.press(await screen.findByRole('button', { name: 'Stop The Hindu' }));
  expect(mockPatch).not.toHaveBeenCalled();
  expect(screen.getByText('Stop this delivery?')).toBeTruthy();
  fireEvent.press(screen.getByRole('button', { name: 'Stop delivery' }));
  await waitFor(() => expect(mockPatch).toHaveBeenCalledWith('/subscriptions/a/cancel', {}));
});

it('a failed action says so', async () => {
  mockGet.mockResolvedValue([sub('a', 'ACTIVE')]);
  mockPatch.mockRejectedValueOnce(new Error('nope'));
  renderScreen();

  fireEvent.press(await screen.findByRole('button', { name: 'Pause The Hindu' }));
  expect(await screen.findByText('That did not go through. Please try again.')).toBeTruthy();
});

it('a failed load is an error with a retry, not an empty list', async () => {
  mockGet.mockRejectedValueOnce(new Error('down'));
  renderScreen();

  expect(await screen.findByText('Couldn’t load this')).toBeTruthy();
  expect(screen.queryByText('No deliveries yet')).toBeNull();
});
