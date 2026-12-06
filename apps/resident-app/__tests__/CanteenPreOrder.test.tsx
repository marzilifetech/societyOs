/**
 * Pre-ordering from the canteen: choose dishes and how many, a pickup time
 * and a note, then place the order. The app takes no payment.
 *
 * What would make these fail: the week's dishes in one unlabelled list (a
 * Saturday dish ordered for today); a dish opened from its page not already
 * in the order; quantity buttons a screen reader cannot tell apart; a Place
 * order that is silently disabled; an alert on success or failure; no word
 * on where to pay.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Alert } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastHost } from '@marzi/ui-native';

jest.unmock('@tanstack/react-query');
const mockPush = jest.fn();
const mockReplace = jest.fn();
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  router: {
    push: (...a: unknown[]) => mockPush(...a),
    back: jest.fn(),
    replace: (...a: unknown[]) => mockReplace(...a),
    canGoBack: () => true,
  },
  useSegments: () => [],
  useFocusEffect: () => {},
  useLocalSearchParams: () => mockParams,
}));
const mockGet = jest.fn();
const mockPost = jest.fn();
jest.mock('../src/lib/api', () => ({
  api: {
    get: (...args: unknown[]) => mockGet(...args),
    post: (...args: unknown[]) => mockPost(...args),
  },
}));
// The native date picker cannot be driven here: a text field stands in.
jest.mock('../src/components/common/DateField', () => {
  const { createElement } = jest.requireActual('react');
  const { TextField } = jest.requireActual('@marzi/ui-native');
  return {
    DateField: (p: {
      label: string;
      value: string;
      onChange: (v: string) => void;
      error?: string;
    }) =>
      createElement(TextField, {
        label: p.label,
        value: p.value ?? '',
        onChangeText: p.onChange,
        error: p.error,
      }),
  };
});

import PreOrderScreen from '../app/canteen/pre-order';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

const dish = (id: string, name: string, price: string) => ({
  id,
  name,
  price,
  isVeg: true,
  calories: null,
  allergens: [],
});
const MENUS = [
  {
    id: 'm2',
    date: '2026-12-07T00:00:00.000Z',
    mealType: 'LUNCH',
    dishes: [dish('d2', 'Dal rice', '60'), dish('d3', 'Curd rice', '50')],
  },
  {
    id: 'm4',
    date: '2026-12-08T00:00:00.000Z',
    mealType: 'DINNER',
    dishes: [dish('d4', 'Paneer roll', '80')],
  },
];
const PICKUP = '2026-12-07T07:30:00.000Z';

function renderPreOrder() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={metrics}>
        <DesignSystemRoot fontsReady>
          <ToastHost>
            <PreOrderScreen />
          </ToastHost>
        </DesignSystemRoot>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
}

let alertSpy: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers({
    now: new Date(2026, 11, 7, 10, 0),
    doNotFake: [
      'nextTick',
      'setImmediate',
      'clearImmediate',
      'setTimeout',
      'clearTimeout',
      'setInterval',
      'clearInterval',
      'queueMicrotask',
      'requestAnimationFrame',
      'cancelAnimationFrame',
      'requestIdleCallback',
      'cancelIdleCallback',
      'hrtime',
      'performance',
    ],
  });
  mockParams = {};
  alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  mockGet.mockResolvedValue(MENUS);
  mockPost.mockResolvedValue({ id: 'o9', pickupAt: PICKUP, status: 'PENDING' });
});
afterEach(() => {
  jest.useRealTimers();
  expect(alertSpy).not.toHaveBeenCalled();
  alertSpy.mockRestore();
});

it('lists dishes under their day and meal', async () => {
  renderPreOrder();

  expect(await screen.findByText('Today, Lunch')).toBeTruthy();
  expect(screen.getByText('Tomorrow, Dinner')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Add Paneer roll' })).toBeTruthy();
  expect(screen.getByText('Pay at the canteen counter when you collect your order.')).toBeTruthy();
});

it('starts with the dish opened from its page', async () => {
  mockParams = { dishId: 'd2' };
  renderPreOrder();

  expect(await screen.findByLabelText('1 Dal rice in your order')).toBeTruthy();
  expect(screen.getByLabelText('Total, ₹60')).toBeTruthy();
});

it('adds, counts and removes dishes, and keeps the total', async () => {
  renderPreOrder();

  fireEvent.press(await screen.findByRole('button', { name: 'Add Curd rice' }));
  fireEvent.press(screen.getByRole('button', { name: 'One more Curd rice' }));
  expect(screen.getByLabelText('2 Curd rice in your order')).toBeTruthy();
  fireEvent.press(screen.getByRole('button', { name: 'Add Dal rice' }));
  expect(screen.getByLabelText('Total, ₹160')).toBeTruthy();

  fireEvent.press(screen.getByRole('button', { name: 'One fewer Curd rice' }));
  fireEvent.press(screen.getByRole('button', { name: 'One fewer Curd rice' }));
  expect(screen.getByRole('button', { name: 'Add Curd rice' })).toBeTruthy();
  expect(screen.getByLabelText('Total, ₹60')).toBeTruthy();
});

it('says what is missing rather than sitting disabled', async () => {
  renderPreOrder();
  await screen.findByText('Today, Lunch');

  fireEvent.press(screen.getByRole('button', { name: 'Place order' }));
  expect(screen.getByText('Add at least one dish.')).toBeTruthy();
  expect(screen.getByText('Choose a pickup time.')).toBeTruthy();
  expect(mockPost).not.toHaveBeenCalled();
});

it('places the order, says so, and shows your orders', async () => {
  renderPreOrder();

  fireEvent.press(await screen.findByRole('button', { name: 'Add Dal rice' }));
  fireEvent.press(screen.getByRole('button', { name: 'One more Dal rice' }));
  fireEvent.changeText(screen.getByLabelText('Pickup time'), PICKUP);
  fireEvent.changeText(screen.getByLabelText('Note for the canteen (optional)'), ' Less oil ');
  fireEvent.press(screen.getByRole('button', { name: 'Place order' }));

  expect(await screen.findByText(/^Order placed for /)).toBeTruthy();
  expect(mockPost).toHaveBeenCalledWith('/canteen/pre-orders', {
    items: [{ dishId: 'd2', quantity: 2 }],
    pickupAt: PICKUP,
    notes: 'Less oil',
  });
  expect(mockReplace).toHaveBeenCalledWith('/canteen/orders');
});

it('says when the order was not placed, and keeps it', async () => {
  mockPost.mockRejectedValueOnce(new Error('Dish(es) not found or unavailable: d2'));
  mockParams = { dishId: 'd2' };
  renderPreOrder();

  await screen.findByLabelText('1 Dal rice in your order');
  fireEvent.changeText(screen.getByLabelText('Pickup time'), PICKUP);
  fireEvent.press(screen.getByRole('button', { name: 'Place order' }));

  const banner = await screen.findByText('Not placed');
  expect(banner).toBeTruthy();
  expect(mockReplace).not.toHaveBeenCalled();
  expect(screen.getByLabelText('1 Dal rice in your order')).toBeTruthy();
  await act(async () => {});
});

it('opens your orders', async () => {
  renderPreOrder();
  fireEvent.press(await screen.findByRole('button', { name: /^Your pre-orders/ }));
  expect(mockPush).toHaveBeenCalledWith('/canteen/orders');
});

it('shows a menu that failed to load as a failure, not as no dishes', async () => {
  mockGet.mockRejectedValueOnce(new Error('Network down'));
  renderPreOrder();

  fireEvent.press(await screen.findByRole('button', { name: 'Try again' }));
  expect(await screen.findByText('Today, Lunch')).toBeTruthy();
});
