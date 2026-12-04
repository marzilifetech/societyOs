/**
 * Staff → Notifications. Tapping a row goes where the shared route table
 * says — the same place a lockscreen tap goes. The inbox kept its own copy of
 * the table, which sent an SOS to /help-requests/<alertId>: a screen that
 * looks the alert up as a help request and says "Help request not found".
 *
 * What would make this fail: the inbox routing on its own again; an SOS row
 * opening anything but the active-SOS screen on that alert.
 */
import { fireEvent, render, screen } from '@testing-library/react-native';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  router: { push: (...args: unknown[]) => mockPush(...args), back: jest.fn() },
  useFocusEffect: jest.fn(),
}));

const mockSosRow = {
  id: 'n1',
  type: 'emergency_sos',
  title: 'SOS Alert!',
  body: 'Flat A-402 needs help',
  createdAt: new Date().toISOString(),
  readAt: new Date().toISOString(),
  data: { type: 'SOS_TRIGGERED', entityId: 'a1', alertId: 'a1' },
};

jest.mock('@tanstack/react-query', () => ({
  useInfiniteQuery: () => ({
    data: { pages: [{ items: [mockSosRow], nextCursor: null }] },
    isLoading: false,
    isError: false,
    isRefetching: false,
    hasNextPage: false,
    isFetchingNextPage: false,
    fetchNextPage: jest.fn(),
    refetch: jest.fn(),
  }),
  useMutation: () => ({ mutate: jest.fn(), isPending: false }),
  useQueryClient: () => ({ invalidateQueries: jest.fn(), setQueryData: jest.fn() }),
}));
jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);
jest.mock('../src/lib/api', () => ({ api: { get: jest.fn(), patch: jest.fn(), post: jest.fn() } }));

import NotificationsScreen from '../app/notifications';

it('an SOS row opens the active-SOS screen on that alert', () => {
  render(<NotificationsScreen />);

  fireEvent.press(screen.getByText('SOS Alert!'));

  expect(mockPush).toHaveBeenCalledWith('/sos/alerts?focus=a1');
});
