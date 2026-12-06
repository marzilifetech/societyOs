/**
 * Concierge (Home → Concierge): pick what you need help with, and follow the
 * requests still open.
 *
 * What would make these fail: a category a screen reader hears only by its
 * title (each had a one-line description that was never drawn); a category
 * that opens the form without itself; an open request whose state is
 * carried by a coloured pill alone, or that can be followed only from a
 * small "Track" button; finished requests mixed in with open ones; an empty
 * list with no next step; a failed load shown as "no requests"; history
 * reachable only by an unlabelled icon.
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

import HelpRequestsScreen from '../app/help-requests';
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
          <HelpRequestsScreen />
        </DesignSystemRoot>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
}

const REQUESTS = [
  {
    id: 'h1',
    category: 'Heavy Lifting',
    description: 'Move the sofa to the balcony',
    status: 'IN_PROGRESS',
    createdAt: '2026-12-05T05:00:00.000Z',
    staffName: 'Ramesh',
  },
  {
    id: 'h2',
    category: 'Package Pickup',
    description: 'Parcel at the gate',
    status: 'COMPLETED',
    createdAt: '2026-12-01T05:00:00.000Z',
  },
];

beforeEach(() => {
  jest.clearAllMocks();
  mockGet.mockResolvedValue(REQUESTS);
});

it('each category says what it is for, and opens the form with itself', async () => {
  renderHub();
  fireEvent.press(
    screen.getByRole('button', { name: 'Package Pickup. Collect a parcel or package.' }),
  );
  expect(router.push).toHaveBeenCalledWith({
    pathname: '/help-requests/new',
    // The wire value the form selects by; the label left it unselected.
    params: { category: 'COURIER' },
  });
});

it('an open request says its state in words and opens its tracker', async () => {
  renderHub();
  const open = await screen.findByRole('button', {
    name: 'Heavy Lifting, In Progress, with Ramesh. Opens the tracker.',
  });
  expect(screen.queryByText('Parcel at the gate')).toBeNull();
  fireEvent.press(open);
  expect(router.push).toHaveBeenCalledWith('/help-requests/h1');
});

it('with nothing open, says so and what to do next', async () => {
  mockGet.mockResolvedValue([REQUESTS[1]]);
  renderHub();
  expect(await screen.findByText('No active requests')).toBeTruthy();
  expect(screen.getByText(/Choose what you need above/)).toBeTruthy();
});

it('a failed load is said as one, with a retry, never as "no requests"', async () => {
  mockGet.mockRejectedValue(new Error('Network Error'));
  renderHub();
  expect(await screen.findByRole('button', { name: 'Try again' })).toBeTruthy();
  expect(screen.queryByText('No active requests')).toBeNull();
});

it('history is one labelled tap away', async () => {
  renderHub();
  fireEvent.press(screen.getByRole('button', { name: 'Request history' }));
  expect(router.push).toHaveBeenCalledWith('/help-requests/history');
});
