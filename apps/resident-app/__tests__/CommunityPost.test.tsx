/**
 * One community post and its comments.
 *
 * What would make these fail: comments past the first 20 never loading (the
 * API pages them oldest first, so a new reply on a busy post seemed to
 * vanish); a category badge that always said "General" (posts have no
 * category); a failed comment that pops an alert, or loses what was typed;
 * a comments failure hiding the post.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Alert } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastHost } from '@marzi/ui-native';

jest.unmock('@tanstack/react-query');
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  useSegments: () => [],
  useFocusEffect: () => {},
  useLocalSearchParams: () => ({ id: 'p1' }),
}));
const mockGet = jest.fn();
const mockPost = jest.fn();
jest.mock('../src/lib/api', () => ({
  api: {
    get: (...args: unknown[]) => mockGet(...args),
    post: (...args: unknown[]) => mockPost(...args),
  },
}));

import PostScreen from '../app/community/[id]';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';
import { useLikedPostsStore } from '../src/store/liked-posts.store';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

const POST = {
  id: 'p1',
  content: 'The lift in B block is fixed. Thanks to the office for the quick work.',
  reactions: 4,
  isAnonymous: false,
  createdAt: '2026-12-05T10:00:00.000Z',
  resident: { user: { name: 'Asha Rao' }, flatNumber: 'B-204' },
  _count: { comments: 1 },
};
const COMMENT = {
  id: 'c1',
  content: 'Great news!',
  createdAt: '2026-12-05T11:00:00.000Z',
  resident: { user: { name: 'Ravi Menon' }, flatNumber: 'A-101' },
};

function renderPost() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={metrics}>
        <DesignSystemRoot fontsReady>
          <ToastHost>
            <PostScreen />
          </ToastHost>
        </DesignSystemRoot>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
}

let comments: unknown[];
let postFails: boolean;
let commentsFail: boolean;
let alertSpy: jest.SpyInstance;
beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  // The store loads what it saved after the first render; finish that first.
  await useLikedPostsStore.persist.rehydrate();
  useLikedPostsStore.setState({ likedIds: [] });
  comments = [COMMENT];
  postFails = false;
  commentsFail = false;
  mockGet.mockImplementation((path: string) => {
    if (path.includes('/comments')) {
      return commentsFail ? Promise.reject(new Error('Network Error')) : Promise.resolve(comments);
    }
    return postFails ? Promise.reject(new Error('Network Error')) : Promise.resolve(POST);
  });
  mockPost.mockImplementation((_path: string, body: { content: string }) => {
    comments = [...comments, { ...COMMENT, id: 'c2', content: body.content }];
    return Promise.resolve({});
  });
  alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});

it('shows the post in full with its comments, all of them', async () => {
  renderPost();
  expect(await screen.findByText(POST.content)).toBeTruthy();
  expect(await screen.findByText('Great news!')).toBeTruthy();
  expect(screen.getByText('Ravi Menon')).toBeTruthy();
  expect(mockGet).toHaveBeenCalledWith('/community/posts/p1/comments?limit=100');
  // Posts have no category; the badge always said "General".
  expect(screen.queryByText('General')).toBeNull();
});

it('a comment is sent trimmed, appears, and the box clears', async () => {
  renderPost();
  await screen.findByText('Great news!');
  fireEvent.changeText(screen.getByLabelText('Write a comment'), '  Thank you all  ');
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name: 'Send comment' }));
  });
  expect(mockPost).toHaveBeenCalledWith('/community/posts/p1/comments', {
    content: 'Thank you all',
  });
  expect(await screen.findByText('Thank you all')).toBeTruthy();
  expect(screen.getByLabelText('Write a comment').props.value).toBe('');
});

it('an empty comment is not sent', async () => {
  renderPost();
  await screen.findByText('Great news!');
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name: 'Send comment' }));
  });
  expect(mockPost).not.toHaveBeenCalled();
});

it('a failed comment says so and keeps what was typed', async () => {
  mockPost.mockRejectedValueOnce(new Error('Network Error'));
  renderPost();
  await screen.findByText('Great news!');
  fireEvent.changeText(screen.getByLabelText('Write a comment'), 'Thank you all');
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name: 'Send comment' }));
  });
  expect(await screen.findByText(/Not sent/)).toBeTruthy();
  expect(screen.getByLabelText('Write a comment').props.value).toBe('Thank you all');
  expect(alertSpy).not.toHaveBeenCalled();
});

it('comments that fail to load get their own retry; the post still shows', async () => {
  commentsFail = true;
  renderPost();
  expect(await screen.findByText(POST.content)).toBeTruthy();
  expect(await screen.findByRole('button', { name: 'Try again' })).toBeTruthy();
});

it('a post that fails to load gets a retry', async () => {
  postFails = true;
  renderPost();
  expect(await screen.findByRole('button', { name: 'Try again' })).toBeTruthy();
  expect(screen.queryByText(POST.content)).toBeNull();
});
