/**
 * Writing a community post.
 *
 * What would make these fail: a category picker that does nothing (posts
 * have no category; the server drops it); an empty post sent; a failed post
 * that pops an alert or loses what was written; the anonymous switch not
 * reaching the request.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Alert } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastHost } from '@marzi/ui-native';

jest.unmock('@tanstack/react-query');
const mockBack = jest.fn();
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: () => mockBack(), replace: jest.fn(), canGoBack: () => true },
  useSegments: () => [],
}));
const mockPost = jest.fn();
jest.mock('../src/lib/api', () => ({
  api: { post: (...args: unknown[]) => mockPost(...args) },
}));

import NewPostScreen from '../app/community/new';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

function renderNew() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={metrics}>
        <DesignSystemRoot fontsReady>
          <ToastHost>
            <NewPostScreen />
          </ToastHost>
        </DesignSystemRoot>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
}

const publish = async () => {
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name: 'Post' }));
  });
};

let alertSpy: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks();
  mockPost.mockResolvedValue({ id: 'p9' });
  alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});

it('offers no category, since posts do not keep one', () => {
  renderNew();
  expect(screen.queryByText('Announcement')).toBeNull();
  expect(screen.queryByRole('radio')).toBeNull();
});

it('an empty post is said so under the box, and nothing is sent', async () => {
  renderNew();
  fireEvent.changeText(screen.getByLabelText('Your post'), '   ');
  await publish();
  expect(screen.getByText(/Write something first/)).toBeTruthy();
  expect(mockPost).not.toHaveBeenCalled();
});

it('posts the trimmed text, anonymously when asked, then says so and goes back', async () => {
  renderNew();
  fireEvent.changeText(screen.getByLabelText('Your post'), '  Lost a blue umbrella near the gym  ');
  fireEvent.press(screen.getByRole('switch', { name: 'Post anonymously' }));
  await publish();
  expect(mockPost).toHaveBeenCalledWith('/community/posts', {
    content: 'Lost a blue umbrella near the gym',
    isAnonymous: true,
    photoUrls: [],
  });
  expect(await screen.findByText(/Posted/)).toBeTruthy();
  expect(mockBack).toHaveBeenCalled();
});

it('a failed post says so and keeps what was written', async () => {
  mockPost.mockRejectedValueOnce(new Error('Network Error'));
  renderNew();
  fireEvent.changeText(screen.getByLabelText('Your post'), 'Lost a blue umbrella');
  await publish();
  expect(await screen.findByText('Not posted')).toBeTruthy();
  expect(screen.getByLabelText('Your post').props.value).toBe('Lost a blue umbrella');
  expect(mockBack).not.toHaveBeenCalled();
  expect(alertSpy).not.toHaveBeenCalled();
});
