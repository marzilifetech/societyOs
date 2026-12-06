/**
 * Canteen: today's menu, one meal at a time, and the way to pre-order.
 *
 * What would make these fail: opening on breakfast at lunchtime; a dish a
 * screen reader reads without its price or whether it is vegetarian (the old
 * row said veg only by the colour of a dot); a second "Add dish" button in
 * every row that only opened the same page; tomorrow's dishes shown as
 * today's; a load failure shown as an empty menu.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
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
jest.mock('../src/lib/api', () => ({
  api: { get: (...args: unknown[]) => mockGet(...args) },
}));

import CanteenScreen from '../app/canteen';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

/** The API's shape: a @db.Date at UTC midnight, prices as Decimal strings. */
const TODAY = '2026-12-07T00:00:00.000Z';
const TOMORROW = '2026-12-08T00:00:00.000Z';
const dish = (id: string, name: string, extra: Record<string, unknown> = {}) => ({
  id,
  name,
  price: '60',
  isVeg: true,
  calories: null,
  allergens: [],
  imageUrl: null,
  isAvailable: true,
  ...extra,
});
const MENUS = [
  { id: 'm1', date: TODAY, mealType: 'BREAKFAST', dishes: [dish('d1', 'Poha', { price: '35' })] },
  {
    id: 'm2',
    date: TODAY,
    mealType: 'LUNCH',
    dishes: [
      dish('d2', 'Dal rice', { calories: 420 }),
      dish('d3', 'Chicken curry', { isVeg: false, price: '120.5', allergens: ['dairy'] }),
    ],
  },
  { id: 'm3', date: TOMORROW, mealType: 'DINNER', dishes: [dish('d4', 'Paneer roll')] },
];

function renderMenu() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={metrics}>
        <DesignSystemRoot fontsReady>
          <ToastHost>
            <CanteenScreen />
          </ToastHost>
        </DesignSystemRoot>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
}

/** Only the clock is faked: React Query and the renderer keep real timers. */
function setNow(hour: number) {
  jest.useFakeTimers({
    now: new Date(2026, 11, 7, hour, 0),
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
}

let alertSpy: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks();
  alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  mockGet.mockResolvedValue(MENUS);
});
afterEach(() => {
  jest.useRealTimers();
  expect(alertSpy).not.toHaveBeenCalled();
  alertSpy.mockRestore();
});

it('opens on the meal being served now', async () => {
  setNow(13);
  renderMenu();

  expect(await screen.findByRole('radio', { name: 'Lunch' })).toBeChecked();
  expect(screen.getByRole('radio', { name: 'Breakfast' })).not.toBeChecked();
  expect(screen.getByText('Dal rice')).toBeTruthy();
  expect(screen.queryByText('Poha')).toBeNull();
});

it('reads each dish as one button with its price, and veg or non-veg in words', async () => {
  setNow(13);
  renderMenu();

  const dal = await screen.findByRole('button', { name: /^Dal rice, ₹60 · Vegetarian · 420 kcal/ });
  expect(
    screen.getByRole('button', {
      name: /^Chicken curry, ₹120\.50 · Non-vegetarian · Contains dairy/,
    }),
  ).toBeTruthy();
  // The row is the only control: no second button that just opened the dish.
  expect(screen.queryByRole('button', { name: 'Add dish' })).toBeNull();

  fireEvent.press(dal);
  expect(mockPush).toHaveBeenCalledWith('/canteen/d2');
});

it('switches meals, and says when a meal has nothing today', async () => {
  setNow(8);
  renderMenu();

  expect(await screen.findByRole('radio', { name: 'Breakfast' })).toBeChecked();
  expect(screen.getByText('Poha')).toBeTruthy();

  fireEvent.press(screen.getByRole('radio', { name: 'Lunch' }));
  expect(screen.getByText('Dal rice')).toBeTruthy();
  expect(screen.queryByText('Poha')).toBeNull();

  // Tomorrow's dinner is not today's.
  fireEvent.press(screen.getByRole('radio', { name: 'Dinner' }));
  expect(screen.getByText('No dinner on today’s menu')).toBeTruthy();
  expect(screen.queryByText('Paneer roll')).toBeNull();
});

it('says so when the canteen has published nothing for today', async () => {
  setNow(13);
  mockGet.mockResolvedValue([MENUS[2]]);
  renderMenu();

  expect(await screen.findByText('No menu today')).toBeTruthy();
  expect(screen.queryByRole('radio', { name: 'Lunch' })).toBeNull();
});

it('shows a load failure as one, and tries again', async () => {
  setNow(13);
  mockGet.mockRejectedValueOnce(new Error('Network down'));
  renderMenu();

  fireEvent.press(await screen.findByRole('button', { name: 'Try again' }));
  expect(await screen.findByText('Dal rice')).toBeTruthy();
  expect(mockGet).toHaveBeenCalledTimes(2);
});

it('pre-orders from the footer', async () => {
  setNow(13);
  renderMenu();
  await screen.findByText('Dal rice');

  fireEvent.press(screen.getByRole('button', { name: 'Pre-order a meal' }));
  expect(mockPush).toHaveBeenCalledWith('/canteen/pre-order');
  await act(async () => {});
});
