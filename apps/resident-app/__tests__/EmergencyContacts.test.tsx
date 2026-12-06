/**
 * Emergency contacts: family marked as emergency contacts, the society's
 * numbers, then the national ones — each a single tap to call.
 *
 * What would make these fail: family marked "emergency contact" appearing
 * nowhere (the switch promised an SOS contact and nothing read it); a call
 * row a screen reader cannot tell calls whom; a failed call shown in an
 * alert; the society's numbers failing to load with no way to try again.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Alert, Linking } from 'react-native';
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

import EmergencyContactsScreen from '../app/security';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

const SOCIETY = {
  config: { emergencyContacts: [{ label: 'Security desk', phone: '080 4000 1234' }] },
};
let family: unknown[];
let societyFails: boolean;

function renderContacts() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={metrics}>
        <DesignSystemRoot fontsReady>
          <ToastHost>
            <EmergencyContactsScreen />
          </ToastHost>
        </DesignSystemRoot>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
}

let alertSpy: jest.SpyInstance;
let openSpy: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks();
  alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  openSpy = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  societyFails = false;
  family = [
    {
      id: 'f1',
      name: 'Ravi Kumar',
      relationship: 'Son',
      phone: '98765 43210',
      isEmergencyContact: true,
    },
    { id: 'f2', name: 'Meera Kumar', relationship: 'Spouse', isEmergencyContact: false },
  ];
  mockGet.mockImplementation(async (path: string) => {
    if (path === '/family-members') return family;
    if (path === '/residents/society/emergency-contacts') {
      if (societyFails) throw new Error('Network down');
      return SOCIETY;
    }
    throw new Error(`unexpected ${path}`);
  });
});
afterEach(() => {
  expect(alertSpy).not.toHaveBeenCalled();
  alertSpy.mockRestore();
  openSpy.mockRestore();
});

it('lists family marked as emergency contacts first, and calls them', async () => {
  renderContacts();

  const ravi = await screen.findByRole('button', { name: 'Call Ravi Kumar (Son), 98765 43210' });
  expect(screen.queryByText(/Meera Kumar/)).toBeNull();

  fireEvent.press(ravi);
  expect(openSpy).toHaveBeenCalledWith('tel:9876543210');
});

it('calls the society and the national numbers', async () => {
  renderContacts();

  fireEvent.press(await screen.findByRole('button', { name: 'Call Security desk, 080 4000 1234' }));
  expect(openSpy).toHaveBeenCalledWith('tel:08040001234');
  fireEvent.press(screen.getByRole('button', { name: 'Call Emergency (all services), 112' }));
  expect(openSpy).toHaveBeenCalledWith('tel:112');
});

it('offers to add family when none is an emergency contact', async () => {
  family = [];
  renderContacts();

  fireEvent.press(await screen.findByRole('button', { name: /^Add family to call/ }));
  expect(mockPush).toHaveBeenCalledWith('/family');
});

it('says a call could not start, with the number to dial', async () => {
  openSpy.mockRejectedValueOnce(new Error('no dialer'));
  renderContacts();

  fireEvent.press(
    await screen.findByRole('button', { name: 'Call Emergency (all services), 112' }),
  );
  expect(await screen.findByText('Could not start the call. Please dial 112.')).toBeTruthy();
});

it('offers a retry when the society’s numbers do not load', async () => {
  societyFails = true;
  renderContacts();

  const retry = await screen.findByRole('button', { name: 'Try again' });
  // The national numbers are still there to call.
  expect(screen.getByRole('button', { name: 'Call Ambulance, 108' })).toBeTruthy();

  societyFails = false;
  fireEvent.press(retry);
  expect(
    await screen.findByRole('button', { name: 'Call Security desk, 080 4000 1234' }),
  ).toBeTruthy();
});
