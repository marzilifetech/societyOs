/**
 * Your parking slot, and telling the gate about a guest's car.
 *
 * What would make these fail: your own slot marked "Available" (occupancy
 * is only tracked for visitor slots, so it always said so); a guest's car
 * shown as "EXPECTED"; a plate saved untidy; a notes field the server
 * throws away; guest history failing silently into "none"; an alert.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { Alert } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastHost } from '@marzi/ui-native';

jest.unmock('@tanstack/react-query');
const mockPush = jest.fn();
const mockBack = jest.fn();
jest.mock('expo-router', () => ({
  router: {
    push: (...a: unknown[]) => mockPush(...a),
    back: (...a: unknown[]) => mockBack(...a),
    replace: jest.fn(),
    canGoBack: () => true,
  },
  useSegments: () => [],
  useFocusEffect: () => {},
}));
const mockGet = jest.fn();
const mockPost = jest.fn();
jest.mock('../src/lib/api', () => ({
  api: {
    get: (...args: unknown[]) => mockGet(...args),
    post: (...args: unknown[]) => mockPost(...args),
  },
}));

import ParkingScreen from '../app/parking';
import GuestParkingScreen from '../app/parking/guest';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

let slots: unknown[];
let guests: unknown[];
let guestsFail: boolean;

function renderScreen(Screen: () => React.JSX.Element) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={metrics}>
        <DesignSystemRoot fontsReady>
          <ToastHost>
            <Screen />
          </ToastHost>
        </DesignSystemRoot>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
}

let alertSpy: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks();
  alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  guestsFail = false;
  slots = [{ id: 's1', slotNumber: 'B-12', type: 'OWNED', isOccupied: false }];
  guests = [
    {
      id: 'v1',
      vehiclePlate: 'MH 12 AB 3456',
      visitorName: 'Ravi Kumar',
      status: 'EXPECTED',
      createdAt: '2026-12-06T05:30:00.000Z',
    },
    {
      id: 'v2',
      vehiclePlate: 'KA 01 CD 7890',
      visitorName: 'Guest',
      status: 'CHECKED_IN',
      createdAt: '2026-12-05T05:30:00.000Z',
    },
  ];
  mockGet.mockImplementation(async (path: string) => {
    if (path === '/parking/my') return slots;
    if (path === '/parking/guest-history') {
      if (guestsFail) throw new Error('Could not reach the server.');
      return guests;
    }
    throw new Error(`unexpected ${path}`);
  });
  mockPost.mockResolvedValue({});
});
afterEach(() => {
  expect(alertSpy).not.toHaveBeenCalled();
  alertSpy.mockRestore();
});

describe('your parking', () => {
  it('shows your slot without a made-up "Available", and guests in words', async () => {
    renderScreen(ParkingScreen);

    expect(await screen.findByText('Slot B-12')).toBeTruthy();
    expect(screen.getByText('Your own slot')).toBeTruthy();
    expect(screen.queryByText('Available')).toBeNull();

    const list = await screen.findByTestId('guest-parking');
    expect(within(list).getByText('MH 12 AB 3456')).toBeTruthy();
    expect(within(list).getByText('Expected')).toBeTruthy();
    expect(within(list).getByText('Arrived')).toBeTruthy();
    expect(screen.queryByText('EXPECTED')).toBeNull();
  });

  it('says plainly when no slot is allotted', async () => {
    slots = [];
    renderScreen(ParkingScreen);

    expect(await screen.findByText('No parking slot is allotted to your home')).toBeTruthy();
  });

  it('keeps your slot on screen when guest history fails, and offers a retry', async () => {
    guestsFail = true;
    renderScreen(ParkingScreen);

    expect(await screen.findByText('Slot B-12')).toBeTruthy();
    const retry = await screen.findByRole('button', { name: 'Try again' });
    guestsFail = false;
    fireEvent.press(retry);
    expect(await screen.findByText('MH 12 AB 3456')).toBeTruthy();
  });

  it('leads to telling the gate about a guest', async () => {
    renderScreen(ParkingScreen);

    await screen.findByTestId('guest-parking');
    fireEvent.press(screen.getByRole('button', { name: 'Tell the gate about a guest' }));
    expect(mockPush).toHaveBeenCalledWith('/parking/guest');
  });
});

describe('a guest’s car', () => {
  it('sends a tidy plate and the name, and nothing the server would drop', async () => {
    renderScreen(GuestParkingScreen);
    await act(async () => {});

    fireEvent.changeText(screen.getByLabelText('Number plate'), ' mh 12  ab 3456 ');
    fireEvent.changeText(screen.getByLabelText('Guest’s name (optional)'), ' Ravi Kumar ');
    expect(screen.queryByLabelText(/Notes/)).toBeNull();
    fireEvent.press(screen.getByRole('button', { name: 'Tell the gate' }));

    expect(await screen.findByText('The gate knows to expect MH 12 AB 3456.')).toBeTruthy();
    expect(mockPost).toHaveBeenCalledWith('/parking/guest', {
      vehiclePlate: 'MH 12 AB 3456',
      visitorName: 'Ravi Kumar',
    });
    expect(mockBack).toHaveBeenCalled();
  });

  it('asks for the plate under the field', async () => {
    renderScreen(GuestParkingScreen);
    await act(async () => {});

    fireEvent.press(screen.getByRole('button', { name: 'Tell the gate' }));
    expect(screen.getByText('Enter the car’s number plate, like MH 01 AB 1234.')).toBeTruthy();
    expect(mockPost).not.toHaveBeenCalled();
  });

  it('says when the gate was not told', async () => {
    mockPost.mockRejectedValueOnce(new Error('Could not reach the server.'));
    renderScreen(GuestParkingScreen);
    await act(async () => {});

    fireEvent.changeText(screen.getByLabelText('Number plate'), 'MH 12 AB 3456');
    fireEvent.press(screen.getByRole('button', { name: 'Tell the gate' }));

    expect(await screen.findByText('Not sent')).toBeTruthy();
    expect(mockBack).not.toHaveBeenCalled();
  });
});
