/**
 * Your vehicles: what is registered with the society, and removing one.
 *
 * What would make these fail: a Remove a screen reader hears without the
 * plate it removes; a remove in an alert, or without asking; a removal that
 * fails silently; a load failure shown as no vehicles; adding hidden behind
 * a "+ Add" in the corner.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { Alert } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastHost } from '@marzi/ui-native';

jest.unmock('@tanstack/react-query');
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  router: {
    push: (...a: unknown[]) => mockPush(...a),
    back: jest.fn(),
    replace: jest.fn(),
    canGoBack: () => true,
  },
  useSegments: () => [],
  useFocusEffect: () => {},
}));
const mockGet = jest.fn();
const mockDelete = jest.fn();
jest.mock('../src/lib/api', () => ({
  api: {
    get: (...args: unknown[]) => mockGet(...args),
    delete: (...args: unknown[]) => mockDelete(...args),
  },
}));

import VehiclesScreen from '../app/vehicles';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

type Vehicle = { id: string; plateNumber: string; [k: string]: unknown };
let server: Vehicle[];

function renderVehicles() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={metrics}>
        <DesignSystemRoot fontsReady>
          <ToastHost>
            <VehiclesScreen />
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
  server = [
    {
      id: 'v1',
      plateNumber: 'MH 01 AB 1234',
      make: 'Honda',
      model: 'City',
      color: 'White',
      type: 'CAR',
    },
    { id: 'v2', plateNumber: 'KA 05 XY 9876', type: 'TWO_WHEELER' },
  ];
  mockGet.mockImplementation(async () => server.map((v) => ({ ...v })));
  mockDelete.mockImplementation(async (path: string) => {
    const id = path.split('/').pop();
    server = server.filter((v) => v.id !== id);
    return {};
  });
});
afterEach(() => {
  expect(alertSpy).not.toHaveBeenCalled();
  alertSpy.mockRestore();
});

it('lists each vehicle with its plate, make, colour and type', async () => {
  renderVehicles();

  expect(await screen.findByText('MH 01 AB 1234')).toBeTruthy();
  expect(mockGet).toHaveBeenCalledWith('/vehicles');
  expect(screen.getByText('Honda City · White · Car')).toBeTruthy();
  expect(screen.getByText('Two Wheeler')).toBeTruthy();
  // The entry log was always empty: nothing records vehicle entries.
  expect(mockGet).toHaveBeenCalledTimes(1);
});

it('removes a vehicle only after asking', async () => {
  renderVehicles();

  fireEvent.press(await screen.findByRole('button', { name: 'Remove MH 01 AB 1234' }));
  expect(mockDelete).not.toHaveBeenCalled();
  fireEvent.press(
    within(screen.getByTestId('remove-vehicle-dialog')).getByRole('button', { name: 'Remove' }),
  );

  expect(await screen.findByText('MH 01 AB 1234 removed.')).toBeTruthy();
  expect(mockDelete).toHaveBeenCalledWith('/vehicles/v1');
  expect(screen.queryByRole('button', { name: 'Remove MH 01 AB 1234' })).toBeNull();
});

it('says when a removal did not go through', async () => {
  mockDelete.mockRejectedValueOnce(new Error('Network down'));
  renderVehicles();

  fireEvent.press(await screen.findByRole('button', { name: 'Remove KA 05 XY 9876' }));
  fireEvent.press(
    within(screen.getByTestId('remove-vehicle-dialog')).getByRole('button', { name: 'Remove' }),
  );
  expect(await screen.findByText('Not removed. Network down')).toBeTruthy();
  expect(screen.getByText('KA 05 XY 9876')).toBeTruthy();
});

it('adds from the footer, and from an empty list', async () => {
  renderVehicles();
  await screen.findByText('MH 01 AB 1234');
  fireEvent.press(screen.getByRole('button', { name: 'Add a vehicle' }));
  expect(mockPush).toHaveBeenCalledWith('/vehicles/add');
});

it('says when no vehicle is registered, with the way to add one', async () => {
  server = [];
  renderVehicles();

  expect(await screen.findByText('No vehicles yet')).toBeTruthy();
  fireEvent.press(screen.getByRole('button', { name: 'Add a vehicle' }));
  expect(mockPush).toHaveBeenCalledWith('/vehicles/add');
});

it('shows a load failure as one, and tries again', async () => {
  mockGet.mockRejectedValueOnce(new Error('Network down'));
  renderVehicles();

  fireEvent.press(await screen.findByRole('button', { name: 'Try again' }));
  expect(await screen.findByText('MH 01 AB 1234')).toBeTruthy();
});
