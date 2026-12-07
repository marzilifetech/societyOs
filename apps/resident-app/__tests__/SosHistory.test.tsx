/**
 * SOS history: every alert the resident has sent, open ones first, each in
 * words. An alert still open can be closed from here — the SOS screen forgets
 * an alert once it is left, so this was the only way back to it.
 *
 * What would make these fail: an acknowledged alert shown as "Active" (the
 * old screen merged the two); a response time shown as "00 min 45 sec"; an
 * open alert with no way to close it, or closed without asking; a failure
 * shown as an empty list or an alert; a way to SOS that stacks a second SOS
 * screen.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { Alert } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastHost } from '@marzi/ui-native';

jest.unmock('@tanstack/react-query');
const mockRouter = {
  push: jest.fn(),
  back: jest.fn(),
  replace: jest.fn(),
  dismissTo: jest.fn(),
  canGoBack: jest.fn(() => true),
};
jest.mock('expo-router', () => ({
  get router() {
    return mockRouter;
  },
  useSegments: () => [],
  useFocusEffect: () => {},
  useLocalSearchParams: () => ({}),
}));
const mockGet = jest.fn();
const mockPatch = jest.fn();
jest.mock('../src/lib/api', () => ({
  api: {
    get: (...a: unknown[]) => mockGet(...a),
    patch: (...a: unknown[]) => mockPatch(...a),
  },
}));

import SosHistoryScreen from '../app/medical/sos-history';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';
import { sosDetail, sosStatus, type SosHistoryItem } from '../src/components/sos/history';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

const ALERTS: SosHistoryItem[] = [
  {
    id: 'a1',
    status: 'ACKNOWLEDGED',
    note: null,
    createdAt: '2026-12-07T06:50:00.000Z',
    durationSec: 45,
  },
  {
    id: 'a2',
    status: 'RESOLVED',
    note: null,
    createdAt: '2026-11-20T15:30:00.000Z',
    durationSec: 720,
  },
  {
    id: 'a3',
    status: 'FALSE_ALARM',
    note: 'Pressed by mistake',
    createdAt: '2026-11-02T04:00:00.000Z',
    durationSec: null,
  },
];

let list: SosHistoryItem[] | Error;

function renderScreen() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={metrics}>
        <DesignSystemRoot fontsReady>
          <ToastHost>
            <SosHistoryScreen />
          </ToastHost>
        </DesignSystemRoot>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
}

const closeButton = () => screen.findByRole('button', { name: /^I’m safe, close the alert sent / });

let alertSpy: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks();
  mockRouter.canGoBack.mockReturnValue(true);
  alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  jest.useFakeTimers({
    now: new Date('2026-12-07T07:00:00.000Z'),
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
  list = ALERTS;
  mockGet.mockImplementation(async (path: string) => {
    if (path !== '/sos/history') throw new Error(`unexpected ${path}`);
    if (list instanceof Error) throw list;
    return list;
  });
  mockPatch.mockResolvedValue({});
});
afterEach(() => {
  jest.useRealTimers();
  expect(alertSpy).not.toHaveBeenCalled();
  alertSpy.mockRestore();
});

it('lists open alerts first, each status in words', async () => {
  renderScreen();

  const open = await screen.findByTestId('sos-open');
  expect(within(open).getByText('Help on the way')).toBeTruthy();
  expect(within(open).getByText('Answered in 45 sec')).toBeTruthy();
  expect(within(open).getByText(/^Today/)).toBeTruthy();

  const earlier = screen.getByTestId('sos-earlier');
  expect(within(earlier).getByText('Resolved')).toBeTruthy();
  expect(within(earlier).getByText('Closed after 12 min')).toBeTruthy();
  expect(within(earlier).getByText('Cancelled')).toBeTruthy();
  expect(within(earlier).getByText('Pressed by mistake')).toBeTruthy();
  expect(screen.queryByText(/ACKNOWLEDGED|FALSE_ALARM|00 min/)).toBeNull();
});

it('closes an open alert, after asking', async () => {
  renderScreen();

  fireEvent.press(await closeButton());
  expect(mockPatch).not.toHaveBeenCalled();
  const dialog = screen.getByTestId('close-sos-dialog');
  fireEvent.press(within(dialog).getByRole('button', { name: 'Close alert' }));

  expect(await screen.findByText('Alert closed. Security can see you are safe.')).toBeTruthy();
  expect(mockPatch).toHaveBeenCalledWith('/sos/a1/resolve', {});
  await waitFor(() => expect(mockGet).toHaveBeenCalledTimes(2));
});

it('keeps it open when the resident changes their mind', async () => {
  renderScreen();

  fireEvent.press(await closeButton());
  const dialog = screen.getByTestId('close-sos-dialog');
  fireEvent.press(within(dialog).getByRole('button', { name: 'Keep it open' }));

  expect(mockPatch).not.toHaveBeenCalled();
});

it('says when an alert could not be closed', async () => {
  mockPatch.mockRejectedValue(new Error('Alert not found'));
  renderScreen();

  fireEvent.press(await closeButton());
  fireEvent.press(
    within(screen.getByTestId('close-sos-dialog')).getByRole('button', { name: 'Close alert' }),
  );

  expect(await screen.findByText('Not closed. Alert not found.')).toBeTruthy();
});

it('with no alerts, says so plainly', async () => {
  list = [];
  renderScreen();

  expect(await screen.findByText('No alerts sent')).toBeTruthy();
  expect(screen.getByText('If you ever send an SOS, it will be listed here.')).toBeTruthy();
});

it('a failed load is said, never shown as no alerts, and can be tried again', async () => {
  list = new Error('Server error');
  renderScreen();

  expect(await screen.findByText('Your SOS history could not be loaded.')).toBeTruthy();
  expect(screen.queryByText('No alerts sent')).toBeNull();

  list = ALERTS;
  fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByText('Help on the way')).toBeTruthy();
});

it('goes back to the SOS screen without stacking another', async () => {
  renderScreen();

  fireEvent.press(await screen.findByRole('button', { name: 'Go to SOS' }));
  expect(mockRouter.dismissTo).toHaveBeenCalledWith('/medical/sos');
  expect(mockRouter.push).not.toHaveBeenCalled();
});

describe('helpers', () => {
  it('names a status it does not know without showing the code', () => {
    expect(sosStatus('SOMETHING_NEW')).toEqual({ tone: 'neutral', label: 'Status unknown' });
    expect(sosStatus('ACTIVE')).toEqual({ tone: 'danger', label: 'Waiting for a response' });
  });

  it('gives no time for an alert nobody answered', () => {
    expect(sosDetail({ ...ALERTS[0], status: 'ACTIVE', durationSec: null })).toBeNull();
    expect(sosDetail({ ...ALERTS[2], durationSec: 30 })).toBeNull();
  });
});
