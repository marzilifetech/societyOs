/**
 * The community feed (Android only; UGC is gated off on iOS).
 *
 * What would make these fail: a heart with no name that a screen reader
 * reads as "16", and that added another like on every tap (the server only
 * counts up); a share button that did nothing; only the newest 20 posts
 * ever reachable; an anonymous post that names its author; a load failure
 * shown as an empty feed.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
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
const mockPost = jest.fn();
jest.mock('../src/lib/api', () => ({
  api: {
    get: (...args: unknown[]) => mockGet(...args),
    post: (...args: unknown[]) => mockPost(...args),
  },
}));

import CommunityFeedScreen from '../app/community';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';
import { useLikedPostsStore } from '../src/store/liked-posts.store';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

const post = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  content: `Post ${id}`,
  photoUrls: [],
  reactions: 2,
  isAnonymous: false,
  createdAt: '2026-12-05T10:00:00.000Z',
  resident: { user: { name: 'Asha Rao' }, flatNumber: 'B-204' },
  _count: { comments: 1 },
  ...extra,
});

function renderFeed() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={metrics}>
        <DesignSystemRoot fontsReady>
          <ToastHost>
            <CommunityFeedScreen />
          </ToastHost>
        </DesignSystemRoot>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
}

let alertSpy: jest.SpyInstance;
let reactions: number;
beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  // The store loads what it saved after the first render; finish that first.
  await useLikedPostsStore.persist.rehydrate();
  useLikedPostsStore.setState({ likedIds: [] });
  reactions = 2;
  mockGet.mockImplementation((path: string) =>
    Promise.resolve(
      path.includes('page=2')
        ? { posts: [post('p3')], total: 3, page: 2, limit: 2 }
        : {
            posts: [post('p1', { reactions }), post('p2', { isAnonymous: true, resident: null })],
            total: 3,
            page: 1,
            limit: 2,
          },
    ),
  );
  mockPost.mockImplementation(() => {
    reactions += 1;
    return Promise.resolve({});
  });
  alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});

const card = (id: string) => within(screen.getByTestId(`post-${id}`));

it('shows who wrote each post, and never names an anonymous one', async () => {
  renderFeed();
  expect(await screen.findByText('Post p1')).toBeTruthy();
  expect(card('p1').getByText('Asha Rao')).toBeTruthy();
  expect(card('p2').getByText('Anonymous')).toBeTruthy();
  expect(card('p2').queryByText('Asha Rao')).toBeNull();
});

it('a like is named, counts once, and cannot be added again', async () => {
  renderFeed();
  await screen.findByText('Post p1');
  await act(async () => {
    fireEvent.press(card('p1').getByRole('button', { name: 'Like. 2 likes' }));
  });
  expect(mockPost).toHaveBeenCalledWith('/community/posts/p1/react', {});
  const liked = card('p1').getByRole('button', { name: 'Liked. 3 likes' });
  expect(liked.props.accessibilityState).toMatchObject({ disabled: true });
  await act(async () => {
    fireEvent.press(liked);
  });
  expect(mockPost).toHaveBeenCalledTimes(1);
});

it('each post offers only what works: open it, like it, read its comments', async () => {
  renderFeed();
  await screen.findByText('Post p1');
  // The share button did nothing.
  expect(
    card('p1')
      .getAllByRole('button')
      .map((b) => b.props.accessibilityLabel),
  ).toEqual([expect.stringMatching(/^Open the post by Asha Rao/), 'Like. 2 likes', '1 comment']);
});

it('older posts are reachable', async () => {
  renderFeed();
  await screen.findByText('Post p1');
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name: 'Show older posts' }));
  });
  expect(await screen.findByText('Post p3')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Show older posts' })).toBeNull();
});

it('opens a post, and offers to write one', async () => {
  renderFeed();
  await screen.findByText('Post p1');
  fireEvent.press(card('p1').getByRole('button', { name: /^Open the post by Asha Rao/ }));
  expect(mockPush).toHaveBeenCalledWith('/community/p1');
  fireEvent.press(screen.getByRole('button', { name: 'Write a post' }));
  expect(mockPush).toHaveBeenCalledWith('/community/new');
});

it('a failed load is an error with a retry, not an empty feed', async () => {
  mockGet.mockRejectedValue(new Error('Network Error'));
  renderFeed();
  expect(await screen.findByRole('button', { name: 'Try again' })).toBeTruthy();
  expect(screen.queryByText('Nothing here yet')).toBeNull();
  expect(alertSpy).not.toHaveBeenCalled();
});
