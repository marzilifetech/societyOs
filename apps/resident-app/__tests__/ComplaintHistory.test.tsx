/**
 * Complaints → Complaint history: every complaint, open or finished.
 *
 * What would make these fail: one the society rejected reading "Cancelled"
 * (the resident had cancelled nothing, and its tracker said "Rejected"); a
 * state carried by a coloured pill alone; a complaint that cannot be opened;
 * the All / Active / Past tabs not filtering, or an empty tab not saying
 * which; a failed load shown as "no complaints yet"; no way to raise one
 * from here.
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

import ComplaintHistoryScreen from '../app/complaints/history';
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
          <ComplaintHistoryScreen />
        </DesignSystemRoot>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
}

const OPEN = 'Noise, Raised. Opens the tracker.';
const REJECTED = 'Parking, Rejected. Opens the tracker.';

beforeEach(() => {
  jest.clearAllMocks();
  mockGet.mockResolvedValue([
    {
      id: 'c1',
      category: 'NOISE',
      title: 'Noise',
      status: 'OPEN',
      createdAt: '2026-12-05T05:00:00.000Z',
    },
    {
      id: 'c2',
      category: 'PARKING',
      title: 'Parking',
      status: 'REJECTED',
      createdAt: '2026-12-01T10:00:00.000Z',
    },
  ]);
});

it('a complaint the society rejected reads "Rejected", not "Cancelled", and opens', async () => {
  renderHistory();
  expect(await screen.findByRole('button', { name: OPEN })).toBeTruthy();
  expect(screen.queryByText('Cancelled')).toBeNull();
  fireEvent.press(screen.getByRole('button', { name: REJECTED }));
  expect(router.push).toHaveBeenCalledWith('/complaints/c2');
});

it('the tabs filter, and an empty tab says which', async () => {
  mockGet.mockResolvedValue([
    {
      id: 'c2',
      category: 'PARKING',
      title: 'Parking',
      status: 'REJECTED',
      createdAt: '2026-12-01T10:00:00.000Z',
    },
  ]);
  renderHistory();
  await screen.findByRole('button', { name: REJECTED });
  fireEvent.press(screen.getByRole('tab', { name: 'Active' }));
  expect(screen.queryByRole('button', { name: REJECTED })).toBeNull();
  expect(screen.getByText('No open complaints')).toBeTruthy();
  fireEvent.press(screen.getByRole('tab', { name: 'Past' }));
  expect(screen.getByRole('button', { name: REJECTED })).toBeTruthy();
});

it('a failed load is an error with a retry, not "no complaints yet"', async () => {
  mockGet.mockRejectedValue(new Error('Network Error'));
  renderHistory();
  expect(await screen.findByRole('button', { name: 'Try again' })).toBeTruthy();
  expect(screen.queryByText('No complaints yet')).toBeNull();
});

it('a complaint can be raised from here', async () => {
  mockGet.mockResolvedValue([]);
  renderHistory();
  expect(await screen.findByText('No complaints yet')).toBeTruthy();
  fireEvent.press(screen.getByRole('button', { name: 'Raise a complaint' }));
  expect(router.push).toHaveBeenCalledWith('/complaints/new');
});
