/**
 * Counts and "how long ago", the same on every screen. Each screen wrote its
 * own noun and its own relative time, and they read "1 votes", "1hrs ago",
 * "RESULTS (1 votes)", "1 ratings" and "1440 min ago".
 *
 * What would make these fail: a count whose noun disagrees with it; an hour
 * written "hrs"; a day shown in minutes; a missing date shown as "NaN".
 */
import { plural, timeAgo } from './format';

describe('plural', () => {
  it('one is singular, every other count plural', () => {
    expect(plural(1, 'vote')).toBe('1 vote');
    expect(plural(0, 'vote')).toBe('0 votes');
    expect(plural(2, 'vote')).toBe('2 votes');
  });

  it('takes an irregular plural', () => {
    expect(plural(3, 'reply', 'replies')).toBe('3 replies');
    expect(plural(1, 'reply', 'replies')).toBe('1 reply');
  });
});

describe('timeAgo', () => {
  const now = new Date('2026-12-04T10:00:00.000Z');
  const ago = (ms: number) => new Date(now.getTime() - ms);
  const MIN = 60_000;

  it('reads in words people say', () => {
    expect(timeAgo(ago(30_000), now)).toBe('just now');
    expect(timeAgo(ago(1 * MIN), now)).toBe('1 min ago');
    expect(timeAgo(ago(45 * MIN), now)).toBe('45 min ago');
    expect(timeAgo(ago(75 * MIN), now)).toBe('1 hr ago');
    expect(timeAgo(ago(5 * 60 * MIN), now)).toBe('5 hrs ago');
    expect(timeAgo(ago(24 * 60 * MIN), now)).toBe('1 day ago');
    expect(timeAgo(ago(3 * 24 * 60 * MIN), now)).toBe('3 days ago');
  });

  it('takes an ISO string, and says nothing for a missing or unreadable date', () => {
    expect(timeAgo('2026-12-04T09:15:00.000Z', now)).toBe('45 min ago');
    expect(timeAgo(undefined, now)).toBe('');
    expect(timeAgo(null, now)).toBe('');
    expect(timeAgo('soon', now)).toBe('');
  });

  it('a time a little in the future (clock skew) is "just now", not negative', () => {
    expect(timeAgo(new Date(now.getTime() + 20_000), now)).toBe('just now');
  });
});
