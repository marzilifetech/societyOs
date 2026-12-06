/**
 * A new resident's home details, sent to the society office for approval.
 *
 * What would make these fail: a send button that only greys out without
 * saying what is missing (consent most of all); a flat list that failed to
 * load opening as "no flats match"; an emergency number nobody can call, or
 * an email that is not one, sent anyway; the chosen flat not sent; an alert.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';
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

import ProfileSetupScreen from '../app/(auth)/profile-setup';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';
import { useAuthStore } from '../src/store/auth.store';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

const FLATS = [
  { id: 'f1', block: 'A', floor: 1, number: '101' },
  { id: 'f2', block: 'B', floor: 3, number: '302' },
];

function renderScreen() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={metrics}>
        <DesignSystemRoot fontsReady>
          <ToastHost>
            <ProfileSetupScreen />
          </ToastHost>
        </DesignSystemRoot>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
}

async function chooseFlat(search: string, name: string) {
  fireEvent.press(await screen.findByRole('button', { name: 'Choose your flat' }));
  fireEvent.changeText(screen.getByLabelText('Find your flat'), search);
  fireEvent.press(screen.getByRole('radio', { name }));
}

let alertSpy: jest.SpyInstance;
const mockUpdateUser = jest.fn().mockResolvedValue(undefined);
beforeEach(() => {
  jest.clearAllMocks();
  alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  useAuthStore.setState({
    societyId: 'soc1',
    user: {
      id: 'u1',
      name: 'Asha Rao',
      phone: '+919800000001',
      role: 'RESIDENT',
      status: 'PENDING',
    },
    updateUser: mockUpdateUser,
  });
  mockGet.mockImplementation(async (path: string) => {
    if (path === '/societies/soc1/flats') return FLATS;
    throw new Error(`unexpected ${path}`);
  });
  mockPost.mockResolvedValue({ user: { name: 'Asha Rao', status: 'PENDING' } });
});
afterEach(() => {
  expect(alertSpy).not.toHaveBeenCalled();
  alertSpy.mockRestore();
});

it('sends the details, with the flat found by searching', async () => {
  renderScreen();

  await chooseFlat('b-302', 'Flat B-302, floor 3');
  expect(screen.getByRole('button', { name: 'Flat B-302, floor 3. Change' })).toBeTruthy();
  fireEvent.press(screen.getByRole('radio', { name: 'Tenant' }));
  fireEvent.changeText(screen.getByLabelText('Their name'), ' Ravi Rao ');
  fireEvent.changeText(screen.getByLabelText('Their mobile number'), '98450 12345');
  fireEvent.press(screen.getByRole('switch', { name: 'I agree to Marzi using these details' }));
  fireEvent.press(screen.getByRole('button', { name: 'Send for approval' }));

  await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/(auth)/documents'));
  expect(mockPost).toHaveBeenCalledWith('/residents/onboard', {
    name: 'Asha Rao',
    flatId: 'f2',
    type: 'TENANT',
    emergencyContactName: 'Ravi Rao',
    emergencyContactPhone: '98450 12345',
    consentAccepted: true,
  });
  expect(mockUpdateUser).toHaveBeenCalledWith({ name: 'Asha Rao', status: 'PENDING' });
});

it('says on each field what is missing, consent included', async () => {
  renderScreen();
  await screen.findByRole('button', { name: 'Choose your flat' });

  fireEvent.changeText(screen.getByLabelText('Your full name'), ' ');
  fireEvent.press(screen.getByRole('button', { name: 'Send for approval' }));

  expect(screen.getByText('Enter your full name.')).toBeTruthy();
  expect(screen.getByText('Choose your flat.')).toBeTruthy();
  expect(screen.getByText('Please agree to continue.')).toBeTruthy();
  expect(mockPost).not.toHaveBeenCalled();
});

it('catches a number nobody can call and an email that is not one', async () => {
  renderScreen();

  await chooseFlat('a', 'Flat A-101, floor 1');
  fireEvent.changeText(screen.getByLabelText('Email (optional)'), 'asha@');
  fireEvent.changeText(screen.getByLabelText('Their mobile number'), '12345');
  fireEvent.press(screen.getByRole('switch', { name: 'I agree to Marzi using these details' }));
  fireEvent.press(screen.getByRole('button', { name: 'Send for approval' }));

  expect(screen.getByText('Enter an email like name@example.com.')).toBeTruthy();
  expect(screen.getByText('Enter a 10-digit mobile number.')).toBeTruthy();
  expect(mockPost).not.toHaveBeenCalled();
});

it('flats that would not load say so, and try again', async () => {
  mockGet.mockRejectedValueOnce(new Error('Network request failed'));
  renderScreen();

  expect(await screen.findByText('The flats could not be loaded.')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Choose your flat' })).toBeNull();
  fireEvent.press(screen.getByRole('link', { name: 'Try again' }));
  expect(await screen.findByRole('button', { name: 'Choose your flat' })).toBeTruthy();
});

it('a send that fails says so and keeps everything', async () => {
  mockPost.mockRejectedValue(new Error('No connection.'));
  renderScreen();

  await chooseFlat('a-101', 'Flat A-101, floor 1');
  fireEvent.press(screen.getByRole('switch', { name: 'I agree to Marzi using these details' }));
  fireEvent.press(screen.getByRole('button', { name: 'Send for approval' }));

  expect(await screen.findByText('Not sent')).toBeTruthy();
  expect(screen.getByLabelText('Your full name').props.value).toBe('Asha Rao');
  expect(mockReplace).not.toHaveBeenCalled();
});
