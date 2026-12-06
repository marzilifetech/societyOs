/**
 * Services tab: book a plumber, electrician or other help, and follow the
 * requests still open.
 *
 * What would make these fail: a category a screen reader hears only as
 * "Book Plumber service", with no word on what it covers; a category that
 * opens the form without itself; an open request whose state is a coloured
 * pill alone, or that can be followed only from a small "Track" link;
 * finished requests mixed in with open ones; an empty list with no next
 * step; a failed load shown as "no requests"; history only behind an icon.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';

// The setup file stubs react-query; the screen's states ARE its query.
jest.unmock('@tanstack/react-query');
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  useSegments: () => [],
}));
const mockGet = jest.fn();
jest.mock('../src/lib/api', () => ({ api: { get: (...args: unknown[]) => mockGet(...args) } }));

import ServicesScreen from '../app/(tabs)/services';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

function renderHub() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={metrics}>
        <DesignSystemRoot fontsReady>
          <ServicesScreen />
        </DesignSystemRoot>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
}

const REQUESTS = [
  {
    id: 's1',
    category: 'Plumber',
    description: 'Kitchen tap dripping',
    status: 'ASSIGNED',
    createdAt: '2026-12-05T05:00:00.000Z',
    assignedTo: { user: { name: 'Ravi' } },
  },
  {
    id: 's2',
    category: 'Electrician',
    description: 'Fan regulator replaced',
    status: 'COMPLETED',
    createdAt: '2026-12-01T05:00:00.000Z',
    assignedTo: null,
  },
];

beforeEach(() => {
  jest.clearAllMocks();
  mockGet.mockResolvedValue(REQUESTS);
});

it('each category says what it covers, and opens the form with itself', () => {
  renderHub();
  fireEvent.press(screen.getByRole('button', { name: 'Plumber. Leaks, taps and drains.' }));
  expect(router.push).toHaveBeenCalledWith({
    pathname: '/services/new',
    params: { category: 'Plumber' },
  });
});

it('an open request says its state in words and opens its tracker', async () => {
  renderHub();
  const open = await screen.findByRole('button', {
    name: 'Plumber, Assigned, with Ravi. Opens the tracker.',
  });
  expect(screen.queryByText('Fan regulator replaced')).toBeNull();
  fireEvent.press(open);
  expect(router.push).toHaveBeenCalledWith('/services/s1');
  expect(mockGet).toHaveBeenCalledWith('/service-requests/my');
});

it('with nothing open, says so and what to do next', async () => {
  mockGet.mockResolvedValue([REQUESTS[1]]);
  renderHub();
  expect(await screen.findByText('No active requests')).toBeTruthy();
  expect(screen.getByText(/Choose a service above/)).toBeTruthy();
});

it('a failed load is said as one, with a retry, never as "no requests"', async () => {
  mockGet.mockRejectedValue(new Error('Network Error'));
  renderHub();
  expect(await screen.findByRole('button', { name: 'Try again' })).toBeTruthy();
  expect(screen.queryByText('No active requests')).toBeNull();
});

it('history is one labelled tap away', () => {
  renderHub();
  fireEvent.press(screen.getByRole('button', { name: 'Service history' }));
  expect(router.push).toHaveBeenCalledWith('/services/history');
});
