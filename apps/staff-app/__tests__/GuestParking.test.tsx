/**
 * Staff → Guest parking (BRD §3.1.1): which visitor cars are inside, logging
 * one in, letting one out.
 *
 * What would make these fail: the plate sent as typed ("ka 01 cd 9999"), so
 * the server's already-parked check misses; a too-short plate sent; the
 * server's refusal lost, or the typed plate wiped with it; a car let out on
 * one tap, or left on the list after it left; free bays not shown.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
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

import GuestParkingScreen from '../app/parking';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

function renderParking() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={metrics}>
        <DesignSystemRoot fontsReady>
          <ToastHost>
            <GuestParkingScreen />
          </ToastHost>
        </DesignSystemRoot>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
}

const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString();

const SWIFT = {
  id: 'g1',
  vehiclePlate: 'KA01AB1234',
  visitorName: 'Ravi Verma',
  flatLabel: 'A-302',
  slot: { id: 's1', slotNumber: 'V-03' },
  entryAt: minutesAgo(80),
  isParked: true,
};
const CITY = {
  ...SWIFT,
  id: 'g2',
  vehiclePlate: 'MH12DE1433',
  visitorName: null,
  flatLabel: null,
  slot: null,
};

let cars: unknown[];
beforeEach(() => {
  jest.clearAllMocks();
  cars = [SWIFT, CITY];
  mockGet.mockImplementation(async (url: string) => {
    if (url === '/parking/admin/guest?active=true') return cars;
    if (url === '/parking/availability') {
      return { total: 10, occupied: 7, available: 3, guestsOnSite: 2 };
    }
    throw new Error(`unexpected ${url}`);
  });
  mockPatch.mockResolvedValue({});
  mockPost.mockResolvedValue({ id: 'g9' });
});

describe('states', () => {
  it('loading shows placeholders, not an empty message', () => {
    mockGet.mockReturnValue(new Promise(() => {}));
    renderParking();
    expect(screen.getByTestId('parking-loading')).toBeTruthy();
    expect(screen.queryByText('No guest cars inside')).toBeNull();
  });

  it('empty: "No guest cars inside"', async () => {
    cars = [];
    renderParking();
    expect(await screen.findByText('No guest cars inside')).toBeTruthy();
  });

  it('error: says so, and Try again asks again', async () => {
    mockGet.mockRejectedValueOnce(new Error('Network Error'));
    renderParking();
    expect(await screen.findByText('Could not load guest parking.')).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: /try again/i }));
    });
    expect(await screen.findByText('KA01AB1234')).toBeTruthy();
  });

  it('data: plate, who and which flat, the bay, how long; and the free bays', async () => {
    renderParking();
    expect(await screen.findByText('KA01AB1234')).toBeTruthy();
    expect(screen.getByText('Ravi Verma · Flat A-302')).toBeTruthy();
    expect(screen.getByText('Bay V-03 · Parked 1 h 20 min')).toBeTruthy();
    expect(screen.getByText('MH12DE1433')).toBeTruthy();
    expect(screen.getByText('No bay · Parked 1 h 20 min')).toBeTruthy();
    expect(await screen.findByText('3 of 10 visitor bays free')).toBeTruthy();
  });
});

describe('logging a car in', () => {
  async function openSheet() {
    renderParking();
    await screen.findByText('KA01AB1234');
    fireEvent.press(screen.getByRole('button', { name: 'Log a car' }));
    return screen.getByTestId('log-car-sheet');
  }

  it('sends the plate as one string, with the visitor and flat', async () => {
    const sheet = await openSheet();
    fireEvent.changeText(within(sheet).getByLabelText('Vehicle number'), 'ka 01 cd 9999');
    fireEvent.changeText(within(sheet).getByLabelText('Visitor name (optional)'), ' Meena ');
    fireEvent.changeText(within(sheet).getByLabelText('Flat (optional)'), 'a-302');
    cars = [SWIFT, CITY, { ...SWIFT, id: 'g9', vehiclePlate: 'KA01CD9999' }];
    await act(async () => {
      fireEvent.press(within(sheet).getByRole('button', { name: 'Log car in' }));
    });
    expect(mockPost).toHaveBeenCalledWith('/parking/admin/guest', {
      vehiclePlate: 'KA01CD9999',
      visitorName: 'Meena',
      flatLabel: 'A-302',
    });
    expect(await screen.findByText('KA01CD9999 logged in')).toBeTruthy();
    await waitFor(() => expect(screen.queryByTestId('log-car-sheet')).toBeNull());
  });

  it('waits for a plate of at least four letters and numbers', async () => {
    const sheet = await openSheet();
    expect(within(sheet).getByRole('button', { name: 'Log car in' })).toBeDisabled();
    fireEvent.changeText(within(sheet).getByLabelText('Vehicle number'), 'KA 0');
    expect(within(sheet).getByRole('button', { name: 'Log car in' })).toBeDisabled();
    expect(mockPost).not.toHaveBeenCalled();
  });

  it('a car already inside: the server’s reason shows, and the plate stays typed', async () => {
    mockPost.mockRejectedValueOnce(
      Object.assign(new Error('KA01CD9999 is already logged in and has not exited yet'), {
        status: 409,
      }),
    );
    const sheet = await openSheet();
    fireEvent.changeText(within(sheet).getByLabelText('Vehicle number'), 'KA01CD9999');
    await act(async () => {
      fireEvent.press(within(sheet).getByRole('button', { name: 'Log car in' }));
    });
    expect(
      await screen.findByText('KA01CD9999 is already logged in and has not exited yet'),
    ).toBeTruthy();
    expect(screen.getByLabelText('Vehicle number').props.value).toBe('KA01CD9999');
  });
});

describe('letting a car out', () => {
  it('confirms first, calls the exit route, and the car leaves the list', async () => {
    renderParking();
    fireEvent.press(await screen.findByRole('button', { name: 'Mark KA01AB1234 as exited' }));
    expect(mockPatch).not.toHaveBeenCalled();
    cars = [CITY];
    await act(async () => {
      fireEvent.press(
        within(screen.getByTestId('exit-dialog')).getByRole('button', { name: 'Exited' }),
      );
    });
    expect(mockPatch).toHaveBeenCalledWith('/parking/admin/guest/g1/exit', {});
    await waitFor(() => expect(screen.queryByText('KA01AB1234')).toBeNull());
  });

  it('a failed exit keeps the car and says why', async () => {
    mockPatch.mockRejectedValueOnce(new Error('Network Error'));
    renderParking();
    fireEvent.press(await screen.findByRole('button', { name: 'Mark KA01AB1234 as exited' }));
    await act(async () => {
      fireEvent.press(
        within(screen.getByTestId('exit-dialog')).getByRole('button', { name: 'Exited' }),
      );
    });
    expect(
      await screen.findByText(/Could not mark KA01AB1234 as exited\. Network Error/),
    ).toBeTruthy();
    expect(screen.getByText('KA01AB1234')).toBeTruthy();
  });
});
