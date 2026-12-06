/**
 * One notice, opened from the board.
 *
 * What would make these fail: a pinned notice marked only by colour; the
 * notice waiting on a second load when the board already has it; a removed
 * notice shown as a load failure, or a load failure as "not found"; no way
 * back to the board from a notice that is gone.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Alert } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastHost } from '@marzi/ui-native';

jest.unmock('@tanstack/react-query');
const mockReplace = jest.fn();
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: (...a: unknown[]) => mockReplace(...a) },
  useSegments: () => [],
  useFocusEffect: () => {},
  useLocalSearchParams: () => ({ id: 'n1' }),
}));
const mockGet = jest.fn();
jest.mock('../src/lib/api', () => ({
  api: { get: (...args: unknown[]) => mockGet(...args) },
}));

import NoticeDetailScreen from '../app/notices/[id]';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

const NOTICE = {
  id: 'n1',
  title: 'Water supply off on Sunday',
  body: 'The tank is being cleaned from 10 am to 2 pm.',
  category: 'Maintenance',
  isPinned: true,
  publishedAt: '2026-12-05T04:30:00.000Z',
  createdAt: '2026-12-05T04:30:00.000Z',
  createdBy: { name: 'Asha Rao' },
};

function renderNotice(seed?: (client: QueryClient) => void) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  seed?.(client);
  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={metrics}>
        <DesignSystemRoot fontsReady>
          <ToastHost>
            <NoticeDetailScreen />
          </ToastHost>
        </DesignSystemRoot>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
}

function notFound() {
  return Object.assign(new Error('Notice not found'), { status: 404 });
}

let alertSpy: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks();
  alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  jest.useFakeTimers({
    now: new Date('2026-12-07T06:00:00.000Z'),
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
afterEach(() => {
  jest.useRealTimers();
  expect(alertSpy).not.toHaveBeenCalled();
  alertSpy.mockRestore();
});

it('shows who posted it, when, and that it is pinned — in words', async () => {
  mockGet.mockResolvedValue(NOTICE);
  renderNotice();

  expect(await screen.findByText('Water supply off on Sunday')).toBeTruthy();
  expect(screen.getByText('The tank is being cleaned from 10 am to 2 pm.')).toBeTruthy();
  expect(screen.getByText('Posted by Asha Rao · Sat, 5 Dec, 10:00 am')).toBeTruthy();
  expect(screen.getByText('Pinned')).toBeTruthy();
  expect(mockGet).toHaveBeenCalledWith('/notices/n1');
});

it('opens at once with what the board already has', async () => {
  mockGet.mockReturnValue(new Promise(() => {}));
  renderNotice((c) => c.setQueryData(['notices'], [NOTICE]));

  expect(await screen.findByText('The tank is being cleaned from 10 am to 2 pm.')).toBeTruthy();
});

it('says a removed notice is gone, and leads back to the board', async () => {
  mockGet.mockRejectedValue(notFound());
  renderNotice();

  expect(await screen.findByText('This notice is no longer up')).toBeTruthy();
  fireEvent.press(screen.getByRole('button', { name: 'See all notices' }));
  expect(mockReplace).toHaveBeenCalledWith('/(tabs)/notices');
});

it('offers a retry when it did not load', async () => {
  mockGet.mockRejectedValueOnce(new Error('Could not reach the server.'));
  mockGet.mockResolvedValueOnce(NOTICE);
  renderNotice();

  fireEvent.press(await screen.findByRole('button', { name: 'Try again' }));
  expect(await screen.findByText('Water supply off on Sunday')).toBeTruthy();
  expect(screen.queryByText('This notice is no longer up')).toBeNull();
});
