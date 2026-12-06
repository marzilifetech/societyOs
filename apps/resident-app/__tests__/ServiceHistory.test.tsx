/**
 * Services → Service history: every request, open or finished.
 *
 * What would make these fail: a state carried by a coloured pill alone; a
 * finished request that cannot be opened; the All / Active / Past tabs not
 * filtering, or an empty tab not saying which; a failed load shown as "no
 * requests yet"; no way to book from here.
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
  // Refetch on focus; nothing to focus in a test.
  useFocusEffect: () => {},
}));
const mockGet = jest.fn();
jest.mock('../src/lib/api', () => ({ api: { get: (...args: unknown[]) => mockGet(...args) } }));

import ServiceHistoryScreen from '../app/services/history';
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
          <ServiceHistoryScreen />
        </DesignSystemRoot>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
}

const OPEN = 'Plumber, In progress, with Ravi. Opens the tracker.';
const DONE = 'Electrician, Completed. Opens the tracker.';
const done = {
  id: 's2',
  category: 'Electrician',
  description: 'Fan regulator',
  status: 'COMPLETED',
  createdAt: '2026-12-01T05:00:00.000Z',
  assignedTo: null,
};

beforeEach(() => {
  jest.clearAllMocks();
  mockGet.mockResolvedValue([
    {
      id: 's1',
      category: 'Plumber',
      description: 'Kitchen tap',
      status: 'IN_PROGRESS',
      createdAt: '2026-12-05T05:00:00.000Z',
      assignedTo: { user: { name: 'Ravi' } },
    },
    done,
  ]);
});

it('lists every request in words, and a finished one opens too', async () => {
  renderHistory();
  expect(await screen.findByRole('button', { name: OPEN })).toBeTruthy();
  fireEvent.press(screen.getByRole('button', { name: DONE }));
  expect(router.push).toHaveBeenCalledWith('/services/s2');
});

it('the tabs filter, and an empty tab says which', async () => {
  mockGet.mockResolvedValue([done]);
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

it('a service can be booked from here', async () => {
  mockGet.mockResolvedValue([]);
  renderHistory();
  expect(await screen.findByText('No requests yet')).toBeTruthy();
  fireEvent.press(screen.getByRole('button', { name: 'Book a service' }));
  expect(router.push).toHaveBeenCalledWith('/services/new');
});
