/**
 * src/lib/service-requests.ts — which requests the admin list flags, filters
 * and how it reads the tag field, decided apart from how it is drawn.
 *
 * What would make these fail: a request finished weeks ago flagged as late
 * (the old badge called it "Critical"); a dispute missed, or a good rating
 * flagged as one; a tag list that keeps blanks or duplicates; a filter whose
 * count disagrees with the rows it shows.
 */
import { describe, expect, it } from 'vitest';

import {
  draftChanges,
  draftFrom,
  filterByTab,
  isDisputed,
  nextStatuses,
  parseTags,
  waitingFlag,
  type ServiceRequestRow,
} from '@/lib/service-requests';

const NOW = Date.parse('2026-12-07T12:00:00Z');
const hoursAgo = (h: number) => new Date(NOW - h * 3_600_000).toISOString();

const sr = (over: Partial<ServiceRequestRow>): ServiceRequestRow => ({
  id: 'sr-1',
  category: 'Plumbing',
  description: 'Kitchen tap leaks',
  status: 'PENDING',
  createdAt: hoursAgo(1),
  ...over,
});

describe('waitingFlag', () => {
  it('says nothing for the first two days', () => {
    expect(waitingFlag(sr({ createdAt: hoursAgo(47) }), NOW)).toBeNull();
  });

  it('flags an open request after two days, then four', () => {
    expect(waitingFlag(sr({ createdAt: hoursAgo(49) }), NOW)).toEqual({
      label: 'Open 2+ days',
      tone: 'progress',
    });
    expect(waitingFlag(sr({ status: 'IN_PROGRESS', createdAt: hoursAgo(97) }), NOW)).toEqual({
      label: 'Open 4+ days',
      tone: 'danger',
    });
  });

  it('never flags a request that is finished, however old', () => {
    for (const status of ['COMPLETED', 'CLOSED', 'REJECTED', 'CANCELLED']) {
      expect([status, waitingFlag(sr({ status, createdAt: hoursAgo(500) }), NOW)]).toEqual([
        status,
        null,
      ]);
    }
  });
});

describe('isDisputed', () => {
  it('is a completed job rated 2 or less', () => {
    expect(isDisputed(sr({ status: 'COMPLETED', rating: 2 }))).toBe(true);
    expect(isDisputed(sr({ status: 'COMPLETED', rating: '1.5' }))).toBe(true);
    expect(isDisputed(sr({ status: 'COMPLETED', rating: 3 }))).toBe(false);
    expect(isDisputed(sr({ status: 'COMPLETED', rating: null }))).toBe(false);
  });

  it('is a job in progress the resident has disputed', () => {
    expect(isDisputed(sr({ status: 'IN_PROGRESS', disputeReason: 'Still leaking' }))).toBe(true);
    expect(isDisputed(sr({ status: 'IN_PROGRESS', disputeReason: '' }))).toBe(false);
  });

  it('is never a closed request — closing is how a dispute is resolved', () => {
    expect(isDisputed(sr({ status: 'CLOSED', rating: 1, disputeReason: 'x' }))).toBe(false);
  });
});

describe('parseTags', () => {
  it('splits on commas, trims, and drops blanks and repeats', () => {
    expect(parseTags(' urgent, lift ,, urgent,block A ')).toEqual(['urgent', 'lift', 'block A']);
  });

  it('is empty for an empty field, which clears the tags', () => {
    expect(parseTags('  ')).toEqual([]);
  });
});

describe('nextStatuses', () => {
  it('offers only the moves the backend allows by hand', () => {
    expect(nextStatuses('PENDING')).toEqual(['ASSIGNED', 'REJECTED']);
    expect(nextStatuses('ASSIGNED')).toEqual(['IN_PROGRESS']);
    expect(nextStatuses('IN_PROGRESS')).toEqual(['COMPLETED']);
    expect(nextStatuses('COMPLETED')).toEqual([]);
    expect(nextStatuses('SOMETHING_NEW')).toEqual([]);
  });
});

describe('filterByTab', () => {
  const rows = [
    sr({ id: 'a', status: 'PENDING' }),
    sr({ id: 'b', status: 'ASSIGNED', scheduledTime: hoursAgo(-5) }),
    sr({ id: 'c', status: 'ASSIGNED' }),
    sr({ id: 'd', status: 'IN_PROGRESS', scheduledTime: hoursAgo(-1) }),
    sr({ id: 'e', status: 'COMPLETED' }),
    sr({ id: 'f', status: 'CLOSED' }),
    sr({ id: 'g', status: 'REJECTED' }),
  ];
  const ids = (tab: Parameters<typeof filterByTab>[1]) => filterByTab(rows, tab).map((r) => r.id);

  it('All is everything', () => {
    expect(ids('ALL')).toEqual(['a', 'b', 'c', 'd', 'e', 'f', 'g']);
  });

  it('New is what nobody has picked up', () => {
    expect(ids('CREATED')).toEqual(['a']);
  });

  it('Scheduled is assigned or in progress, with a time', () => {
    expect(ids('SCHEDULED')).toEqual(['b', 'd']);
  });

  it('Completed includes closed', () => {
    expect(ids('COMPLETED')).toEqual(['e', 'f']);
  });
});

describe('the detail form', () => {
  const saved = sr({
    description: 'Kitchen tap leaks',
    category: 'Plumbing',
    scheduledTime: '2026-12-08T05:00:00.000Z', // 10:30 am IST
    reminderMinutes: null,
    isPaid: false,
  });

  it('starts from what is saved, with the time in society time', () => {
    expect(draftFrom(saved)).toEqual({
      description: 'Kitchen tap leaks',
      category: 'Plumbing',
      scheduled: '2026-12-08T10:30',
      reminder: '',
      isPaid: false,
    });
  });

  it('sends nothing when nothing changed', () => {
    expect(draftChanges(saved, draftFrom(saved))).toEqual({ patch: {}, errors: {} });
  });

  it('sends only what changed, trimmed, with the time as a real instant', () => {
    const draft = {
      ...draftFrom(saved),
      description: ' Kitchen tap leaks badly ',
      scheduled: '2026-12-09T16:00',
      reminder: '45',
      isPaid: true,
    };
    expect(draftChanges(saved, draft)).toEqual({
      patch: {
        description: 'Kitchen tap leaks badly',
        scheduledTime: '2026-12-09T10:30:00.000Z',
        reminderMinutes: 45,
        isPaid: true,
      },
      errors: {},
    });
  });

  it('will not blank the description or category, or take a reminder that is not minutes', () => {
    const draft = { ...draftFrom(saved), description: '  ', category: '', reminder: '1.5' };
    const { patch, errors } = draftChanges(saved, draft);
    expect(patch).toEqual({});
    expect(errors).toEqual({
      description: 'Describe the problem.',
      category: 'Say what kind of work this is.',
      reminder: 'Enter minutes as a whole number, like 30.',
    });
    expect(draftChanges(saved, { ...draftFrom(saved), reminder: '0' }).errors).toEqual({
      reminder: 'Enter minutes as a whole number, like 30.',
    });
  });
});
