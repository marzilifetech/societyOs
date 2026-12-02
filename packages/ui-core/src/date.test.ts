/**
 * The IST off-by-one-day bug, pinned.
 *
 * Every user of this product is in +05:30, so the window where the UTC date and
 * the local date disagree — local midnight to 05:30 — is hit every single
 * night. A booking made at 00:30 landing on yesterday is the failure these
 * functions exist to prevent.
 *
 * Run under at least UTC and Asia/Kolkata (see TESTING.md §3.7); the fixtures
 * below are written so they hold in both.
 */

import { localDateString, localTimeString, parseLocalDate } from './date';

describe('localDateString', () => {
  it('returns the LOCAL calendar date, not the UTC one', () => {
    // 00:30 local on 15 March. In IST that is 19:00 on 14 March UTC, so
    // toISOString().slice(0,10) would say "2026-03-14" — a day early.
    const d = new Date(2026, 2, 15, 0, 30);
    expect(localDateString(d)).toBe('2026-03-15');
  });

  it('zero-pads month and day', () => {
    expect(localDateString(new Date(2026, 0, 5))).toBe('2026-01-05');
  });

  it('handles the last instant of a day', () => {
    expect(localDateString(new Date(2026, 11, 31, 23, 59, 59))).toBe('2026-12-31');
  });

  it('defaults to now', () => {
    expect(localDateString()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe('parseLocalDate', () => {
  it('reads a bare YYYY-MM-DD as LOCAL midnight', () => {
    // `new Date('2026-03-15')` is UTC midnight, which in IST is 05:30 on the
    // 15th — same day, but in UTC-offset zones it is the 14th. Reading it as
    // local midnight is what makes the value mean the day the user picked.
    const d = parseLocalDate('2026-03-15');
    expect(d).not.toBeNull();
    expect(d?.getFullYear()).toBe(2026);
    expect(d?.getMonth()).toBe(2);
    expect(d?.getDate()).toBe(15);
    expect(d?.getHours()).toBe(0);
  });

  it('round-trips with localDateString', () => {
    for (const ymd of ['2026-01-01', '2026-02-28', '2026-03-15', '2026-12-31']) {
      expect(localDateString(parseLocalDate(ymd) as Date)).toBe(ymd);
    }
  });

  it('still parses a full ISO timestamp', () => {
    expect(parseLocalDate('2026-03-15T10:30:00.000Z')).toBeInstanceOf(Date);
  });

  it('returns null rather than an Invalid Date', () => {
    // An Invalid Date propagates silently and surfaces as the string
    // "Invalid Date" three components later. Null fails at the boundary.
    for (const bad of [null, undefined, '', 'not a date', '2026-13-45']) {
      expect(parseLocalDate(bad)).toBeNull();
    }
  });

  it('rejects a well-formed string that is not a real date', () => {
    // The Date constructor ROLLS OVER rather than rejecting, so the components
    // have to be checked for survival. Without that:
    //   new Date(2026, 12, 45)  →  14 February 2027
    //   new Date(2026,  1, 30)  →  2 March 2026
    // Both would have been accepted silently on a leave request. This was a
    // real bug in the helper inherited from resident-app, found by this test.
    expect(parseLocalDate('2026-13-45')).toBeNull();
    expect(parseLocalDate('2026-02-30')).toBeNull();
    expect(parseLocalDate('2026-00-10')).toBeNull();
    expect(parseLocalDate('2026-04-31')).toBeNull();
    // A real leap day still parses.
    expect(parseLocalDate('2028-02-29')).not.toBeNull();
    expect(parseLocalDate('2026-02-29')).toBeNull();
  });
});

describe('localTimeString', () => {
  it('formats 24-hour wall-clock time', () => {
    expect(localTimeString(new Date(2026, 2, 15, 9, 5))).toBe('09:05');
    expect(localTimeString(new Date(2026, 2, 15, 23, 59))).toBe('23:59');
    expect(localTimeString(new Date(2026, 2, 15, 0, 0))).toBe('00:00');
  });
});
