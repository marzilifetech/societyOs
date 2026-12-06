/**
 * The first screen a new resident sees: the society list.
 *
 * What would make these fail: a list that failed to load shown as "No
 * societies available yet" — on a first launch offline, that tells a
 * resident their society is not on Marzi — with no way to try again; a
 * count before the list is known; a search that misses a city; a chosen
 * society not carried to the phone step.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

jest.unmock('@tanstack/react-query');
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  router: { push: (...a: unknown[]) => mockPush(...a), back: jest.fn(), replace: jest.fn() },
  useSegments: () => [],
  useLocalSearchParams: () => ({}),
}));
const mockGet = jest.fn();
jest.mock('../src/lib/api', () => ({ api: { get: (...a: unknown[]) => mockGet(...a) } }));

import SocietySelectScreen from '../app/(auth)/society-select';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

const SOCIETIES = [
  { id: 's1', name: 'Brigade Parkside', city: 'Bengaluru' },
  { id: 's2', name: 'Primus Reflection', city: 'Pune' },
];

function renderScreen() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={METRICS}>
        <SocietySelectScreen />
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockGet.mockResolvedValue(SOCIETIES);
});

it('shows card-shaped rows while the list loads, and no count yet', async () => {
  mockGet.mockReturnValue(new Promise(() => {}));
  renderScreen();
  await act(async () => {});

  const loading = screen.getByTestId('societies-loading');
  expect(loading.props.accessibilityLabel).toBe('Loading societies');
  expect(
    screen.getAllByTestId('skeleton', { includeHiddenElements: true }).length,
  ).toBeGreaterThanOrEqual(4);
  expect(screen.queryByText(/societies$/)).toBeNull();
});

it('lists the societies and carries the one chosen to the phone step', async () => {
  renderScreen();

  fireEvent.press(await screen.findByRole('button', { name: 'Brigade Parkside, Bengaluru' }));
  expect(screen.getByText('2 societies')).toBeTruthy();
  expect(screen.queryByTestId('societies-loading')).toBeNull();
  expect(mockPush).toHaveBeenCalledWith({
    pathname: '/(auth)/phone-entry',
    params: { societyId: 's1', societyName: 'Brigade Parkside' },
  });
});

it('finds a society by its city, and says when nothing matches', async () => {
  renderScreen();
  await screen.findByText('Brigade Parkside');

  fireEvent.changeText(screen.getByLabelText('Search societies'), 'pune');
  expect(screen.getByText('Primus Reflection')).toBeTruthy();
  expect(screen.queryByText('Brigade Parkside')).toBeNull();
  expect(screen.getByText('1 society')).toBeTruthy();

  fireEvent.changeText(screen.getByLabelText('Search societies'), 'Mysuru');
  expect(screen.getByText('No societies match “Mysuru”')).toBeTruthy();
});

it('a list that could not load says so, not that there are no societies, and tries again', async () => {
  mockGet.mockRejectedValueOnce(new Error('Network request failed'));
  renderScreen();

  expect(
    await screen.findByText('The society list could not be loaded. Please check your connection.'),
  ).toBeTruthy();
  expect(screen.queryByText('No societies available yet')).toBeNull();

  fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByText('Brigade Parkside')).toBeTruthy();
});

it('says so when there are no societies yet', async () => {
  mockGet.mockResolvedValue([]);
  renderScreen();

  expect(await screen.findByText('No societies available yet')).toBeTruthy();
});
