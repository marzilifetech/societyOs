/**
 * Your canteen pre-orders: what you ordered, for when, its status and total,
 * and cancelling one the canteen has not confirmed.
 *
 * What would make these fail: no way to cancel (the server has allowed it
 * all along; the app never offered it); a cancel that happens on one tap
 * without asking; a cancel offered on an order the canteen has already
 * confirmed, which the server refuses; a failure shown in an alert.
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
const mockPatch = jest.fn();
jest.mock('../src/lib/api', () => ({
  api: {
    get: (...args: unknown[]) => mockGet(...args),
    patch: (...args: unknown[]) => mockPatch(...args),
  },
}));

import OrdersScreen from '../app/canteen/orders';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

type Order = { id: string; status: string; [k: string]: unknown };
let server: Order[];

function renderOrders() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={metrics}>
        <DesignSystemRoot fontsReady>
          <ToastHost>
            <OrdersScreen />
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
      id: 'o1',
      status: 'PENDING',
      items: [
        { dishId: 'd2', name: 'Dal rice', quantity: 2, unitPrice: '60' },
        { dishId: 'd3', name: 'Curd rice', quantity: 1, unitPrice: '50' },
      ],
      totalAmount: '170',
      pickupAt: '2026-12-07T07:30:00.000Z',
      createdAt: '2026-12-07T04:00:00.000Z',
    },
    {
      id: 'o2',
      status: 'READY',
      items: [{ dishId: 'd1', name: 'Poha', quantity: 1, unitPrice: '35' }],
      totalAmount: '35',
      pickupAt: '2026-12-06T03:00:00.000Z',
      createdAt: '2026-12-06T02:00:00.000Z',
    },
  ];
  mockGet.mockImplementation(async () => server.map((o) => ({ ...o })));
  mockPatch.mockImplementation(async (path: string) => {
    const id = path.split('/')[3];
    server = server.map((o) => (o.id === id ? { ...o, status: 'CANCELLED' } : o));
    return server.find((o) => o.id === id);
  });
});
afterEach(() => {
  expect(alertSpy).not.toHaveBeenCalled();
  alertSpy.mockRestore();
});

const order = (id: string) => within(screen.getByTestId(`order-${id}`));

it('lists what was ordered, its status and total', async () => {
  renderOrders();

  expect(await screen.findByText('2 × Dal rice, 1 × Curd rice')).toBeTruthy();
  expect(mockGet).toHaveBeenCalledWith('/canteen/pre-orders');
  expect(order('o1').getByText('Waiting to be confirmed')).toBeTruthy();
  expect(order('o1').getByText('₹170')).toBeTruthy();
  expect(order('o2').getByText('Ready to collect')).toBeTruthy();
});

it('cancels an unconfirmed order only after asking', async () => {
  renderOrders();
  await screen.findByText('2 × Dal rice, 1 × Curd rice');

  // A confirmed or ready order cannot be cancelled, so it is not offered.
  expect(order('o2').queryByRole('button', { name: /Cancel/ })).toBeNull();

  fireEvent.press(order('o1').getByRole('button', { name: 'Cancel this order' }));
  expect(mockPatch).not.toHaveBeenCalled();
  const dialog = within(screen.getByTestId('cancel-order-dialog'));
  fireEvent.press(dialog.getByRole('button', { name: 'Cancel order' }));

  expect(await screen.findByText('Order cancelled.')).toBeTruthy();
  expect(mockPatch).toHaveBeenCalledWith('/canteen/pre-orders/o1/cancel');
  expect(await order('o1').findByText('Cancelled')).toBeTruthy();
  expect(order('o1').queryByRole('button', { name: 'Cancel this order' })).toBeNull();
});

it('says when a cancel did not go through', async () => {
  mockPatch.mockRejectedValueOnce(new Error('Only PENDING orders can be cancelled'));
  renderOrders();
  await screen.findByText('2 × Dal rice, 1 × Curd rice');

  fireEvent.press(order('o1').getByRole('button', { name: 'Cancel this order' }));
  fireEvent.press(
    within(screen.getByTestId('cancel-order-dialog')).getByRole('button', { name: 'Cancel order' }),
  );

  expect(await screen.findByText(/^Not cancelled\./)).toBeTruthy();
});

it('has a way to order when there are no orders yet', async () => {
  server = [];
  renderOrders();

  expect(await screen.findByText('No pre-orders yet')).toBeTruthy();
  fireEvent.press(screen.getByRole('button', { name: 'Pre-order a meal' }));
  expect(mockPush).toHaveBeenCalledWith('/canteen/pre-order');
});

it('shows a load failure as one, and tries again', async () => {
  mockGet.mockRejectedValueOnce(new Error('Network down'));
  renderOrders();

  fireEvent.press(await screen.findByRole('button', { name: 'Try again' }));
  expect(await screen.findByText('2 × Dal rice, 1 × Curd rice')).toBeTruthy();
});
