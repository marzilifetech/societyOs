/**
 * Concierge → Request history: every request, open or finished.
 *
 * What would make these fail: a request whose state is a coloured pill
 * alone; a finished request that cannot be opened (only open ones had a
 * "Track →" link); the All / Active / Past tabs not filtering, or an empty
 * tab not saying which; a failed load shown as "no requests yet"; no way to
 * ask for help from here.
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

import HelpRequestHistoryScreen from '../app/help-requests/history';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

function renderHistory() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={metrics}>
        <DesignSystemRoot fontsReady>
          <HelpRequestHistoryScreen />
        </DesignSystemRoot>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
}

const OPEN = 'Heavy Lifting, In Progress, with Ramesh. Opens the tracker.';
const DONE = 'Package Pickup, Completed. Opens the tracker.';

beforeEach(() => {
  jest.clearAllMocks();
  mockGet.mockResolvedValue([
    {
      id: 'h1',
      category: 'Heavy Lifting',
      description: 'Move the sofa',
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
  ]);
});

it('lists every request in words, and a finished one opens too', async () => {
  renderHistory();
  expect(await screen.findByRole('button', { name: OPEN })).toBeTruthy();
  fireEvent.press(screen.getByRole('button', { name: DONE }));
  expect(router.push).toHaveBeenCalledWith('/help-requests/h2');
});

it('the tabs filter, and an empty tab says which', async () => {
  mockGet.mockResolvedValue([
    {
      id: 'h2',
      category: 'Package Pickup',
      description: 'Parcel at the gate',
      status: 'COMPLETED',
      createdAt: '2026-12-01T05:00:00.000Z',
    },
  ]);
  renderHistory();
  await screen.findByRole('button', { name: DONE });
  fireEvent.press(screen.getByRole('tab', { name: 'Active' }));
  expect(screen.queryByRole('button', { name: DONE })).toBeNull();
  expect(screen.getByText('No active requests')).toBeTruthy();
  fireEvent.press(screen.getByRole('tab', { name: 'Past' }));
  expect(screen.getByRole('button', { name: DONE })).toBeTruthy();
});

it('a failed load is an error with a retry, not "no requests yet"', async () => {
  mockGet.mockRejectedValue(new Error('Network Error'));
  renderHistory();
  expect(await screen.findByRole('button', { name: 'Try again' })).toBeTruthy();
  expect(screen.queryByText('No requests yet')).toBeNull();
});

it('help can be asked for from here', async () => {
  mockGet.mockResolvedValue([]);
  renderHistory();
  expect(await screen.findByText('No requests yet')).toBeTruthy();
  fireEvent.press(screen.getByRole('button', { name: 'Request help' }));
  expect(router.push).toHaveBeenCalledWith('/help-requests/new');
});
