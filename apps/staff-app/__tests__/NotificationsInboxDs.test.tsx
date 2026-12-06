/**
 * Staff → Notifications inbox, on the design system.
 *
 * What would make these fail: unread carried by colour alone (a dot and a
 * tint) instead of words; opening a row not marking it read; the Unread tab
 * not filtering; "mark all read" failing silently; a failed load without a
 * retry; light-only colours at night (the inbox hard-coded a pale blue for
 * unread rows, which glared in dark mode).
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Alert, StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { palettes } from '@marzi/tokens/native';
import { ToastHost } from '@marzi/ui-native';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
  Stack: { Screen: () => null },
  useFocusEffect: jest.fn(),
}));
jest.mock('expo-notifications', () => ({ setBadgeCountAsync: jest.fn(async () => true) }));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (k: string, d?: string) => d ?? k,
    i18n: { language: 'en' },
  }),
  initReactI18next: { type: '3rdParty', init: jest.fn() },
}));
const mockScheme = { colorScheme: 'light' as 'light' | 'dark' };
jest.mock('nativewind', () => ({ useColorScheme: () => mockScheme }));
const mockGet = jest.fn();
const mockPatch = jest.fn();
jest.mock('../src/lib/api', () => ({
  api: {
    get: (...args: unknown[]) => mockGet(...args),
    patch: (...args: unknown[]) => mockPatch(...args),
  },
}));

import NotificationsScreen from '../app/notifications';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

function renderInbox() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={metrics}>
        <DesignSystemRoot fontsReady>
          <ToastHost>
            <NotificationsScreen />
          </ToastHost>
        </DesignSystemRoot>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
}

const now = new Date().toISOString();
const row = (id: string, title: string, readAt: string | null, type = 'staff_tasks') => ({
  id,
  category: type,
  type,
  title,
  body: 'Flat B-204',
  data: { type: 'TASK_ASSIGNED', entityId: `t-${id}` },
  createdAt: now,
  readAt,
});

let alertSpy: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks();
  mockScheme.colorScheme = 'light';
  mockGet.mockResolvedValue({
    items: [row('n1', 'New task: plumbing', null), row('n2', 'Leave approved', now, 'leave')],
    nextCursor: null,
  });
  mockPatch.mockResolvedValue({});
  alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});

it('says which rows are unread in words, and opening one marks it read', async () => {
  renderInbox();
  expect(await screen.findByText('New task: plumbing')).toBeTruthy();
  expect(screen.getByText('Today')).toBeTruthy();
  const unread = screen.getByRole('button', { name: /^Unread\. New task: plumbing/ });
  expect(within(unread).getByText('New')).toBeTruthy();
  expect(screen.getByRole('button', { name: /^Leave approved/ })).toBeTruthy();

  await act(async () => {
    fireEvent.press(unread);
  });
  expect(mockPatch).toHaveBeenCalledWith('/notifications/n1/read', {});
  expect(router.push).toHaveBeenCalledWith('/tasks/t-n1');
});

it('the Unread tab shows only unread rows', async () => {
  renderInbox();
  await screen.findByText('Leave approved');
  fireEvent.press(screen.getByRole('tab', { name: 'Unread' }));
  expect(screen.queryByText('Leave approved')).toBeNull();
  expect(screen.getByText('New task: plumbing')).toBeTruthy();
});

it('says so when "mark all read" fails, without a pop-up', async () => {
  mockPatch.mockRejectedValueOnce(new Error('Network Error'));
  renderInbox();
  await screen.findByText('New task: plumbing');
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name: 'Mark all read' }));
  });
  expect(mockPatch).toHaveBeenCalledWith('/notifications/read-all', {});
  expect(await screen.findByText(/Couldn’t mark them read/)).toBeTruthy();
  expect(alertSpy).not.toHaveBeenCalled();
});

it('offers a retry when the inbox could not be loaded', async () => {
  mockGet.mockRejectedValue(new Error('Network Error'));
  renderInbox();
  expect(await screen.findByText('Network Error')).toBeTruthy();
  expect(screen.getByRole('button', { name: /Try again/ })).toBeTruthy();
});

it('draws from the dark palette at night', async () => {
  mockScheme.colorScheme = 'dark';
  renderInbox();
  await screen.findByText('New task: plumbing');
  const bg = StyleSheet.flatten(
    screen.getByTestId('staff-notifications').props.style,
  ).backgroundColor;
  expect(bg).toBe(palettes.dark.background);
});
