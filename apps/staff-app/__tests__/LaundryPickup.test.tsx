/**
 * Staff → Laundry pickup, on the design system.
 *
 * What would make these fail: the resident's flat (an object from the API)
 * rendered straight into text, which crashes React Native; a count the
 * server rejects (0, 1.5, 600) let through; special instructions not
 * acknowledged before pickup; the photo or count not reaching the server; a
 * failure shown as a modal; a screen that is dark whatever the theme.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Alert, StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { palettes } from '@marzi/tokens/native';
import { ToastHost } from '@marzi/ui-native';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
  useLocalSearchParams: () => ({ id: 'l1' }),
  Stack: { Screen: () => null },
}));
const mockScheme = { colorScheme: 'light' as 'light' | 'dark' };
jest.mock('nativewind', () => ({ useColorScheme: () => mockScheme }));

const mockGet = jest.fn();
const mockPatch = jest.fn();
jest.mock('../src/lib/api', () => ({
  api: {
    get: (...args: unknown[]) => mockGet(...args),
    patch: (...args: unknown[]) => mockPatch(...args),
  },
}));
jest.mock('../src/lib/permissions', () => ({
  ensurePermission: jest.fn(async () => ({ granted: true })),
}));
jest.mock('expo-image-picker', () => ({
  launchCameraAsync: jest.fn(async () => ({
    canceled: false,
    assets: [{ uri: 'file:///items.jpg' }],
  })),
}));
jest.mock('../src/lib/upload', () => ({ compressImage: jest.fn(async (uri: string) => uri) }));
jest.mock('../src/lib/photo-upload', () => ({
  uploadMediaAndGetKey: jest.fn(async () => 'media/items.jpg'),
}));

import LaundryPickupScreen from '../app/laundry/[id]/pickup';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

function renderPickup() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={metrics}>
        <DesignSystemRoot fontsReady>
          <ToastHost>
            <LaundryPickupScreen />
          </ToastHost>
        </DesignSystemRoot>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
}

const booking = (extra: Record<string, unknown> = {}) => ({
  id: 'l1',
  garmentCount: 12,
  itemsDescription: 'Shirts and two bedsheets',
  specialInstructions: null,
  resident: { user: { name: 'Asha Rao' }, flat: { block: 'B', number: '204' } },
  ...extra,
});

const takePhoto = async () => {
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name: 'Take a photo of the items' }));
  });
};

let alertSpy: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks();
  mockScheme.colorScheme = 'light';
  mockPatch.mockResolvedValue({});
  alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});

it('names the resident and flat, and logs the pickup', async () => {
  mockGet.mockResolvedValue(booking());
  renderPickup();
  expect(await screen.findByText('Asha Rao · Flat B-204')).toBeTruthy();
  fireEvent.changeText(screen.getByLabelText('Garments received'), '12');
  await takePhoto();
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name: 'Mark picked up' }));
  });
  expect(mockPatch).toHaveBeenCalledWith('/laundry/l1/pickup', {
    photoUrl: 'media/items.jpg',
    garmentCount: 12,
  });
  expect(router.back).toHaveBeenCalled();
  expect(alertSpy).not.toHaveBeenCalled();
});

it('refuses a count the server would reject, and says why', async () => {
  mockGet.mockResolvedValue(booking());
  renderPickup();
  await screen.findByText('Asha Rao · Flat B-204');
  await takePhoto();
  fireEvent.changeText(screen.getByLabelText('Garments received'), '1.5');
  expect(screen.getByText('Enter a whole number from 1 to 500.')).toBeTruthy();
  expect(
    screen.getByRole('button', { name: 'Mark picked up' }).props.accessibilityState,
  ).toMatchObject({ disabled: true });
});

it('needs the special instructions acknowledged first', async () => {
  mockGet.mockResolvedValue(booking({ specialInstructions: 'Silk saree: dry clean only' }));
  renderPickup();
  expect(await screen.findByText('Silk saree: dry clean only')).toBeTruthy();
  fireEvent.changeText(screen.getByLabelText('Garments received'), '12');
  await takePhoto();
  expect(screen.getByText('Confirm you have read the special instructions.')).toBeTruthy();
  const tick = screen.getByRole('checkbox', { name: 'I have read the special instructions' });
  fireEvent.press(tick);
  expect(tick.props.accessibilityState).toMatchObject({ checked: true });
  expect(
    screen.getByRole('button', { name: 'Mark picked up' }).props.accessibilityState,
  ).toMatchObject({ disabled: false });
});

it('shows a failure beside the button', async () => {
  mockGet.mockResolvedValue(booking());
  mockPatch.mockRejectedValueOnce(new Error('Booking was cancelled'));
  renderPickup();
  await screen.findByText('Asha Rao · Flat B-204');
  fireEvent.changeText(screen.getByLabelText('Garments received'), '12');
  await takePhoto();
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name: 'Mark picked up' }));
  });
  expect(screen.getByText('Booking was cancelled')).toBeTruthy();
  expect(alertSpy).not.toHaveBeenCalled();
});

it('follows the phone’s theme instead of always being dark', async () => {
  mockGet.mockResolvedValue(booking());
  const view = renderPickup();
  await screen.findByText('Asha Rao · Flat B-204');
  let bg = StyleSheet.flatten(
    screen.getByTestId('staff-laundry-pickup').props.style,
  ).backgroundColor;
  expect(bg).toBe(palettes.light.background);
  view.unmount();

  mockScheme.colorScheme = 'dark';
  renderPickup();
  await screen.findByText('Asha Rao · Flat B-204');
  bg = StyleSheet.flatten(screen.getByTestId('staff-laundry-pickup').props.style).backgroundColor;
  expect(bg).toBe(palettes.dark.background);
});
