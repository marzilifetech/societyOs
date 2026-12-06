/**
 * A new resident's ID documents: two numbers and three photos, uploaded
 * privately for the society office.
 *
 * What would make these fail: a check that merely failed read as "finish
 * home details first"; a send button that greys out without saying what is
 * missing; a failed upload that throws the photo away; a refused camera
 * answered with an alert and no way to the setting; photos uploaded where
 * anyone could read them; an alert at all.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Alert, Linking } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastHost } from '@marzi/ui-native';

jest.unmock('@tanstack/react-query');
const mockReplace = jest.fn();
jest.mock('expo-router', () => ({
  router: {
    push: jest.fn(),
    back: jest.fn(),
    replace: (...a: unknown[]) => mockReplace(...a),
    canGoBack: () => true,
  },
  useSegments: () => [],
  useFocusEffect: () => {},
  useLocalSearchParams: () => ({}),
}));
const mockGet = jest.fn();
const mockPost = jest.fn();
jest.mock('../src/lib/api', () => ({
  api: {
    get: (...a: unknown[]) => mockGet(...a),
    post: (...a: unknown[]) => mockPost(...a),
  },
}));
const mockUpload = jest.fn();
jest.mock('../src/lib/photo-upload', () => ({
  uploadViaMedia: (...a: unknown[]) => mockUpload(...a),
}));
const mockCameraPerm = jest.fn();
const mockLibraryPerm = jest.fn();
const mockLibrary = jest.fn();
jest.mock('expo-image-picker', () => ({
  MediaTypeOptions: { Images: 'Images' },
  requestCameraPermissionsAsync: () => mockCameraPerm(),
  requestMediaLibraryPermissionsAsync: () => mockLibraryPerm(),
  launchCameraAsync: jest.fn(),
  launchImageLibraryAsync: () => mockLibrary(),
}));

import OnboardingDocumentsScreen from '../app/(auth)/documents';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

let profile: Record<string, unknown> | Error;

function renderScreen() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={metrics}>
        <DesignSystemRoot fontsReady>
          <ToastHost>
            <OnboardingDocumentsScreen />
          </ToastHost>
        </DesignSystemRoot>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
}

const fromGallery = (what: string) =>
  fireEvent.press(screen.getByRole('button', { name: `${what}: choose from gallery` }));

/** Uploads resolve on later ticks; under a loaded full-suite run 1 s is not enough. */
const SLOW = { timeout: 8000 };
const uploaded = (n: number) =>
  waitFor(() => expect(screen.getAllByText('Uploaded')).toHaveLength(n), SLOW);

let alertSpy: jest.SpyInstance;
let settingsSpy: jest.SpyInstance;
let uploads: number;
beforeEach(() => {
  jest.clearAllMocks();
  alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  settingsSpy = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
  profile = { id: 'r1', documentsStatus: 'PENDING' };
  mockGet.mockImplementation(async (path: string) => {
    if (path !== '/residents/me') throw new Error(`unexpected ${path}`);
    if (profile instanceof Error) throw profile;
    return profile;
  });
  uploads = 0;
  mockUpload.mockImplementation(async () => {
    uploads += 1;
    return { publicUrl: null, s3Key: `kyc/${uploads}` };
  });
  mockCameraPerm.mockResolvedValue({ status: 'granted' });
  mockLibraryPerm.mockResolvedValue({ status: 'granted' });
  mockLibrary.mockResolvedValue({
    canceled: false,
    assets: [{ uri: 'file:///photo.jpg', mimeType: 'image/jpeg' }],
  });
  mockPost.mockResolvedValue({});
});
afterEach(() => {
  expect(alertSpy).not.toHaveBeenCalled();
  alertSpy.mockRestore();
  settingsSpy.mockRestore();
});

