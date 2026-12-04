/**
 * Staff → Profile → Emergency contact → Edit.
 *
 * The edit sheet mounts with the screen — while the saved contact is still
 * loading, as on every cold start — and took its fields once, from nothing.
 * "Edit" opened with empty fields, and Save wrote the empty form over the
 * saved contact: the guard's emergency contact was lost.
 *
 * What would make these fail: the sheet reading its fields only when it
 * mounts; Save allowed with no name or no phone.
 */
import { fireEvent, render } from '@testing-library/react-native';

let mockEmergency: unknown;
jest.mock('@tanstack/react-query', () => ({
  useQuery: ({ queryKey }: { queryKey: unknown[] }) => ({
    data: queryKey[0] === 'staff-emergency' ? mockEmergency : undefined,
    isLoading: false,
    refetch: jest.fn(),
  }),
  useMutation: () => ({ mutate: jest.fn(), isPending: false }),
  useQueryClient: () => ({ invalidateQueries: jest.fn() }),
}));
jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);
const mockPut = jest.fn();
jest.mock('../src/lib/api', () => ({
  api: { get: jest.fn(), put: (...args: unknown[]) => mockPut(...args) },
}));
jest.mock('../src/lib/notifications', () => ({ unregisterDeviceToken: jest.fn() }));
jest.mock('../src/lib/photo-upload', () => ({ uploadViaMedia: jest.fn() }));
jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));
jest.mock('expo-image-manipulator', () => ({ manipulateAsync: jest.fn(), SaveFormat: {} }));
jest.mock('../src/store/auth.store', () => ({
  useAuthStore: () => ({ user: { id: 'u1', name: 'Ramesh', role: 'STAFF' }, clearAuth: jest.fn() }),
}));

import ProfileScreen from '../app/(tabs)/profile';

const SAVED = { name: 'Sunita', phone: '9876543210', relation: 'Wife' };

beforeEach(() => {
  mockPut.mockReset();
});

it('Edit opens with the saved contact, even when it loaded after the screen', () => {
  mockEmergency = undefined; // still loading when the screen (and the sheet) mount
  const screen = render(<ProfileScreen />);
  mockEmergency = SAVED;
  screen.rerender(<ProfileScreen />);

  fireEvent.press(screen.getByText('common.edit'));

  expect(screen.getByPlaceholderText('Full name').props.value).toBe('Sunita');
  expect(screen.getByPlaceholderText('Phone number').props.value).toBe('9876543210');
  expect(screen.getByPlaceholderText('Spouse, parent…').props.value).toBe('Wife');
});

it('Save stays off while the name or phone is empty — a blank form never overwrites the contact', () => {
  mockEmergency = SAVED;
  const screen = render(<ProfileScreen />);
  fireEvent.press(screen.getByText('common.edit'));

  fireEvent.changeText(screen.getByPlaceholderText('Full name'), '  ');
  fireEvent.press(screen.getByText('Save'));
  expect(mockPut).not.toHaveBeenCalled();
  expect(screen.getByLabelText('Save emergency contact').props.accessibilityState?.disabled).toBe(
    true,
  );
});
