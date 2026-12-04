/**
 * "Posted by" on notices. Residents saw no name on any notice — the backend
 * never recorded who posted one. It does now (Notice.createdBy, name only),
 * and the app shows it; notices from before that show "Society office".
 *
 * What would make these fail: the detail screen dropping the author line, a
 * blank or "undefined" where the name should be, or old notices showing an
 * empty "Posted by".
 */
import { render, screen } from '@testing-library/react-native';

let mockNotice: Record<string, unknown> | null = null;
jest.mock('@tanstack/react-query', () => ({
  useQuery: () => ({ data: mockNotice, isLoading: false, isError: false, error: null }),
  useMutation: () => ({ mutate: jest.fn(), isPending: false }),
  useQueryClient: () => ({ invalidateQueries: jest.fn() }),
}));
jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({ id: 'n-1' }),
  useSegments: () => [],
}));
jest.mock('../src/lib/api', () => ({ api: { get: jest.fn(), post: jest.fn() } }));

import NoticeDetailScreen from '../app/notices/[id]';
import { noticeAuthor } from '../src/lib/notice-author';

const notice = (extra: Record<string, unknown> = {}) => ({
  id: 'n-1',
  title: 'Water supply interruption',
  body: 'Water will be off on Sunday 10 am – 1 pm.',
  createdAt: '2026-12-04T09:00:00.000Z',
  publishedAt: '2026-12-04T09:00:00.000Z',
  ...extra,
});

describe('noticeAuthor', () => {
  it('is the poster’s name, trimmed', () => {
    expect(noticeAuthor({ createdBy: { name: ' Ravi Kumar ' } })).toBe('Ravi Kumar');
  });

  it.each([
    ['no author recorded (older notices)', {}],
    ['an author with no name yet', { createdBy: { name: null } }],
    ['a blank name', { createdBy: { name: '   ' } }],
    ['the author was deleted', { createdBy: null }],
  ])('falls back to "Society office" for %s', (_case, input) => {
    expect(noticeAuthor(input as Parameters<typeof noticeAuthor>[0])).toBe('Society office');
  });
});

describe('notice detail', () => {
  it('says who posted it', () => {
    mockNotice = notice({ createdBy: { name: 'Ravi Kumar' } });
    render(<NoticeDetailScreen />);
    expect(screen.getByText('Posted by Ravi Kumar')).toBeTruthy();
  });

  it('an older notice is from the society office, never a blank name', () => {
    mockNotice = notice();
    render(<NoticeDetailScreen />);
    expect(screen.getByText('Posted by Society office')).toBeTruthy();
    expect(screen.queryByText(/undefined|null/)).toBeNull();
  });
});
