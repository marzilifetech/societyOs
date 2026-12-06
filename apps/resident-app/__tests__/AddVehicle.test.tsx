/**
 * Adding a vehicle: its number plate and type, and optionally make, model
 * and colour.
 *
 * What would make these fail: a plate saved as typed ("mh01 ab  1234"), so
 * the same car reads differently on every list; the same plate registered
 * twice; empty optional fields sent as blank strings; an Add that sits
 * disabled without saying why; an alert on failure.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Alert } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastHost } from '@marzi/ui-native';

jest.unmock('@tanstack/react-query');
const mockBack = jest.fn();
jest.mock('expo-router', () => ({
  router: {
    push: jest.fn(),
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

import AddVehicleScreen from '../app/vehicles/add';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

async function renderAdd() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={metrics}>
        <DesignSystemRoot fontsReady>
          <ToastHost>
            <AddVehicleScreen />
          </ToastHost>
        </DesignSystemRoot>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
  await act(async () => {});
}

let alertSpy: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks();
  alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  mockGet.mockResolvedValue([{ id: 'v1', plateNumber: 'MH 01 AB 1234', type: 'CAR' }]);
  mockPost.mockResolvedValue({ id: 'v9' });
});
afterEach(() => {
  expect(alertSpy).not.toHaveBeenCalled();
  alertSpy.mockRestore();
});

it('saves a tidy plate and the type, without blank extras', async () => {
  await renderAdd();

  fireEvent.changeText(screen.getByLabelText('Number plate'), '  ka05 xy   9876 ');
  fireEvent.press(screen.getByRole('radio', { name: 'Two Wheeler' }));
  fireEvent.changeText(screen.getByLabelText('Colour (optional)'), ' Red ');
  fireEvent.press(screen.getByRole('button', { name: 'Add vehicle' }));

  expect(await screen.findByText('KA05 XY 9876 added.')).toBeTruthy();
  expect(mockPost).toHaveBeenCalledWith('/vehicles', {
    plateNumber: 'KA05 XY 9876',
    type: 'TWO_WHEELER',
    color: 'Red',
  });
  expect(mockBack).toHaveBeenCalled();
});

it('asks for a plate rather than sitting disabled', async () => {
  await renderAdd();

  fireEvent.press(screen.getByRole('button', { name: 'Add vehicle' }));
  expect(screen.getByText('Enter the number plate, like MH 01 AB 1234.')).toBeTruthy();
  expect(mockPost).not.toHaveBeenCalled();
});

it('will not register the same plate twice', async () => {
  await renderAdd();

  fireEvent.changeText(screen.getByLabelText('Number plate'), 'mh01ab1234');
  fireEvent.press(screen.getByRole('button', { name: 'Add vehicle' }));
  expect(screen.getByText('This vehicle is already on your list.')).toBeTruthy();
  expect(mockPost).not.toHaveBeenCalled();
});

it('says when the vehicle was not added, and keeps what was typed', async () => {
  mockPost.mockRejectedValueOnce(new Error('Network down'));
  await renderAdd();

  fireEvent.changeText(screen.getByLabelText('Number plate'), 'DL 3C AB 1111');
  fireEvent.press(screen.getByRole('button', { name: 'Add vehicle' }));

  expect(await screen.findByText('Not added')).toBeTruthy();
  expect(screen.getByDisplayValue('DL 3C AB 1111')).toBeTruthy();
  expect(mockBack).not.toHaveBeenCalled();
});
