/**
 * Amenities: what the society has to book, with its hours, size and price.
 *
 * What would make these fail: an amenity a screen reader reads without its
 * hours or price; a "Book" button beside a card that is not itself the way
 * in; a price per slot called "per hour" when the slot is half an hour; a
 * load failure shown as no amenities.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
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

import AmenitiesScreen from '../app/amenities';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

const AMENITIES = [
  {
    id: 'a1',
    name: 'Clubhouse',
    description: 'Hall with a kitchen.',
    availableFrom: '06:00',
    availableTo: '22:00',
    capacity: 40,
    pricePerHour: 500,
    status: 'AVAILABLE',
  },
  {
    id: 'a2',
    name: 'Badminton court',
    availableFrom: '06:00',
    availableTo: '09:00',
    capacity: 0,
    slotDurationMin: 30,
    pricePerHour: 100,
    status: 'AVAILABLE',
  },
  {
    id: 'a3',
    name: 'Library',
    availableFrom: '09:00',
    availableTo: '18:00',
    capacity: 10,
    pricePerHour: 0,
    status: 'AVAILABLE',
  },
];

function renderList() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={metrics}>
        <DesignSystemRoot fontsReady>
          <ToastHost>
            <AmenitiesScreen />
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
  mockGet.mockResolvedValue(AMENITIES);
});
afterEach(() => {
  expect(alertSpy).not.toHaveBeenCalled();
  alertSpy.mockRestore();
});

it('reads each amenity as one button with its hours, size and price', async () => {
  renderList();

  const club = await screen.findByRole('button', {
    name: 'Clubhouse, Open 6:00 am to 10:00 pm · Up to 40 people · ₹500 an hour',
  });
  expect(
    screen.getByRole('button', {
      name: 'Badminton court, Open 6:00 am to 9:00 am · ₹100 for 30 min',
    }),
  ).toBeTruthy();
  expect(
    screen.getByRole('button', {
      name: 'Library, Open 9:00 am to 6:00 pm · Up to 10 people · Free',
    }),
  ).toBeTruthy();

  fireEvent.press(club);
  expect(mockPush).toHaveBeenCalledWith('/amenities/a1');
});

it('opens your bookings', async () => {
  renderList();
  fireEvent.press(await screen.findByRole('button', { name: /^Your bookings/ }));
  expect(mockPush).toHaveBeenCalledWith('/amenities/bookings');
});

it('says when the society has listed none', async () => {
  mockGet.mockResolvedValue([]);
  renderList();
  expect(await screen.findByText('No amenities yet')).toBeTruthy();
});

it('shows a load failure as one, and tries again', async () => {
  mockGet.mockRejectedValueOnce(new Error('Network down'));
  renderList();

  fireEvent.press(await screen.findByRole('button', { name: 'Try again' }));
  expect(await screen.findByText('Clubhouse')).toBeTruthy();
});
