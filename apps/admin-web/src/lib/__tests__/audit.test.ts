/**
 * src/lib/audit.ts — the admin Audit log's query and labels.
 *
 * What would make these fail: a day filter read in the browser's zone or as
 * UTC midnight (an IST evening falls on the wrong day); "to" stopping at the
 * start of its day, so the last day chosen shows nothing; blank filters sent
 * as empty strings the API would match against.
 */
import { describe, expect, it } from 'vitest';

import { auditActionLabel, auditQuery } from '@/lib/audit';

describe('auditQuery', () => {
  it('sends only the filters that are set', () => {
    expect(auditQuery({ take: 50 })).toBe('take=50');
    expect(
      auditQuery({ take: 50, cursor: 'c1', actorId: 'u1', action: ' approve ', entity: '' }),
    ).toBe('take=50&cursor=c1&adminId=u1&action=approve');
  });

  it('bounds the days in society time, the last day included', () => {
    const q = new URLSearchParams(auditQuery({ take: 50, from: '2026-12-01', to: '2026-12-07' }));
    // 00:00 IST on the 1st, and the last millisecond of the 7th in IST.
    expect(q.get('from')).toBe('2026-11-30T18:30:00.000Z');
    expect(q.get('to')).toBe('2026-12-07T18:29:59.999Z');
  });

  it('ignores a day that is not a date', () => {
    expect(auditQuery({ take: 50, from: 'soon' })).toBe('take=50');
  });
});

describe('auditActionLabel', () => {
  it('reads codes in either case as words', () => {
    expect(auditActionLabel('STAFF_TRANSFERRED')).toBe('Staff transferred');
    expect(auditActionLabel('deny')).toBe('Deny');
    expect(auditActionLabel('resident.approve')).toBe('Resident approve');
  });
});
