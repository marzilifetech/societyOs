/**
 * One canteen dish: what it costs, whether it is vegetarian, what is in it,
 * how neighbours rated it, and the way to order or rate it.
 *
 * What would make these fail: a rating a screen reader hears as nothing (the
 * stars were bare icons); veg said only by colour; an unrated dish shown as
 * "0.0"; a dish that has left the menu offered a retry that can never work;
 * order or rate going to a page that does not know which dish.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Alert } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastHost } from '@marzi/ui-native';

jest.unmock('@tanstack/react-query');
const mockPush = jest.fn();
const mockReplace = jest.fn();
jest.mock('expo-router', () => ({
  router: {
    push: (...a: unknown[]) => mockPush(...a),
    back: jest.fn(),
    replace: (...a: unknown[]) => mockReplace(...a),
    canGoBack: () => false,
  },
  useSegments: () => [],
  useFocusEffect: () => {},
  useLocalSearchParams: () => ({ dishId: 'd2' }),
}));
const mockGet = jest.fn();
jest.mock('../src/lib/api', () => ({
  api: { get: (...args: unknown[]) => mockGet(...args) },
}));
jest.mock('../src/lib/features', () => ({
  ...jest.requireActual('../src/lib/features'),
  UGC_ENABLED: true,
}));

import DishScreen from '../app/canteen/[dishId]';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

const DISH = {
  id: 'd2',
  name: 'Chicken curry',
  price: 120,
  isVeg: false,
  calories: 540,
  allergens: ['dairy', 'nuts'],
  imageUrl: null,
  avgRating: 4.25,
  ratingCount: 12,
  reviews: [
    {
      id: 'r1',
      rating: 4,
      comment: 'Not too spicy, just right.',
      residentName: 'Asha Menon',
      createdAt: '2026-12-05T08:00:00.000Z',
    },
  ],
};

function renderDish() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={metrics}>
        <DesignSystemRoot fontsReady>
          <ToastHost>
            <DishScreen />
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
  mockGet.mockResolvedValue(DISH);
});
afterEach(() => {
  expect(alertSpy).not.toHaveBeenCalled();
  alertSpy.mockRestore();
});

it('says what it costs, that it is not vegetarian, and what is in it', async () => {
  renderDish();

  expect(await screen.findByText('₹120')).toBeTruthy();
  expect(mockGet).toHaveBeenCalledWith('/canteen/dishes/d2');
  expect(screen.getByText('Non-vegetarian')).toBeTruthy();
  expect(screen.getByText('540 kcal')).toBeTruthy();
  expect(screen.getByText('Contains dairy, nuts')).toBeTruthy();
});

it('reads the rating and each review in words', async () => {
  renderDish();

  expect(await screen.findByLabelText('Rated 4.3 out of 5 from 12 ratings')).toBeTruthy();
  expect(screen.getByLabelText('Asha Menon rated it 4 out of 5')).toBeTruthy();
  expect(screen.getByText('Not too spicy, just right.')).toBeTruthy();
});

it('says an unrated dish has no ratings, not 0.0', async () => {
  mockGet.mockResolvedValue({ ...DISH, avgRating: 0, ratingCount: 0, reviews: [] });
  renderDish();

  expect(await screen.findByText('No ratings yet.')).toBeTruthy();
  expect(screen.queryByText(/0\.0/)).toBeNull();
});

it('orders or rates this dish', async () => {
  renderDish();
  await screen.findByText('₹120');

  fireEvent.press(screen.getByRole('button', { name: 'Pre-order this dish' }));
  expect(mockPush).toHaveBeenCalledWith({
    pathname: '/canteen/pre-order',
    params: { dishId: 'd2' },
  });
  fireEvent.press(screen.getByRole('button', { name: 'Rate this dish' }));
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/canteen/rate', params: { dishId: 'd2' } });
});

it('says a dish that has left the menu has gone, and goes back to the menu', async () => {
  mockGet.mockRejectedValue(Object.assign(new Error('Dish not found'), { status: 404 }));
  renderDish();

  expect(await screen.findByText('This dish is no longer on the menu')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  fireEvent.press(screen.getByRole('button', { name: 'See today’s menu' }));
  expect(mockReplace).toHaveBeenCalledWith('/canteen');
});

it('offers a retry when the dish could not be loaded', async () => {
  mockGet.mockRejectedValueOnce(new Error('Network down'));
  renderDish();

  fireEvent.press(await screen.findByRole('button', { name: 'Try again' }));
  expect(await screen.findByText('₹120')).toBeTruthy();
});
