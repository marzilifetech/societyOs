/**
 * Staff → Patrol rounds (BRD §3.1.2): start a round, see it running, close
 * it with notes; the last 30 days below. Saved on the server, so a round
 * survives the app closing.
 *
 * What would make these fail: rounds kept only on the phone again; an open
 * round on the server not shown after a reload; the notes not sent; a
 * second round allowed or its refusal unexplained; a failure that wipes the
 * notes; a list with no loading, empty or error state.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastHost } from '@marzi/ui-native';

jest.mock('nativewind', () => ({ useColorScheme: () => ({ colorScheme: 'light' }) }));

const mockGet = jest.fn();
const mockPatch = jest.fn();
const mockPost = jest.fn();
jest.mock('../src/lib/api', () => ({
  api: {
    get: (...args: unknown[]) => mockGet(...args),
    patch: (...args: unknown[]) => mockPatch(...args),
    post: (...args: unknown[]) => mockPost(...args),
  },
}));

import RoundsScreen from '../app/rounds';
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
            <RoundsScreen />
          </ToastHost>
        </DesignSystemRoot>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
}

const secondsAgo = (s: number) => new Date(Date.now() - s * 1000).toISOString();
// ApiClient hands over the body already out of its { data, meta, error } envelope.
const rounds = (items: object[]) => Promise.resolve({ items });

const DONE = {
  id: 'r-done',
  status: 'COMPLETED',
  startedAt: '2026-12-14T15:35:00Z',
  completedAt: '2026-12-14T16:00:00Z',
  durationMin: 25,
  notes: 'B block gate found open, locked it',
};
const openRound = (agoSeconds = 0) => ({
  id: 'r-open',
  status: 'IN_PROGRESS',
  startedAt: secondsAgo(agoSeconds),
  completedAt: null,
  durationMin: null,
  notes: null,
});

beforeEach(() => {
  mockGet.mockReset();
  mockPatch.mockReset();
  mockPost.mockReset();
});

it('shows a skeleton while loading', () => {
  mockGet.mockReturnValue(new Promise(() => {}));
  renderScreen();
  expect(screen.getByTestId('rounds-loading')).toBeTruthy();
  expect(mockGet).toHaveBeenCalledWith('/staff/rounds');
});

it('offers Try again when the list fails, and reloads', async () => {
  mockGet.mockRejectedValueOnce(new Error('offline')).mockReturnValueOnce(rounds([]));
  renderScreen();
  expect(await screen.findByText('Could not load your rounds.')).toBeTruthy();
  fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByText('No rounds yet')).toBeTruthy();
});

it('with no rounds, says so and offers Start round', async () => {
  mockGet.mockReturnValue(rounds([]));
  renderScreen();
  expect(await screen.findByText('No rounds yet')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Start round' })).toBeEnabled();
});

it('lists finished rounds with when, how long and the notes', async () => {
  mockGet.mockReturnValue(rounds([DONE]));
  renderScreen();
  expect(await screen.findByText('Mon 14 Dec · 9:05 pm')).toBeTruthy();
  expect(screen.getByText('Took 25 min')).toBeTruthy();
  expect(screen.getByText('B block gate found open, locked it')).toBeTruthy();
});

it('Start saves a round on the server and shows its clock', async () => {
  mockGet.mockReturnValue(rounds([]));
  mockPost.mockResolvedValue(openRound(0));
  renderScreen();
  fireEvent.press(await screen.findByRole('button', { name: 'Start round' }));
  await waitFor(() => expect(mockPost).toHaveBeenCalledWith('/security/rounds/start', {}));
  expect(await screen.findByText('Round in progress')).toBeTruthy();
  expect(screen.getByText(/^0:0\d$/)).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Start round' })).toBeNull();
});

it('shows a round still open on the server after a reload, with its running clock', async () => {
  mockGet.mockReturnValue(rounds([openRound(12 * 60 + 5), DONE]));
  renderScreen();
  expect(await screen.findByText('Round in progress')).toBeTruthy();
  expect(screen.getByText(/^12:0[5-7]$/)).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Start round' })).toBeNull();
});

it('Complete sends the notes and the round joins the history', async () => {
  mockGet.mockReturnValue(rounds([openRound(12 * 60)]));
  mockPatch.mockResolvedValue({
    ...openRound(12 * 60),
    status: 'COMPLETED',
    durationMin: 12,
    notes: 'All clear',
  });
  renderScreen();
  fireEvent.changeText(await screen.findByLabelText('Notes (optional)'), '  All clear  ');
  fireEvent.press(screen.getByRole('button', { name: 'Complete round' }));
  await waitFor(() =>
    expect(mockPatch).toHaveBeenCalledWith('/security/rounds/r-open/complete', {
      notes: 'All clear',
    }),
  );
  expect(await screen.findByText('Round completed')).toBeTruthy();
  expect(await screen.findByText('Took 12 min')).toBeTruthy();
  expect(screen.queryByText('Round in progress')).toBeNull();
  expect(screen.getByRole('button', { name: 'Start round' })).toBeTruthy();
});

it('Complete with no notes sends an empty body', async () => {
  mockGet.mockReturnValue(rounds([openRound(60)]));
  mockPatch.mockResolvedValue({ ...openRound(60), status: 'COMPLETED', durationMin: 1 });
  renderScreen();
  fireEvent.press(await screen.findByRole('button', { name: 'Complete round' }));
  await waitFor(() =>
    expect(mockPatch).toHaveBeenCalledWith('/security/rounds/r-open/complete', {}),
  );
});

it('explains a refused second round and reloads to show the open one', async () => {
  mockGet.mockReturnValueOnce(rounds([])).mockReturnValue(rounds([openRound(300)]));
  mockPost.mockRejectedValue(
    Object.assign(new Error('You already have a round in progress. Complete it first.'), {
      status: 409,
    }),
  );
  renderScreen();
  fireEvent.press(await screen.findByRole('button', { name: 'Start round' }));
  expect(await screen.findByText('You already have a round in progress')).toBeTruthy();
  expect(await screen.findByText('Round in progress')).toBeTruthy();
  expect(mockGet).toHaveBeenCalledTimes(2);
});

it('keeps the notes when Complete fails', async () => {
  mockGet.mockReturnValue(rounds([openRound(60)]));
  mockPatch.mockRejectedValue(new Error('Network down'));
  renderScreen();
  fireEvent.changeText(await screen.findByLabelText('Notes (optional)'), 'Lift lobby light out');
  fireEvent.press(screen.getByRole('button', { name: 'Complete round' }));
  expect(await screen.findByText('Round not completed')).toBeTruthy();
  expect(screen.getByText('Network down')).toBeTruthy();
  expect(screen.getByLabelText('Notes (optional)').props.value).toBe('Lift lobby light out');
  expect(screen.getByText('Round in progress')).toBeTruthy();
});
