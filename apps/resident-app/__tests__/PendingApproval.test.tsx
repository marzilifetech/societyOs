/**
 * Waiting for the society office to let a new resident in.
 *
 * What would make these fail: a check that merely failed read as "no
 * profile", sending someone who has already filled it in to fill it in
 * again; documents asked for before the home details they hang on, or after
 * they are in; a rejection without the office's reason; an approved
 * resident left waiting; "use another number" not signing out.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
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
  useLocalSearchParams: () => ({}),
}));
const mockGet = jest.fn();
jest.mock('../src/lib/api', () => ({
  api: { get: (...args: unknown[]) => mockGet(...args) },
}));

import PendingApprovalScreen from '../app/(auth)/pending-approval';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';
import { useAuthStore } from '../src/store/auth.store';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

const notFound = () => Object.assign(new Error('Resident profile not found'), { status: 404 });
const profile = (documentsStatus: string) => ({
  id: 'r1',
  type: 'OWNER',
  documentsStatus,
  flat: { block: 'A', number: '101' },
  user: { name: 'Asha Rao' },
});

let me: Record<string, unknown>;
let resident: Record<string, unknown> | Error;

function renderScreen() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={metrics}>
        <DesignSystemRoot fontsReady>
          <ToastHost>
            <PendingApprovalScreen />
          </ToastHost>
        </DesignSystemRoot>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
}

let alertSpy: jest.SpyInstance;
const mockClearAuth = jest.fn().mockResolvedValue(undefined);
beforeEach(() => {
  jest.clearAllMocks();
  alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  useAuthStore.setState({
    user: { id: 'u1', name: 'Asha Rao', status: 'PENDING' } as never,
    clearAuth: mockClearAuth,
  });
  me = { id: 'u1', name: 'Asha Rao', phone: '+919800000001', status: 'PENDING' };
  resident = notFound();
  mockGet.mockImplementation(async (path: string) => {
    if (path === '/auth/me') return me;
    if (path === '/residents/me') {
      if (resident instanceof Error) throw resident;
      return resident;
    }
    throw new Error(`unexpected ${path}`);
  });
});
afterEach(() => {
  expect(alertSpy).not.toHaveBeenCalled();
  alertSpy.mockRestore();
});

it('with no home details yet, leads to adding them first', async () => {
  renderScreen();

  fireEvent.press(await screen.findByRole('button', { name: 'Add home details' }));
  expect(mockPush).toHaveBeenCalledWith('/(auth)/profile-setup');
  expect(screen.queryByRole('button', { name: 'Upload ID documents' })).toBeNull();
});

it('with home details in, asks for the documents, and shows the home', async () => {
  resident = profile('PENDING');
  renderScreen();

  expect(await screen.findByText('Flat A-101')).toBeTruthy();
  expect(screen.getByText('Owner')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Add home details' })).toBeNull();
  fireEvent.press(screen.getByRole('button', { name: 'Upload ID documents' }));
  expect(mockPush).toHaveBeenCalledWith('/(auth)/documents');
});

it('with documents in, there is nothing to do but wait', async () => {
  resident = profile('UPLOADED');
  renderScreen();

  expect(await screen.findByText('Flat A-101')).toBeTruthy();
  expect(screen.getByText('What happens next')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Upload ID documents' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Add home details' })).toBeNull();
});

it('a turned-down application gives the office’s reason', async () => {
  me = { ...me, status: 'REJECTED', adminNote: 'The flat number does not match our records.' };
  resident = profile('UPLOADED');
  renderScreen();

  expect(await screen.findByText('Not approved')).toBeTruthy();
  expect(screen.getByText('The flat number does not match our records.')).toBeTruthy();
  expect(screen.queryByText('What happens next')).toBeNull();
});

it('an approved resident with a home goes straight in', async () => {
  me = { ...me, status: 'ACTIVE' };
  resident = profile('VERIFIED');
  renderScreen();

  await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/(tabs)'));
});

it('a check that fails is not taken for a missing profile', async () => {
  resident = Object.assign(new Error('Server error'), { status: 500 });
  renderScreen();

  expect(await screen.findByText('Your details could not be checked just now.')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Add home details' })).toBeNull();
});

it('"use another number" signs out and starts again', async () => {
  renderScreen();

  fireEvent.press(await screen.findByRole('button', { name: 'Use another number' }));
  await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/(auth)/society-select'));
  expect(mockClearAuth).toHaveBeenCalled();
});
