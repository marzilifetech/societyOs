/**
 * Complaints (Home → Complaints): pick what the complaint is about, and
 * follow the ones still open.
 *
 * What would make these fail: a category that opens the form with a label
 * instead of its wire value; an open complaint whose state is a coloured
 * pill alone, or that can be followed only from a small "Track Complaint"
 * button; finished complaints mixed in with open ones; an empty list with
 * no next step; a failed load shown as "no complaints"; history reachable
 * only by an icon.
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

import ComplaintsScreen from '../app/complaints';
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
          <ComplaintsScreen />
        </DesignSystemRoot>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
}

const COMPLAINTS = [
  {
    id: 'c1',
    category: 'NOISE',
    title: 'Noise',
    description: 'Loud music after midnight',
    status: 'UNDER_REVIEW',
    createdAt: '2026-12-05T05:00:00.000Z',
  },
  {
    id: 'c2',
    category: 'WATER',
    title: 'Water',
    description: 'Low pressure on the 3rd floor',
    status: 'RESOLVED',
    createdAt: '2026-12-01T05:00:00.000Z',
  },
];

beforeEach(() => {
  jest.clearAllMocks();
  mockGet.mockResolvedValue(COMPLAINTS);
});

it('each category says what it is for, and opens the form with its wire value', () => {
  renderHub();
  fireEvent.press(screen.getByRole('button', { name: 'Neighbour. A problem with a neighbour.' }));
  expect(router.push).toHaveBeenCalledWith({
    pathname: '/complaints/new',
    params: { category: 'NEIGHBOR' },
  });
});

it('an open complaint says its state in words and opens its tracker', async () => {
  renderHub();
  const open = await screen.findByRole('button', {
    name: 'Noise, Being reviewed. Opens the tracker.',
  });
  expect(screen.queryByText('Low pressure on the 3rd floor')).toBeNull();
  fireEvent.press(open);
  expect(router.push).toHaveBeenCalledWith('/complaints/c1');
  expect(mockGet).toHaveBeenCalledWith('/complaints/my');
});

it('with nothing open, says so and what to do next', async () => {
  mockGet.mockResolvedValue([COMPLAINTS[1]]);
  renderHub();
  expect(await screen.findByText('No open complaints')).toBeTruthy();
  expect(screen.getByText(/Choose what it is about above/)).toBeTruthy();
});

it('a failed load is said as one, with a retry, never as "no complaints"', async () => {
  mockGet.mockRejectedValue(new Error('Network Error'));
  renderHub();
  expect(await screen.findByRole('button', { name: 'Try again' })).toBeTruthy();
  expect(screen.queryByText('No open complaints')).toBeNull();
});

it('history is one labelled tap away', () => {
  renderHub();
  fireEvent.press(screen.getByRole('button', { name: 'Complaint history' }));
  expect(router.push).toHaveBeenCalledWith('/complaints/history');
});