it('sends both numbers and the three photos, uploaded privately', async () => {
  renderScreen();

  fireEvent.changeText(await screen.findByLabelText('Aadhaar number'), '1234 5678 9012');
  fireEvent.changeText(screen.getByLabelText('PAN'), 'abcde1234f');
  fromGallery('Aadhaar photo');
  await uploaded(1);
  fromGallery('PAN card photo');
  await uploaded(2);
  fromGallery('Address proof');
  await uploaded(3);
  fireEvent.press(screen.getByRole('button', { name: 'Send documents' }));

  await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/(auth)/pending-approval'), SLOW);
  expect(mockPost).toHaveBeenCalledWith('/residents/documents', {
    aadhaarNumber: '123456789012',
    aadhaarUrl: 'kyc/1',
    panNumber: 'ABCDE1234F',
    panUrl: 'kyc/2',
    addressProofUrl: 'kyc/3',
  });
  for (const call of mockUpload.mock.calls) {
    expect(call[1]).toEqual(expect.objectContaining({ visibility: 'private' }));
  }
}, 30_000);

it('masks the Aadhaar number while it is not being typed', async () => {
  renderScreen();
  const field = await screen.findByLabelText('Aadhaar number');

  fireEvent(field, 'focus');
  fireEvent.changeText(field, '123456789012');
  expect(screen.getByLabelText('Aadhaar number').props.value).toBe('123456789012');
  fireEvent(screen.getByLabelText('Aadhaar number'), 'blur');
  expect(screen.getByLabelText('Aadhaar number').props.value).toBe('XXXX-XXXX-9012');
});

it('says what is missing, on each item', async () => {
  renderScreen();

  fireEvent.press(await screen.findByRole('button', { name: 'Send documents' }));

  expect(screen.getByText('Enter the 12 digits of your Aadhaar.')).toBeTruthy();
  expect(screen.getByText('Enter your PAN, like ABCDE1234F.')).toBeTruthy();
  expect(screen.getByText('Add a photo of your Aadhaar.')).toBeTruthy();
  expect(screen.getByText('Add a photo of your PAN card.')).toBeTruthy();
  expect(screen.getByText('Add a photo of your address proof.')).toBeTruthy();
  expect(mockPost).not.toHaveBeenCalled();
});

it('keeps a photo whose upload failed, and tries it again', async () => {
  mockUpload.mockRejectedValueOnce(new Error('Network request failed'));
  renderScreen();

  await screen.findByLabelText('Aadhaar number');
  fromGallery('Aadhaar photo');
  expect(
    await screen.findByText('Couldn’t reach the server. Check your internet and try again.'),
  ).toBeTruthy();

  fireEvent.press(screen.getByRole('link', { name: 'Try again' }));
  expect(await screen.findByText('Uploaded')).toBeTruthy();
  expect(mockUpload).toHaveBeenCalledTimes(2);
  expect(mockUpload.mock.calls[1][0]).toBe('file:///photo.jpg');
});

it('a refused camera says how to allow it, with no alert', async () => {
  mockCameraPerm.mockResolvedValue({ status: 'denied' });
  renderScreen();

  await screen.findByLabelText('Aadhaar number');
  fireEvent.press(screen.getByRole('button', { name: 'Aadhaar photo: take a photo' }));

  expect(await screen.findByText('Camera access is off')).toBeTruthy();
  fireEvent.press(screen.getByRole('link', { name: 'Open Settings' }));
  expect(settingsSpy).toHaveBeenCalled();
});

it('with no home details yet, leads to them', async () => {
  profile = Object.assign(new Error('Resident profile not found'), { status: 404 });
  renderScreen();

  fireEvent.press(await screen.findByRole('button', { name: 'Add home details' }));
  expect(mockReplace).toHaveBeenCalledWith('/(auth)/profile-setup');
});

it('a check that fails is not taken for missing home details', async () => {
  profile = Object.assign(new Error('Server error'), { status: 500 });
  renderScreen();

  expect(await screen.findByText('Your details could not be checked just now.')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Add home details' })).toBeNull();
});

it('can be skipped for now', async () => {
  renderScreen();

  fireEvent.press(await screen.findByRole('button', { name: 'Skip for now' }));
  expect(mockReplace).toHaveBeenCalledWith('/(auth)/pending-approval');
});
