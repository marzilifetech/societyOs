/**
 * Staff → Add Entry (the gate form), on the design system.
 *
 * What would make these fail: an entry sent without a flat, a name or a
 * photo; the guard not told what is still missing; the flat search not
 * finding a resident by name; a delivery's "Other" courier lost; a failed
 * lookup, upload or send shown as a modal to dismiss (or not at all) instead
 * of on the form; light-only colours at night.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Alert, StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { palettes } from '@marzi/tokens/native';

const mockScheme = { colorScheme: 'light' as 'light' | 'dark' };
jest.mock('nativewind', () => ({ useColorScheme: () => mockScheme }));

const mockGet = jest.fn();
const mockPost = jest.fn();
jest.mock('../src/lib/api', () => ({
  api: {
    get: (...args: unknown[]) => mockGet(...args),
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

import AddEntryScreen from '../app/entry/new';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

const FLATS = [
  {
    flatId: 'f1',
    block: 'A',
    number: '302',
    primaryResidentId: 'r1',
    primaryResidentName: 'Rohit Sharma',
  },
  {
    flatId: 'f2',
    block: 'B',
    number: '204',
    primaryResidentId: 'r2',
    primaryResidentName: 'Asha Rao',
  },
];

function renderForm() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={metrics}>
        <DesignSystemRoot fontsReady>
          <AddEntryScreen />
        </DesignSystemRoot>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
}

async function pickFlat(search: string, name: string) {
  fireEvent.press(screen.getByRole('button', { name: 'Pick a flat' }));
  const sheet = await screen.findByTestId('flat-sheet');
  fireEvent.changeText(within(sheet).getByLabelText('Search'), search);
  fireEvent.press(within(sheet).getByRole('radio', { name }));
}

async function takePhoto() {
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name: 'Take a photo' }));
  });
}

let alertSpy: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks();
  mockScheme.colorScheme = 'light';
  alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  mockGet.mockImplementation(async (url: string) => {
    if (url === '/staff/flats') return FLATS;
    throw new Error('No resident with that phone.');
  });
  mockCamera.mockResolvedValue({ canceled: false, assets: [{ uri: 'file:///shot.jpg' }] });
  mockUpload.mockResolvedValue({ publicUrl: 'https://cdn.example/entry.jpg' });
  mockPost.mockResolvedValue({ id: 'v9' });
});

it('says what is still needed before it can send', async () => {
  renderForm();
  const submit = screen.getByRole('button', { name: 'Submit entry' });
  expect(submit.props.accessibilityState).toMatchObject({ disabled: true });
  expect(screen.getByText('Still needed: flat, visitor name, photo')).toBeTruthy();
  await pickFlat('sharma', 'Flat A-302, Rohit Sharma');
  expect(screen.getByText('Still needed: visitor name, photo')).toBeTruthy();
});

it('finds a flat by the resident’s name and logs the entry', async () => {
  renderForm();
  await pickFlat('sharma', 'Flat A-302, Rohit Sharma');
  expect(screen.getByText('Flat A-302')).toBeTruthy();
  fireEvent.changeText(screen.getByLabelText('Visitor name'), ' Ravi Kumar ');
  await takePhoto();
  expect(screen.getByText('Uploaded')).toBeTruthy();
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name: 'Submit entry' }));
  });
  expect(mockPost).toHaveBeenCalledWith('/visitors/at-gate', {
    residentId: 'r1',
    name: 'Ravi Kumar',
    phone: undefined,
    purpose: undefined,
    type: 'GUEST',
    deliveryPartner: undefined,
    photoUrl: 'https://cdn.example/entry.jpg',
  });
  expect(router.replace).toHaveBeenCalledWith('/entry/awaiting/v9');
  // A guest is still a plain guest: no kind, no vehicle.
  expect(mockPost.mock.calls[0][1].entryKind).toBeUndefined();
  expect(mockPost.mock.calls[0][1].vehicleNo).toBeUndefined();
});

it('sends a courier not on the list as "Other"', async () => {
  renderForm();
  await pickFlat('204', 'Flat B-204, Asha Rao');
  fireEvent.changeText(screen.getByLabelText('Visitor name'), 'Delivery person');
  fireEvent.press(screen.getByRole('radio', { name: 'Delivery' }));
  fireEvent.press(screen.getByRole('button', { name: 'Pick a delivery partner' }));
  const sheet = await screen.findByTestId('partner-sheet');
  fireEvent.press(within(sheet).getByRole('radio', { name: 'Other' }));
  fireEvent.changeText(screen.getByLabelText('Courier name'), 'Ekart');
  await takePhoto();
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name: 'Submit entry' }));
  });
  expect(mockPost).toHaveBeenCalledWith(
    '/visitors/at-gate',
    expect.objectContaining({ type: 'DELIVERY', deliveryPartner: 'Other: Ekart' }),
  );
});

it('shows a failed resident lookup on the form', async () => {
  renderForm();
  const phone = screen.getByLabelText('Resident’s phone');
  fireEvent.changeText(phone, '98765');
  await act(async () => {
    fireEvent(phone, 'blur');
  });
  expect(await screen.findByText('No resident with that phone.')).toBeTruthy();
  expect(alertSpy).not.toHaveBeenCalled();
});

it('shows a failed upload or send on the form, not in a pop-up', async () => {
  mockUpload.mockRejectedValueOnce(new Error('Network Error'));
  renderForm();
  await pickFlat('sharma', 'Flat A-302, Rohit Sharma');
  fireEvent.changeText(screen.getByLabelText('Visitor name'), 'Ravi Kumar');
  await takePhoto();
  expect(screen.getByText('Photo upload failed')).toBeTruthy();

  await takePhoto();
  mockPost.mockRejectedValueOnce(new Error('Resident has left the society'));
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name: 'Submit entry' }));
  });
  expect(await screen.findByText('Entry not sent')).toBeTruthy();
  expect(screen.getByText('Resident has left the society')).toBeTruthy();
  expect(alertSpy).not.toHaveBeenCalled();
});

it('draws from the dark palette at night', () => {
  mockScheme.colorScheme = 'dark';
  renderForm();
  const bg = StyleSheet.flatten(screen.getByTestId('staff-add-entry').props.style).backgroundColor;
  expect(bg).toBe(palettes.dark.background);
});

describe('cab, service and daily help', () => {
  async function startEntry(kind: string) {
    renderForm();
    await pickFlat('sharma', 'Flat A-302, Rohit Sharma');
    fireEvent.changeText(screen.getByLabelText('Visitor name'), 'Ravi Verma');
    fireEvent.press(screen.getByRole('radio', { name: kind }));
    await takePhoto();
  }
  async function submit() {
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Submit entry' }));
    });
  }

  it('offers all five kinds of visit', () => {
    renderForm();
    for (const kind of ['Guest', 'Delivery', 'Cab', 'Service', 'Daily help']) {
      expect(screen.getByRole('radio', { name: kind })).toBeTruthy();
    }
  });

  it('Cab asks for the vehicle number (and the company), and sends them', async () => {
    await startEntry('Cab');
    expect(screen.queryByLabelText('Purpose of visit (optional)')).toBeNull();
    expect(screen.getByText('Still needed: vehicle number')).toBeTruthy();
    fireEvent.changeText(screen.getByLabelText('Cab company (optional)'), ' Uber ');
    fireEvent.changeText(screen.getByLabelText('Vehicle number'), 'ka 01 ab 1234');
    await submit();
    expect(mockPost).toHaveBeenCalledWith(
      '/visitors/at-gate',
      expect.objectContaining({
        type: 'GUEST',
        entryKind: 'CAB',
        purpose: 'Uber',
        vehicleNo: 'KA01AB1234',
        deliveryPartner: undefined,
      }),
    );
  });

  it('Service asks what the service is, and sends it', async () => {
    await startEntry('Service');
    expect(screen.getByText('Still needed: what service')).toBeTruthy();
    fireEvent.changeText(screen.getByLabelText('What service?'), 'Plumber');
    await submit();
    expect(mockPost).toHaveBeenCalledWith(
      '/visitors/at-gate',
      expect.objectContaining({ type: 'GUEST', entryKind: 'SERVICE', purpose: 'Plumber' }),
    );
  });

  it('Daily help asks for their role, and sends it', async () => {
    await startEntry('Daily help');
    expect(screen.getByText('Still needed: their role')).toBeTruthy();
    fireEvent.changeText(screen.getByLabelText('Their role'), 'Cook');
    await submit();
    expect(mockPost).toHaveBeenCalledWith(
      '/visitors/at-gate',
      expect.objectContaining({ type: 'GUEST', entryKind: 'DAILY_HELP', purpose: 'Cook' }),
    );
  });

  it('a purpose typed before switching to a kind is not sent as the company or role', async () => {
    renderForm();
    await pickFlat('sharma', 'Flat A-302, Rohit Sharma');
    fireEvent.changeText(screen.getByLabelText('Visitor name'), 'Ravi Verma');
    fireEvent.changeText(screen.getByLabelText('Purpose of visit (optional)'), 'Party');
    fireEvent.press(screen.getByRole('radio', { name: 'Cab' }));
    fireEvent.changeText(screen.getByLabelText('Vehicle number'), 'KA01AB1234');
    await takePhoto();
    await submit();
    expect(mockPost.mock.calls[0][1].purpose).toBeUndefined();
  });
});
