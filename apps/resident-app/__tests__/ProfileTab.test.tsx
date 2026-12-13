/**
 * The Profile tab: who the resident is, their KYC documents (read-only),
 * quick links, the two switches that matter (larger text, directory
 * listing) and sign out.
 *
 * What would make these fail: a profile that did not load shown as
 * "Resident" with no way to retry; a document load failure shown as "upload
 * your documents" (they are uploaded, the request failed); a directory
 * switch whose failed save pops an alert, or leaves the switch claiming a
 * setting the server never took; sign-out behind a blocking alert; switches
 * a screen reader announces as "toggle. Currently on" instead of by name.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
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

import ProfileScreen from '../app/(tabs)/profile';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';
import { useAccessibilityStore } from '../src/store/accessibility.store';
import { useAuthStore } from '../src/store/auth.store';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

const PROFILE = {
  type: 'OWNER',
  showInDirectory: false,
  flat: { block: 'B', number: '204' },
  user: { name: 'Asha Rao', phone: '+919800000001' },
};
const DOCS = {
  status: 'VERIFIED',
  aadhaarLast4: '4321',
  aadhaarUrl: 'https://files.example/a.jpg',
  panNumber: 'ABCDE1234F',
  panUrl: 'https://files.example/p.jpg',
  idProofUrl: null,
  addressProofUrl: null,
};

let docs: () => Promise<unknown>;
let profile: () => Promise<unknown>;

function renderProfile() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={metrics}>
        <DesignSystemRoot fontsReady>
          <ToastHost>
            <ProfileScreen />
          </ToastHost>
        </DesignSystemRoot>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
}

const sw = (name: string) => screen.getByRole('switch', { name });

let alertSpy: jest.SpyInstance;
const clearAuth = jest.fn().mockResolvedValue(undefined);
beforeEach(() => {
  jest.clearAllMocks();
  profile = () => Promise.resolve(PROFILE);
  docs = () => Promise.resolve(DOCS);
  mockGet.mockImplementation((path: string) => (path === '/residents/me' ? profile() : docs()));
  mockPatch.mockResolvedValue(undefined);
  alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  useAccessibilityStore.setState({ seniorMode: false });
  useAuthStore.setState({ user: { id: 'u1', name: 'Asha Rao' } as never, clearAuth });
});

it('shows who is signed in, and opens their details from there', async () => {
  renderProfile();
  expect(await screen.findByText('Asha Rao')).toBeTruthy();
  expect(screen.getByText('Flat B-204 · Owner')).toBeTruthy();
  fireEvent.press(screen.getByRole('button', { name: 'Edit your personal details' }));
  expect(mockPush).toHaveBeenCalledWith('/profile/edit');
});

it('the Events row opens Marzi events', async () => {
  renderProfile();
  await screen.findByText('Asha Rao');
  fireEvent.press(screen.getByText('Events'));
  // The app shows Marzi's events only; the society list is gone.
  expect(mockPush).toHaveBeenCalledWith('/(tabs)/marzi');
  expect(mockPush).not.toHaveBeenCalledWith('/events');
});

it('a profile that did not load says so and offers a retry', async () => {
  profile = () => Promise.reject(new Error('Network Error'));
  renderProfile();
  expect(await screen.findByRole('button', { name: 'Try again' })).toBeTruthy();
  expect(screen.queryByText('Resident')).toBeNull();
});

it('uploaded documents show masked, with their review status', async () => {
  renderProfile();
  expect(await screen.findByText('XXXX-XXXX-4321')).toBeTruthy();
  expect(screen.getByText('Verified')).toBeTruthy();
});

it('no documents yet nudges to upload; a failed load is an error, not a nudge', async () => {
  docs = () => Promise.reject(Object.assign(new Error('Not found'), { status: 404 }));
  const first = renderProfile();
  fireEvent.press(await screen.findByRole('button', { name: /^Upload your identity documents/ }));
  expect(mockPush).toHaveBeenCalledWith('/(auth)/documents');
  first.unmount();

  docs = () => Promise.reject(Object.assign(new Error('Server error'), { status: 500 }));
  renderProfile();
  expect(await screen.findByText(/documents could not be loaded/)).toBeTruthy();
  expect(screen.queryByRole('button', { name: /^Upload your identity documents/ })).toBeNull();
});

it('larger text is one named switch that reaches the app-wide setting', async () => {
  renderProfile();
  await screen.findByText('Asha Rao');
  fireEvent.press(sw('Larger text and buttons'));
  expect(useAccessibilityStore.getState().seniorMode).toBe(true);
});

it('a failed directory change puts the switch back and says so, without an alert', async () => {
  mockPatch.mockRejectedValueOnce(new Error('Network Error'));
  renderProfile();
  await screen.findByText('Asha Rao');
  await act(async () => {
    fireEvent.press(sw('Show me in the society directory'));
  });
  expect(mockPatch).toHaveBeenCalledWith('/residents/me/directory-visibility', { visible: true });
  expect(await screen.findByText(/Not saved/)).toBeTruthy();
  expect(sw('Show me in the society directory').props.accessibilityState).toMatchObject({
    checked: false,
  });
  expect(alertSpy).not.toHaveBeenCalled();
});

it('sign out asks first, in the app, and then signs out', async () => {
  renderProfile();
  await screen.findByText('Asha Rao');
  fireEvent.press(screen.getByRole('button', { name: /^Sign out/ }));
  expect(alertSpy).not.toHaveBeenCalled();
  expect(clearAuth).not.toHaveBeenCalled();
  await act(async () => {
    fireEvent.press(
      within(screen.getByTestId('sign-out-dialog')).getByRole('button', { name: 'Sign out' }),
    );
  });
  expect(clearAuth).toHaveBeenCalled();
  expect(mockReplace).toHaveBeenCalledWith('/(auth)/society-select');
});
