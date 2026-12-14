/**
 * Staff → Messages (BRD 4.6 "staff-to-staff messaging within approved
 * groups"): the groups the office put this person in, and each group's chat.
 *
 * What would make these fail: a failed load shown as "No groups yet" or an
 * empty chat (the old screens turned every error into one); a group read as
 * "undefined members"; a colleague's message with no name; a message that
 * failed to send vanishing with its words; a message from the live socket
 * for another group landing in this one, or twice.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { palettes } from '@marzi/tokens/native';
import { ToastHost } from '@marzi/ui-native';

const mockScheme = { colorScheme: 'light' as 'light' | 'dark' };
jest.mock('nativewind', () => ({ useColorScheme: () => mockScheme }));

const mockParams: { groupId?: string; name?: string } = {};
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
  useLocalSearchParams: () => mockParams,
  Stack: { Screen: () => null },
}));

const mockGet = jest.fn();
const mockPost = jest.fn();
jest.mock('../src/lib/api', () => ({
  api: {
    get: (...args: unknown[]) => mockGet(...args),
    post: (...args: unknown[]) => mockPost(...args),
  },
}));

const mockListeners: Array<(data: unknown) => void> = [];
jest.mock('../src/lib/socket', () => ({
  subscribe: (_event: string, cb: (data: unknown) => void) => {
    mockListeners.push(cb);
    return () => mockListeners.splice(mockListeners.indexOf(cb), 1);
  },
}));

import MessagesScreen from '../app/community/messages';
import GroupChatScreen from '../app/community/messages/[groupId]';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

function renderScreen(Screen: () => React.JSX.Element) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={metrics}>
        <DesignSystemRoot fontsReady>
          <ToastHost>
            <Screen />
          </ToastHost>
        </DesignSystemRoot>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
}

const ME = { id: 'sm-me' };
const NIGHT = {
  id: 'g-1',
  name: 'Night guards',
  memberCount: 3,
  lastMessage: {
    body: 'Gate 2 light is out',
    createdAt: '2026-12-14T15:35:00.000Z',
    senderName: 'Ravi Kumar',
  },
};
const CLEANING = { id: 'g-2', name: 'Cleaning team', memberCount: 5, lastMessage: null };
const FROM_RAVI = {
  id: 'm-1',
  groupId: 'g-1',
  senderId: 'sm-ravi',
  senderName: 'Ravi Kumar',
  body: 'Gate 2 light is out',
  createdAt: '2026-12-14T15:35:00.000Z',
};
const FROM_ME = {
  id: 'm-0',
  groupId: 'g-1',
  senderId: 'sm-me',
  senderName: 'Meena Iyer',
  body: 'Anyone near gate 2?',
  createdAt: '2026-12-14T15:30:00.000Z',
};
const GROUPS = '/staff/community/groups';
const CHAT = '/staff/community/messages/g-1';

function serve(routes: Record<string, () => Promise<unknown>>) {
  mockGet.mockImplementation((path: string) => {
    if (path === '/staff/profile') return Promise.resolve(ME);
    const route = routes[path];
    return route ? route() : Promise.reject(new Error(`unexpected ${path}`));
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  mockListeners.length = 0;
  mockScheme.colorScheme = 'light';
  mockParams.groupId = 'g-1';
  mockParams.name = 'Night guards';
});

describe('the group list', () => {
  it('shows placeholders while it loads, not "No groups yet"', () => {
    serve({ [GROUPS]: () => new Promise(() => undefined) });
    renderScreen(MessagesScreen);
    expect(screen.getByTestId('messages-loading')).toBeTruthy();
    expect(screen.queryByText('No groups yet')).toBeNull();
  });

  it('says when the groups could not be loaded, and Try again asks again', async () => {
    let fail = true;
    serve({
      [GROUPS]: () =>
        fail ? Promise.reject(new Error('Network request failed')) : Promise.resolve([NIGHT]),
    });
    renderScreen(MessagesScreen);
    expect(await screen.findByText('Could not load your groups.')).toBeTruthy();
    fail = false;
    fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Night guards')).toBeTruthy();
  });

  it('says so when the office has not added this person to a group', async () => {
    serve({ [GROUPS]: () => Promise.resolve([]) });
    renderScreen(MessagesScreen);
    expect(await screen.findByText('No groups yet')).toBeTruthy();
  });

  it('shows the last message with who sent it, or how many are in a quiet group', async () => {
    serve({ [GROUPS]: () => Promise.resolve([NIGHT, CLEANING]) });
    renderScreen(MessagesScreen);
    expect(
      await screen.findByRole('button', { name: 'Night guards, Ravi Kumar: Gate 2 light is out' }),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Cleaning team, 5 members' })).toBeTruthy();
    expect(screen.queryByText(/undefined/)).toBeNull();
  });

  it('opens a group’s chat with its name', async () => {
    serve({ [GROUPS]: () => Promise.resolve([NIGHT]) });
    renderScreen(MessagesScreen);
    fireEvent.press(await screen.findByRole('button', { name: /^Night guards/ }));
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/community/messages/[groupId]',
      params: { groupId: 'g-1', name: 'Night guards' },
    });
  });

  it('draws from the dark palette at night', async () => {
    mockScheme.colorScheme = 'dark';
    serve({ [GROUPS]: () => Promise.resolve([NIGHT]) });
    renderScreen(MessagesScreen);
    await screen.findByText('Night guards');
    const bg = StyleSheet.flatten(screen.getByTestId('staff-messages').props.style).backgroundColor;
    expect(bg).toBe(palettes.dark.background);
  });
});

describe('a group chat', () => {
  it('is headed with the group’s name and shows placeholders while it loads', () => {
    serve({ [CHAT]: () => new Promise(() => undefined) });
    renderScreen(GroupChatScreen);
    expect(screen.getByText('Night guards')).toBeTruthy();
    expect(screen.getByTestId('chat-loading')).toBeTruthy();
  });

  it('says when the messages could not be loaded, and Try again asks again', async () => {
    let fail = true;
    serve({
      [CHAT]: () =>
        fail ? Promise.reject(new Error('Network request failed')) : Promise.resolve([FROM_RAVI]),
    });
    renderScreen(GroupChatScreen);
    expect(await screen.findByText('Could not load messages.')).toBeTruthy();
    expect(screen.queryByText('No messages yet')).toBeNull();
    fail = false;
    fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Gate 2 light is out')).toBeTruthy();
  });

  it('says so when nobody has written yet', async () => {
    serve({ [CHAT]: () => Promise.resolve([]) });
    renderScreen(GroupChatScreen);
    expect(await screen.findByText('No messages yet')).toBeTruthy();
  });

  it('names who wrote each message and when, in India time; mine read as You', async () => {
    serve({ [CHAT]: () => Promise.resolve([FROM_RAVI, FROM_ME]) });
    renderScreen(GroupChatScreen);
    expect(
      await screen.findByLabelText('Ravi Kumar, Mon 14 Dec · 9:05 pm: Gate 2 light is out'),
    ).toBeTruthy();
    expect(screen.getByLabelText('You, Mon 14 Dec · 9:00 pm: Anyone near gate 2?')).toBeTruthy();
  });

  it('a full page offers earlier messages, asked for from the oldest one shown', async () => {
    // The server sends 50 at a time, newest first; the old chat never asked
    // for more, so anything older than the 50th message could not be read.
    const page = Array.from({ length: 50 }, (_, i) => ({
      ...FROM_RAVI,
      id: `m-${100 - i}`,
      body: `Note ${100 - i}`,
      createdAt: new Date(Date.parse(FROM_RAVI.createdAt) - i * 60_000).toISOString(),
    }));
    serve({
      [CHAT]: () => Promise.resolve(page),
      [`${CHAT}?cursor=m-51`]: () =>
        Promise.resolve([{ ...FROM_RAVI, id: 'm-1', body: 'The first note' }]),
    });
    renderScreen(GroupChatScreen);
    fireEvent.press(await screen.findByRole('button', { name: 'Show earlier messages' }));
    await waitFor(() => expect(mockGet).toHaveBeenCalledWith(`${CHAT}?cursor=m-51`));
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Show earlier messages' })).toBeNull(),
    );
  });

  it('a short page offers nothing earlier', async () => {
    serve({ [CHAT]: () => Promise.resolve([FROM_RAVI]) });
    renderScreen(GroupChatScreen);
    await screen.findByText('Gate 2 light is out');
    expect(screen.queryByRole('button', { name: 'Show earlier messages' })).toBeNull();
  });

  it('sends a message, trimmed, and it joins the chat', async () => {
    serve({ [CHAT]: () => Promise.resolve([FROM_RAVI]) });
    mockPost.mockResolvedValueOnce({
      ...FROM_ME,
      id: 'm-5',
      body: 'Coming now',
      createdAt: '2026-12-14T15:40:00.000Z',
    });
    renderScreen(GroupChatScreen);
    await screen.findByText('Gate 2 light is out');
    const send = screen.getByRole('button', { name: 'Send message' });
    expect(send.props.accessibilityState).toMatchObject({ disabled: true });
    fireEvent.changeText(screen.getByLabelText('Message'), '  Coming now  ');
    fireEvent.press(screen.getByRole('button', { name: 'Send message' }));
    await waitFor(() => expect(mockPost).toHaveBeenCalledWith(CHAT, { body: 'Coming now' }));
    expect(await screen.findByLabelText('You, Mon 14 Dec · 9:10 pm: Coming now')).toBeTruthy();
    expect(screen.getByLabelText('Message').props.value).toBe('');
  });

  it('a message that fails keeps its words in the box and says why', async () => {
    serve({ [CHAT]: () => Promise.resolve([FROM_RAVI]) });
    mockPost.mockRejectedValueOnce(new Error('Not a group member'));
    renderScreen(GroupChatScreen);
    await screen.findByText('Gate 2 light is out');
    fireEvent.changeText(screen.getByLabelText('Message'), 'Coming now');
    fireEvent.press(screen.getByRole('button', { name: 'Send message' }));
    expect(await screen.findByText('Not a group member')).toBeTruthy();
    expect(screen.getByLabelText('Message').props.value).toBe('Coming now');
  });

  it('shows a colleague’s message the moment the server announces it — once, and only in its group', async () => {
    serve({ [CHAT]: () => Promise.resolve([FROM_RAVI]) });
    renderScreen(GroupChatScreen);
    await screen.findByText('Gate 2 light is out');
    const live = {
      ...FROM_RAVI,
      id: 'm-7',
      body: 'Light fixed',
      createdAt: '2026-12-14T15:45:00.000Z',
    };
    act(() => {
      mockListeners.forEach((cb) => cb(live));
      mockListeners.forEach((cb) => cb(live));
      mockListeners.forEach((cb) =>
        cb({ ...live, id: 'm-8', groupId: 'g-2', body: 'Other group' }),
      );
    });
    expect(await screen.findAllByText('Light fixed')).toHaveLength(1);
    expect(screen.queryByText('Other group')).toBeNull();
  });

  it('draws from the dark palette at night', async () => {
    mockScheme.colorScheme = 'dark';
    serve({ [CHAT]: () => Promise.resolve([FROM_RAVI]) });
    renderScreen(GroupChatScreen);
    await screen.findByText('Gate 2 light is out');
    const bg = StyleSheet.flatten(screen.getByTestId('staff-chat').props.style).backgroundColor;
    expect(bg).toBe(palettes.dark.background);
  });
});
