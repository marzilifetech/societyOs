/**
 * The Notice board on the design system: notices, polls and birthdays, against
 * a real QueryClient so loading, failing, voting and the refetch after a vote
 * behave as they do in the app.
 *
 * What would make these fail: a failed load drawn as "no notices"; a pinned
 * notice looking like any other; a vote sent without a choice, or twice; the
 * result of a poll never shown to someone who has voted; a poll's option not
 * announced as a choice to a screen reader.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type { ReactElement } from 'react';

jest.unmock('@tanstack/react-query');

const mockGet = jest.fn();
const mockPost = jest.fn();
jest.mock('../src/lib/api', () => ({
  api: {
    get: (...args: unknown[]) => mockGet(...args),
    post: (...args: unknown[]) => mockPost(...args),
  },
}));

const mockPush = jest.fn();
let mockParams: { tab?: string } = {};
jest.mock('expo-router', () => ({
  router: {
    push: (...args: unknown[]) => mockPush(...args),
    back: jest.fn(),
    canGoBack: () => true,
  },
  useLocalSearchParams: () => mockParams,
  useSegments: () => [],
}));

import NoticeBoard from '../app/(tabs)/notices';

const NOW = new Date('2026-12-04T10:00:00.000Z');
const ago = (min: number) => new Date(NOW.getTime() - min * 60_000).toISOString();

const notice = (extra: Record<string, unknown> = {}) => ({
  id: 'n1',
  title: 'Water supply interruption',
  body: 'Water will be off on Sunday from 10 am to 2 pm.',
  publishedAt: ago(75),
  createdAt: ago(75),
  isPinned: false,
  ...extra,
});

const poll = (extra: Record<string, unknown> = {}) => ({
  id: 'p1',
  question: 'Paint the lobby green?',
  closesAt: new Date(NOW.getTime() + 3 * 86_400_000 - 60_000).toISOString(),
  totalVotes: 3,
  options: [
    { id: 'o1', label: 'Yes', votes: 2 },
    { id: 'o2', label: 'No', votes: 1 },
  ],
  votedOptionId: null as string | null,
  ...extra,
});

type Responses = { notices?: unknown; polls?: unknown; birthdays?: unknown };
function serve(r: Responses) {
  mockGet.mockImplementation((path: string) => {
    if (path === '/notices')
      return r.notices instanceof Error
        ? Promise.reject(r.notices)
        : Promise.resolve(r.notices ?? []);
    if (path === '/notices/polls')
      return r.polls instanceof Error ? Promise.reject(r.polls) : Promise.resolve(r.polls ?? []);
    if (path === '/residents/birthdays') return Promise.resolve(r.birthdays ?? []);
    return Promise.reject(new Error(`unexpected ${path}`));
  });
}

function renderWithClient(ui: ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

beforeAll(() => {
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
});
afterAll(() => {
  jest.useRealTimers();
});
beforeEach(() => {
  mockGet.mockReset();
  mockPost.mockReset().mockResolvedValue({});
  mockPush.mockReset();
  mockParams = {};
});

describe('notices', () => {
  it('lists notices with who posted them and when, and opens one on tap', async () => {
    serve({ notices: [notice()] });
    renderWithClient(<NoticeBoard />);

    expect(await screen.findByText('Water supply interruption')).toBeTruthy();
    expect(screen.getByText('Society office · 1 hr ago')).toBeTruthy();
    fireEvent.press(screen.getByText('Water supply interruption'));
    expect(mockPush).toHaveBeenCalledWith('/notices/n1');
  });

  it('marks a pinned notice as pinned', async () => {
    serve({
      notices: [notice({ id: 'n0', title: 'Lift out of order', isPinned: true }), notice()],
    });
    renderWithClient(<NoticeBoard />);

    expect(await screen.findByText('Pinned')).toBeTruthy();
    expect(screen.getByLabelText(/^Pinned: Lift out of order/)).toBeTruthy();
  });

  it('says plainly when there are no notices', async () => {
    serve({ notices: [] });
    renderWithClient(<NoticeBoard />);
    expect(await screen.findByText('No notices yet')).toBeTruthy();
  });

  it('says a failed load failed, and tries again on request', async () => {
    serve({ notices: new Error('Network down') });
    renderWithClient(<NoticeBoard />);

    const retry = await screen.findByText('Try again');
    expect(screen.queryByText('No notices yet')).toBeNull();
    serve({ notices: [notice()] });
    fireEvent.press(retry);
    expect(await screen.findByText('Water supply interruption')).toBeTruthy();
  });
});

describe('polls', () => {
  it('opens on polls when asked to, and switches between the two', async () => {
    mockParams = { tab: 'polls' };
    serve({ notices: [notice()], polls: [poll()] });
    renderWithClient(<NoticeBoard />);

    expect(await screen.findByText('Paint the lobby green?')).toBeTruthy();
    fireEvent.press(screen.getByText('Notices'));
    expect(await screen.findByText('Water supply interruption')).toBeTruthy();
  });

  it('offers each option as a choice, and sends nothing until one is chosen', async () => {
    mockParams = { tab: 'polls' };
    serve({ polls: [poll()] });
    renderWithClient(<NoticeBoard />);

    const yes = await screen.findByRole('radio', { name: 'Yes' });
    expect(yes.props.accessibilityState).toMatchObject({ checked: false });
    fireEvent.press(screen.getByText('Submit my vote'));
    expect(mockPost).not.toHaveBeenCalled();

    fireEvent.press(yes);
    expect(screen.getByRole('radio', { name: 'Yes' }).props.accessibilityState).toMatchObject({
      checked: true,
    });
  });

  it('sends the vote, then shows how the society voted', async () => {
    mockParams = { tab: 'polls' };
    serve({ polls: [poll()] });
    renderWithClient(<NoticeBoard />);

    fireEvent.press(await screen.findByRole('radio', { name: 'No' }));
    serve({
      polls: [
        poll({
          totalVotes: 4,
          votedOptionId: 'o2',
          options: [
            { id: 'o1', label: 'Yes', votes: 2 },
            { id: 'o2', label: 'No', votes: 2 },
          ],
        }),
      ],
    });
    fireEvent.press(screen.getByText('Submit my vote'));

    await waitFor(() =>
      expect(mockPost).toHaveBeenCalledWith('/notices/polls/p1/vote', { optionId: 'o2' }),
    );
    // Counted at once (1 + this vote of 3 + 1), and the same once the refetch lands.
    expect(await screen.findByText('Vote submitted')).toBeTruthy();
    expect(screen.getByLabelText('No: 2 votes, 50%, your vote')).toBeTruthy();
    const pollFetches = () => mockGet.mock.calls.filter(([path]) => path === '/notices/polls');
    await waitFor(() => expect(pollFetches()).toHaveLength(2));
    expect(screen.getByLabelText('No: 2 votes, 50%, your vote')).toBeTruthy();
    expect(screen.getByLabelText('Yes: 2 votes, 50%')).toBeTruthy();
    expect(screen.queryByText('Submit my vote')).toBeNull();
  });

  it('says how long a poll is open and how many have voted', async () => {
    mockParams = { tab: 'polls' };
    serve({ polls: [poll({ totalVotes: 1 })] });
    renderWithClient(<NoticeBoard />);
    expect(await screen.findByText('Closes in 3 days · 1 vote')).toBeTruthy();
  });

  it('says plainly when no poll is open', async () => {
    mockParams = { tab: 'polls' };
    serve({ polls: [] });
    renderWithClient(<NoticeBoard />);
    expect(await screen.findByText('No open polls')).toBeTruthy();
  });
});
