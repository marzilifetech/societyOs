/**
 * The Notice Board's counts and times read as people say them. Each screen
 * wrote its own: a poll read "1 votes", a notice "1hrs ago".
 *
 * What would make these fail: the board writing its own noun or relative
 * time again instead of the shared plural()/timeAgo().
 */
import { render, screen } from '@testing-library/react-native';

const NOW = new Date('2026-12-04T10:00:00.000Z');
let mockParams: { tab?: string } = {};
let mockNotices: unknown[] = [];
let mockPolls: unknown[] = [];
let mockBirthdays: unknown[] = [];

jest.mock('@tanstack/react-query', () => ({
  useQuery: ({ queryKey }: { queryKey: unknown[] }) => {
    const byKey: Record<string, unknown[]> = {
      notices: mockNotices,
      polls: mockPolls,
      birthdays: mockBirthdays,
    };
    const data = byKey[String(queryKey[0])] ?? [];
    return { data, isLoading: false, isError: false, isRefetching: false, refetch: jest.fn() };
  },
  useMutation: () => ({ mutate: jest.fn(), isPending: false }),
  useQueryClient: () => ({ invalidateQueries: jest.fn() }),
}));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => mockParams,
  useSegments: () => [],
}));
jest.mock('../src/lib/api', () => ({ api: { get: jest.fn(), post: jest.fn() } }));

import NoticesTab from '../app/(tabs)/notices';

beforeAll(() => {
  jest.useFakeTimers({ now: NOW });
});
afterAll(() => {
  jest.useRealTimers();
});

it('a notice from 75 minutes ago reads "1 hr ago", not "1hrs ago"', () => {
  mockParams = {};
  mockNotices = [
    {
      id: 'n1',
      title: 'Water supply interruption',
      body: 'Water will be off on Sunday.',
      publishedAt: new Date(NOW.getTime() - 75 * 60_000).toISOString(),
      createdAt: new Date(NOW.getTime() - 75 * 60_000).toISOString(),
    },
  ];
  render(<NoticesTab />);
  expect(screen.getByText('Society office · 1 hr ago')).toBeTruthy();
});

it('a poll with one vote reads "1 vote", not "1 votes"', () => {
  mockParams = { tab: 'polls' };
  mockPolls = [
    {
      id: 'p1',
      question: 'Paint the lobby green?',
      closesAt: new Date(NOW.getTime() + 3 * 86_400_000 - 60_000).toISOString(),
      totalVotes: 1,
      options: [
        { id: 'o1', label: 'Yes', votes: 1 },
        { id: 'o2', label: 'No', votes: 0 },
      ],
      votedOptionId: null,
    },
  ];
  render(<NoticesTab />);
  expect(screen.getByText('Closes in 3 days  •  1 vote')).toBeTruthy();
});

describe('birthdays on the board', () => {
  const notice = {
    id: 'n1',
    title: 'Water supply interruption',
    body: 'Water will be off on Sunday.',
    publishedAt: NOW.toISOString(),
    createdAt: NOW.toISOString(),
  };
  // Local dates, as the phone sees its own day.
  const dob = (m: number, d: number) => new Date(1958, m - 1, d).toISOString();

  it('a birthday months away is not "upcoming", and nobody is "Today" by mistake', () => {
    mockParams = {};
    mockNotices = [notice];
    mockBirthdays = [{ id: 'b1', name: 'Asha Rao', date: dob(5, 10), flat: 'A-101' }];
    render(<NoticesTab />);
    expect(screen.queryByText('Upcoming Birthdays')).toBeNull();
    expect(screen.queryByText(/Today/)).toBeNull();
  });

  it("a birthday next week shows with its date, not 'Today'", () => {
    mockParams = {};
    mockNotices = [notice];
    mockBirthdays = [{ id: 'b2', name: 'Ravi Kumar', date: dob(12, 12), flat: 'B-202' }];
    render(<NoticesTab />);
    expect(screen.getByText('Upcoming Birthdays')).toBeTruthy();
    expect(screen.getByText('12 Dec  •  Flat B-202')).toBeTruthy();
  });
});
