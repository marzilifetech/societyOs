/**
 * Neighbours' birthdays in the next two weeks.
 *
 * What would make these fail: groups named "This Week" and "Next Week" that
 * are really days 1–7 and 8–14; a birthday further out than two weeks shown;
 * a row a screen reader reads as initials; an empty page with no words.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

jest.unmock('@tanstack/react-query');
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  useSegments: () => [],
  useFocusEffect: () => {},
}));
const mockGet = jest.fn();
jest.mock('../src/lib/api', () => ({
  api: { get: (...args: unknown[]) => mockGet(...args) },
}));

import BirthdaysScreen from '../app/notices/birthdays';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

function renderBirthdays() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={metrics}>
        <DesignSystemRoot fontsReady>
          <BirthdaysScreen />
        </DesignSystemRoot>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  // Monday 7 December 2026, mid-morning.
  jest.useFakeTimers({
    now: new Date(2026, 11, 7, 10, 0),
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
});
afterEach(() => jest.useRealTimers());

it('groups the next two weeks by how soon, and names each neighbour and flat', async () => {
  mockGet.mockResolvedValue([
    { id: 'b1', name: 'Asha Rao', flat: 'A-101', date: '1950-12-07' },
    { id: 'b2', name: 'Vikram Shah', flat: 'B-204', date: '1948-12-10' },
    { id: 'b3', name: 'Lata Iyer', flat: 'C-12', date: '1955-12-18' },
    { id: 'b4', name: 'Far Away', flat: 'D-1', date: '1952-02-01' },
  ]);
  renderBirthdays();

  const today = await screen.findByTestId('birthdays-today');
  expect(within(today).getByText('Today')).toBeTruthy();
  expect(within(today).getByLabelText('Asha Rao, Today, flat A-101')).toBeTruthy();

  const week = screen.getByTestId('birthdays-next-7-days');
  expect(within(week).getByText('In the next 7 days')).toBeTruthy();
  expect(within(week).getByLabelText('Vikram Shah, 10 Dec, flat B-204')).toBeTruthy();

  const after = screen.getByTestId('birthdays-week-after');
  expect(within(after).getByText('The week after')).toBeTruthy();
  expect(within(after).getByLabelText('Lata Iyer, 18 Dec, flat C-12')).toBeTruthy();

  expect(screen.queryByText('Far Away')).toBeNull();
});

it('says so when no one has a birthday soon', async () => {
  mockGet.mockResolvedValue([{ id: 'b4', name: 'Far Away', flat: 'D-1', date: '1952-02-01' }]);
  renderBirthdays();

  expect(await screen.findByText('No birthdays in the next two weeks')).toBeTruthy();
});

it('offers a retry when they did not load', async () => {
  mockGet.mockRejectedValueOnce(new Error('Could not reach the server.'));
  mockGet.mockResolvedValueOnce([
    { id: 'b1', name: 'Asha Rao', flat: 'A-101', date: '1950-12-07' },
  ]);
  renderBirthdays();

  fireEvent.press(await screen.findByRole('button', { name: 'Try again' }));
  expect(await screen.findByLabelText('Asha Rao, Today, flat A-101')).toBeTruthy();
});
