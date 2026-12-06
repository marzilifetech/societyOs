/**
 * The notifications inbox's rules.
 *
 * What would make these fail: a row filed under the wrong day (UTC midnight
 * instead of the phone's), a group out of reading order, a category showing
 * the wrong tone (an SOS that is not red), a legacy event name losing its
 * icon, an old row reading "40 days ago" instead of its date, or marking one
 * row read touching another or re-stamping one already read.
 */
import {
  buildInboxSections,
  inboxSection,
  inboxTime,
  inboxVisual,
  withRead,
  type InboxItem,
} from '../src/utils/inbox';

const NOW = new Date(2026, 11, 7, 15, 20); // Mon 7 Dec 2026, 3:20 pm local

const row = (id: string, createdAt: Date, readAt: string | null = null): InboxItem => ({
  id,
  category: 'TRANSACTIONAL',
  type: 'notices',
  title: `Title ${id}`,
  body: `Body ${id}`,
  data: null,
  createdAt: createdAt.toISOString(),
  readAt,
});

describe('inboxSection', () => {
  it.each([
    [new Date(2026, 11, 7, 0, 1), 'Today'],
    [new Date(2026, 11, 6, 23, 59), 'Yesterday'],
    [new Date(2026, 11, 6, 0, 0), 'Yesterday'],
    [new Date(2026, 11, 1, 9, 0), 'This week'],
    [new Date(2026, 10, 30, 23, 59), 'Earlier'],
  ])('files %p under %p', (at, title) => {
    expect(inboxSection(at.toISOString(), NOW)).toBe(title);
  });
});

describe('buildInboxSections', () => {
  it('groups newest-first rows into day groups in reading order, keeping row order', () => {
    const items = [
      row('a', new Date(2026, 11, 7, 14, 0)),
      row('b', new Date(2026, 11, 7, 9, 0)),
      row('c', new Date(2026, 11, 6, 9, 0)),
      row('d', new Date(2026, 10, 1, 9, 0)),
    ];
    expect(buildInboxSections(items, NOW).map((s) => [s.title, s.data.map((it) => it.id)])).toEqual(
      [
        ['Today', ['a', 'b']],
        ['Yesterday', ['c']],
        ['Earlier', ['d']],
      ],
    );
  });

  it('is empty for no rows', () => {
    expect(buildInboxSections([], NOW)).toEqual([]);
  });
});

describe('inboxVisual', () => {
  it('reads the category key', () => {
    expect(inboxVisual({ type: 'emergency_sos', category: 'EMERGENCY' })).toEqual({
      icon: 'alert-circle-outline',
      tone: 'danger',
    });
    expect(inboxVisual({ type: 'visitors_gate', category: 'TRANSACTIONAL' }).tone).toBe('progress');
  });

  it('maps an older event name onto its category', () => {
    expect(inboxVisual({ type: 'SOS_TRIGGERED', category: 'x' }).tone).toBe('danger');
    expect(inboxVisual({ type: 'billing', category: 'x' }).icon).toBe('card-outline');
  });

  it('falls back to a neutral bell', () => {
    expect(inboxVisual({ type: 'something_new', category: 'x' })).toEqual({
      icon: 'notifications-outline',
      tone: 'neutral',
    });
    expect(inboxVisual({ type: null, category: 'x' }).icon).toBe('notifications-outline');
  });
});

describe('inboxTime', () => {
  it('says how long ago within the week', () => {
    expect(inboxTime(new Date(2026, 11, 7, 15, 10).toISOString(), NOW)).toBe('10 min ago');
    expect(inboxTime(new Date(2026, 11, 5, 15, 20).toISOString(), NOW)).toBe('2 days ago');
  });

  it('gives the date after a week', () => {
    expect(inboxTime(new Date(2026, 10, 25, 10, 30).toISOString(), NOW)).toBe(
      'Wed, 25 Nov, 10:30 am',
    );
  });

  it('is blank for an unreadable date', () => {
    expect(inboxTime('not a date', NOW)).toBe('');
  });
});

describe('withRead', () => {
  const at = '2026-12-07T09:50:00.000Z';
  const data = {
    pages: [
      { items: [row('a', NOW), row('b', NOW, '2026-12-01T00:00:00.000Z')], nextCursor: 'b' },
      { items: [row('c', NOW)], nextCursor: null },
    ],
    pageParams: [undefined, 'b'],
  };

  it('marks one row read and leaves the rest', () => {
    const next = withRead(data, 'a', at);
    expect(next.pages[0].items.map((it) => it.readAt)).toEqual([at, '2026-12-01T00:00:00.000Z']);
    expect(next.pages[1].items[0].readAt).toBeNull();
    expect(data.pages[0].items[0].readAt).toBeNull();
  });

  it('marks every unread row read, keeping the time of ones already read', () => {
    const next = withRead(data, null, at);
    expect(next.pages.flatMap((p) => p.items.map((it) => it.readAt))).toEqual([
      at,
      '2026-12-01T00:00:00.000Z',
      at,
    ]);
  });

  it('passes an empty cache through', () => {
    expect(withRead(undefined, 'a', at)).toBeUndefined();
  });
});
