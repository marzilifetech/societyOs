/**
 * Staff → Gate log (BRD §3.1.1): who is inside now, who came today, and who
 * is expected, with Check out for the ones inside.
 *
 * What would make these fail: a tab asking the server for the wrong view;
 * Check out acting on the first tap, not reaching the server, or leaving the
 * row behind; a failed check-out losing the row or failing in silence; a
 * screen with no loading, empty or retry state; a button a screen reader
 * cannot tell apart from the next one.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastHost } from '@marzi/ui-native';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'en' } }),
  initReactI18next: { type: '3rdParty', init: jest.fn() },
}));
jest.mock('nativewind', () => ({ useColorScheme: () => ({ colorScheme: 'light' }) }));

const mockPatch = jest.fn();
jest.mock('../src/lib/api', () => ({
  api: { patch: (...args: unknown[]) => mockPatch(...args) },
}));
const mockList = jest.fn();
jest.mock('../src/lib/unwrapped-get', () => ({
  getUnwrappedArray: (...args: unknown[]) => mockList(...args),
}));

import GateLogScreen from '../app/visitors/log';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

function renderLog() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={metrics}>
        <DesignSystemRoot fontsReady>
          <ToastHost>
            <GateLogScreen />
          </ToastHost>
        </DesignSystemRoot>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
}

const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString();

const RAVI = {
  id: 'v1',
  name: 'Ravi Verma',
  type: 'GUEST',
  status: 'CHECKED_IN',
  checkedInAt: minutesAgo(95),
  resident: { user: { name: 'Asha Rao' }, flat: { block: 'A', number: '101' } },
};
const SURESH = {
  id: 'v2',
  name: 'Suresh',
  type: 'DELIVERY',
  status: 'CHECKED_IN',
  checkedInAt: minutesAgo(5),
  resident: { name: 'Kiran Shah', unit: { tower: 'B', flatNumber: '202' } },
};

beforeEach(() => {
  jest.clearAllMocks();
  mockList.mockResolvedValue([RAVI, SURESH]);
  mockPatch.mockResolvedValue({});
});

describe('states', () => {
  it('loading shows placeholders, not an empty message', () => {
    mockList.mockReturnValue(new Promise(() => {}));
    renderLog();
    expect(screen.getByTestId('gate-log-loading')).toBeTruthy();
    expect(screen.queryByText('Nobody inside right now')).toBeNull();
  });

  it('empty: "Nobody inside right now"', async () => {
    mockList.mockResolvedValue([]);
    renderLog();
    expect(await screen.findByText('Nobody inside right now')).toBeTruthy();
  });

  it('error: says so, and Try again asks again', async () => {
    mockList.mockRejectedValueOnce(new Error('Network Error'));
    renderLog();
    expect(await screen.findByText('Could not load the gate log.')).toBeTruthy();
    mockList.mockResolvedValue([RAVI]);
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: /try again/i }));
    });
    expect(await screen.findByText('Ravi Verma')).toBeTruthy();
  });

  it('data: name, flat, kind and how long they have been inside', async () => {
    renderLog();
    expect(await screen.findByText('Ravi Verma')).toBeTruthy();
    expect(screen.getByText('Flat A-101 · Asha Rao')).toBeTruthy();
    expect(screen.getByText('Guest')).toBeTruthy();
    expect(screen.getByText('Inside 1 h 35 min')).toBeTruthy();
    expect(screen.getByText('Delivery')).toBeTruthy();
    expect(screen.getByText('Flat B-202 · Kiran Shah')).toBeTruthy();
  });
});

it('a cab, service or daily-help entry shows its kind, not "Guest"', async () => {
  mockList.mockResolvedValue([
    { ...RAVI, id: 'c1', name: 'Cab driver', purpose: 'Cab · Uber' },
    { ...RAVI, id: 's1', name: 'Plumber', purpose: 'Service' },
    { ...RAVI, id: 'd1', name: 'Lakshmi', purpose: 'Daily help · Cook' },
  ]);
  renderLog();
  await screen.findByText('Cab driver');
  expect(screen.getByText('Cab')).toBeTruthy();
  expect(screen.getByText('Service')).toBeTruthy();
  expect(screen.getByText('Daily help')).toBeTruthy();
  expect(screen.queryByText('Guest')).toBeNull();
});

describe('tabs', () => {
  it('opens on Inside now and switching tabs requests the right view', async () => {
    renderLog();
    await screen.findByText('Ravi Verma');
    expect(mockList).toHaveBeenLastCalledWith('/staff/visitors?view=inside');

    mockList.mockResolvedValue([]);
    await act(async () => {
      fireEvent.press(screen.getByRole('tab', { name: 'Today' }));
    });
    await waitFor(() => expect(mockList).toHaveBeenLastCalledWith('/staff/visitors?view=today'));
    expect(await screen.findByText('No visitors yet today')).toBeTruthy();

    await act(async () => {
      fireEvent.press(screen.getByRole('tab', { name: 'Expected' }));
    });
    await waitFor(() => expect(mockList).toHaveBeenLastCalledWith('/staff/visitors?view=expected'));
    expect(await screen.findByText('Nobody expected today')).toBeTruthy();
  });

  it('only Inside now offers Check out', async () => {
    mockList.mockImplementation(async (path: string) =>
      path.endsWith('today') ? [{ ...RAVI, status: 'CHECKED_OUT' }] : [RAVI],
    );
    renderLog();
    await screen.findByRole('button', { name: 'Check out Ravi Verma' });
    await act(async () => {
      fireEvent.press(screen.getByRole('tab', { name: 'Today' }));
    });
    await waitFor(() => expect(mockList).toHaveBeenLastCalledWith('/staff/visitors?view=today'));
    await screen.findByText('Ravi Verma');
    expect(screen.queryByRole('button', { name: 'Check out Ravi Verma' })).toBeNull();
  });
});

describe('check out', () => {
  it('has the accessibility label "Check out <name>"', async () => {
    renderLog();
    expect(await screen.findByRole('button', { name: 'Check out Ravi Verma' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Check out Suresh' })).toBeTruthy();
  });

  it('confirms first, then calls PATCH and removes the row', async () => {
    renderLog();
    fireEvent.press(await screen.findByRole('button', { name: 'Check out Ravi Verma' }));
    expect(mockPatch).not.toHaveBeenCalled();

    const dialog = screen.getByTestId('checkout-dialog');
    mockList.mockResolvedValue([SURESH]);
    await act(async () => {
      fireEvent.press(within(dialog).getByRole('button', { name: 'Check out' }));
    });
    expect(mockPatch).toHaveBeenCalledWith('/visitors/v1/check-out', {});
    await waitFor(() => expect(screen.queryByText('Ravi Verma')).toBeNull());
    expect(await screen.findByText('Ravi Verma checked out')).toBeTruthy();
  });

  it('Cancel leaves everything as it was', async () => {
    renderLog();
    fireEvent.press(await screen.findByRole('button', { name: 'Check out Ravi Verma' }));
    fireEvent.press(
      within(screen.getByTestId('checkout-dialog')).getByRole('button', { name: /cancel/i }),
    );
    expect(mockPatch).not.toHaveBeenCalled();
    expect(screen.getByText('Ravi Verma')).toBeTruthy();
  });

  it('a failed check-out keeps the row and says so', async () => {
    mockPatch.mockRejectedValueOnce(new Error('Network Error'));
    renderLog();
    fireEvent.press(await screen.findByRole('button', { name: 'Check out Ravi Verma' }));
    await act(async () => {
      fireEvent.press(
        within(screen.getByTestId('checkout-dialog')).getByRole('button', { name: 'Check out' }),
      );
    });
    expect(await screen.findByText(/Could not check out Ravi Verma/)).toBeTruthy();
    expect(screen.getByText('Ravi Verma')).toBeTruthy();
  });
});
