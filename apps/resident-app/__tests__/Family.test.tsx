/**
 * Your family members: the list, and the way to add, change or remove one.
 *
 * What would make these fail: a member that cannot be opened (there was no
 * way to change or remove one); a blood group shown as a bare red "B+"; an
 * emergency contact marked only by a red "SOS" tag; a load failure shown as
 * no family.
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

import FamilyScreen from '../app/family';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

const MEMBERS = [
  {
    id: 'f1',
    name: 'Ravi Kumar',
    relationship: 'Son',
    phone: '98765 43210',
    bloodGroup: 'B+',
    isEmergencyContact: true,
  },
  { id: 'f2', name: 'Meera Kumar', relationship: 'Spouse', isEmergencyContact: false },
];

function renderFamily() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={metrics}>
        <DesignSystemRoot fontsReady>
          <ToastHost>
            <FamilyScreen />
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
  mockGet.mockResolvedValue(MEMBERS);
});
afterEach(() => {
  expect(alertSpy).not.toHaveBeenCalled();
  alertSpy.mockRestore();
});

it('reads each member as one button that opens them', async () => {
  renderFamily();

  const ravi = await screen.findByRole('button', {
    name: 'Ravi Kumar, Son · Blood group B+ · Emergency contact',
  });
  expect(mockGet).toHaveBeenCalledWith('/family-members');
  expect(screen.getByRole('button', { name: 'Meera Kumar, Spouse' })).toBeTruthy();

  fireEvent.press(ravi);
  expect(mockPush).toHaveBeenCalledWith('/family/f1');
});

it('adds from the footer', async () => {
  renderFamily();
  await screen.findByText('Ravi Kumar');
  fireEvent.press(screen.getByRole('button', { name: 'Add a family member' }));
  expect(mockPush).toHaveBeenCalledWith('/family/add');
});

it('says when no one is added, with the way to add', async () => {
  mockGet.mockResolvedValue([]);
  renderFamily();

  expect(await screen.findByText('No family members yet')).toBeTruthy();
  fireEvent.press(screen.getByRole('button', { name: 'Add a family member' }));
  expect(mockPush).toHaveBeenCalledWith('/family/add');
});

it('shows a load failure as one, and tries again', async () => {
  mockGet.mockRejectedValueOnce(new Error('Network down'));
  renderFamily();

  fireEvent.press(await screen.findByRole('button', { name: 'Try again' }));
  expect(await screen.findByText('Ravi Kumar')).toBeTruthy();
});
