/**
 * Staff → Parcels (BRD §3.1.1): what is waiting at the gate, handing one
 * over, and logging a new one with its photo.
 *
 * What would make these fail: the Pending list filtered on the phone (or not
 * at all) instead of by the server; a hand-over on one tap, not reaching the
 * server, or leaving the row behind; a failure lost; a parcel logged without
 * a flat, a courier or a photo; an "Other" courier's name dropped; a failed
 * upload or send wiping the form.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { router } from 'expo-router';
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
jest.mock('../src/lib/permissions', () => ({
  ensurePermission: jest.fn(async () => ({ granted: true })),
}));
const mockCamera = jest.fn();
jest.mock('expo-image-picker', () => ({
  launchCameraAsync: (...args: unknown[]) => mockCamera(...args),
}));
jest.mock('../src/lib/upload', () => ({
  compressImage: jest.fn(async (uri: string) => uri),
}));
const mockUpload = jest.fn();
jest.mock('../src/lib/photo-upload', () => ({
  uploadViaMedia: (...args: unknown[]) => mockUpload(...args),
}));

import ParcelsScreen from '../app/parcels';
import NewParcelScreen from '../app/parcels/new';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

function renderWith(node: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={metrics}>
        <DesignSystemRoot fontsReady>
          <ToastHost>{node}</ToastHost>
        </DesignSystemRoot>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
}

const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString();

const AMAZON = {
  id: 'p1',
  courierName: 'Amazon',
  trackingNumber: 'AMZ123',
  status: 'PENDING',
  arrivedAt: minutesAgo(130),
  photoUrl: 'https://cdn.example/p1.jpg',
  resident: { user: { name: 'Asha Rao' }, flat: { block: 'A', number: '101' } },
};
const DTDC = {
  ...AMAZON,
  id: 'p2',
  courierName: 'DTDC',
  trackingNumber: null,
  resident: { user: { name: 'Kiran Shah' }, flat: { block: 'B', number: '202' } },
};

const FLATS = [
  {
    flatId: 'f1',
    block: 'A',
    number: '302',
    primaryResidentId: 'r1',
    primaryResidentName: 'Rohit Sharma',
  },
];

beforeEach(() => {
  jest.clearAllMocks();
  mockGet.mockImplementation(async (url: string) => {
    if (url === '/staff/flats') return FLATS;
    if (url.includes('status=PENDING')) return { data: [AMAZON, DTDC], meta: { total: 2 } };
    return { data: [], meta: { total: 0 } };
  });
  mockPatch.mockResolvedValue({});
  mockPost.mockResolvedValue({ id: 'p9' });
  mockCamera.mockResolvedValue({ canceled: false, assets: [{ uri: 'file:///parcel.jpg' }] });
  mockUpload.mockResolvedValue({ publicUrl: 'https://cdn.example/parcel.jpg' });
});

describe('the parcel list', () => {
  it('loading shows placeholders, not an empty message', () => {
    mockGet.mockReturnValue(new Promise(() => {}));
    renderWith(<ParcelsScreen />);
    expect(screen.getByTestId('parcels-loading')).toBeTruthy();
    expect(screen.queryByText('No parcels waiting')).toBeNull();
  });

  it('empty: "No parcels waiting"', async () => {
    mockGet.mockResolvedValue({ data: [], meta: { total: 0 } });
    renderWith(<ParcelsScreen />);
    expect(await screen.findByText('No parcels waiting')).toBeTruthy();
  });

  it('error: says so, and Try again asks again', async () => {
    mockGet.mockRejectedValueOnce(new Error('Network Error'));
    renderWith(<ParcelsScreen />);
    expect(await screen.findByText('Could not load parcels.')).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: /try again/i }));
    });
    expect(await screen.findByText('Amazon')).toBeTruthy();
  });

  it('data: courier, flat and resident, how long it has waited, tracking number', async () => {
    renderWith(<ParcelsScreen />);
    expect(await screen.findByText('Amazon')).toBeTruthy();
    expect(screen.getByText('Flat A-101 · Asha Rao')).toBeTruthy();
    expect(screen.getAllByText('Arrived 2 h 10 min ago')).toHaveLength(2);
    expect(screen.getByText('Tracking AMZ123')).toBeTruthy();
    expect(screen.getByText('Flat B-202 · Kiran Shah')).toBeTruthy();
  });

  it('Pending asks the server for PENDING; Handed over asks for COLLECTED', async () => {
    renderWith(<ParcelsScreen />);
    await screen.findByText('Amazon');
    expect(mockGet).toHaveBeenLastCalledWith('/packages?status=PENDING&limit=100');
    await act(async () => {
      fireEvent.press(screen.getByRole('tab', { name: 'Handed over' }));
    });
    await waitFor(() =>
      expect(mockGet).toHaveBeenLastCalledWith('/packages?status=COLLECTED&limit=100'),
    );
    expect(await screen.findByText('Nothing handed over yet')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Hand over/ })).toBeNull();
  });

  it('Handed over confirms first, then calls collect, and the row leaves', async () => {
    renderWith(<ParcelsScreen />);
    fireEvent.press(
      await screen.findByRole('button', { name: 'Hand over the Amazon parcel for Flat A-101' }),
    );
    expect(mockPatch).not.toHaveBeenCalled();
    mockGet.mockImplementation(async () => ({ data: [DTDC], meta: { total: 1 } }));
    await act(async () => {
      fireEvent.press(
        within(screen.getByTestId('handover-dialog')).getByRole('button', {
          name: 'Handed over',
        }),
      );
    });
    expect(mockPatch).toHaveBeenCalledWith('/packages/p1/collect', {});
    await waitFor(() => expect(screen.queryByText('Amazon')).toBeNull());
    expect(await screen.findByText('Amazon parcel handed over to Flat A-101')).toBeTruthy();
  });

  it('a failed hand-over keeps the row and says why', async () => {
    mockPatch.mockRejectedValueOnce(new Error('Network Error'));
    renderWith(<ParcelsScreen />);
    fireEvent.press(
      await screen.findByRole('button', { name: 'Hand over the Amazon parcel for Flat A-101' }),
    );
    await act(async () => {
      fireEvent.press(
        within(screen.getByTestId('handover-dialog')).getByRole('button', {
          name: 'Handed over',
        }),
      );
    });
    expect(await screen.findByText(/Could not mark it handed over\. Network Error/)).toBeTruthy();
    expect(screen.getByText('Amazon')).toBeTruthy();
  });

  it('Log parcel opens the form', async () => {
    renderWith(<ParcelsScreen />);
    await screen.findByText('Amazon');
    fireEvent.press(screen.getByRole('button', { name: 'Log parcel' }));
    expect(router.push).toHaveBeenCalledWith('/parcels/new');
  });
});

describe('logging a parcel', () => {
  async function pickFlat() {
    fireEvent.press(screen.getByRole('button', { name: 'Pick a flat' }));
    const sheet = await screen.findByTestId('flat-sheet');
    fireEvent.press(await within(sheet).findByRole('radio', { name: 'Flat A-302, Rohit Sharma' }));
  }
  async function takePhoto() {
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Take a photo' }));
    });
  }
  async function submit() {
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Log parcel' }));
    });
  }

  it('says what is still needed, and waits for flat, courier and photo', async () => {
    renderWith(<NewParcelScreen />);
    expect(screen.getByText('Still needed: flat, courier, photo')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Log parcel' })).toBeDisabled();
    await pickFlat();
    fireEvent.press(screen.getByRole('radio', { name: 'Amazon' }));
    expect(screen.getByText('Still needed: photo')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Log parcel' })).toBeDisabled();
    expect(mockPost).not.toHaveBeenCalled();
  });

  it('sends the resident, courier, tracking number and photo, then goes back', async () => {
    renderWith(<NewParcelScreen />);
    await pickFlat();
    fireEvent.press(screen.getByRole('radio', { name: 'Amazon' }));
    fireEvent.changeText(screen.getByLabelText('Tracking number (optional)'), ' AMZ123 ');
    await takePhoto();
    await submit();
    expect(mockPost).toHaveBeenCalledWith('/packages', {
      residentId: 'r1',
      courierName: 'Amazon',
      trackingNumber: 'AMZ123',
      photoUrl: 'https://cdn.example/parcel.jpg',
    });
    expect(router.back).toHaveBeenCalled();
  });

  it('"Other" asks for the courier’s name and sends it as typed', async () => {
    renderWith(<NewParcelScreen />);
    await pickFlat();
    fireEvent.press(screen.getByRole('radio', { name: 'Other' }));
    expect(screen.getByText('Still needed: courier name, photo')).toBeTruthy();
    fireEvent.changeText(screen.getByLabelText('Courier name'), ' Ekart ');
    await takePhoto();
    await submit();
    expect(mockPost).toHaveBeenCalledWith(
      '/packages',
      expect.objectContaining({ courierName: 'Ekart', trackingNumber: undefined }),
    );
  });

  it('a failed upload keeps the form and says so', async () => {
    mockUpload.mockRejectedValueOnce(new Error('Network Error'));
    renderWith(<NewParcelScreen />);
    await pickFlat();
    fireEvent.press(screen.getByRole('radio', { name: 'Amazon' }));
    await takePhoto();
    expect(screen.getByText('Photo upload failed')).toBeTruthy();
    expect(screen.getByText('Flat A-302')).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Amazon' }).props.accessibilityState).toMatchObject({
      checked: true,
    });
  });

  it('a failed send says so on the form and keeps everything', async () => {
    mockPost.mockRejectedValueOnce(new Error('Resident has left the society'));
    renderWith(<NewParcelScreen />);
    await pickFlat();
    fireEvent.press(screen.getByRole('radio', { name: 'Amazon' }));
    await takePhoto();
    await submit();
    expect(await screen.findByText('Parcel not logged')).toBeTruthy();
    expect(screen.getByText('Resident has left the society')).toBeTruthy();
    expect(router.back).not.toHaveBeenCalled();
    expect(screen.getByText('Flat A-302')).toBeTruthy();
  });
});
