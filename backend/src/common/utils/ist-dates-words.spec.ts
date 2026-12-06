/**
 * Bill notifications read "for 2026-12 … due on Mon Dec 28 2026". These say
 * it as people do: "December 2026", "28 December 2026" — in India time.
 *
 * What would make these fail: a raw period or a US-style date again; a date
 * shown on the wrong day for a server in UTC.
 */
import { formatBillingPeriod, formatIstLongDate } from './ist-time.util';

it('a billing period reads as month and year', () => {
  expect(formatBillingPeriod('2026-12')).toBe('December 2026');
  expect(formatBillingPeriod('2027-01')).toBe('January 2027');
});

it('a period it cannot read is passed through, never "Invalid Date"', () => {
  expect(formatBillingPeriod('Q4-2026')).toBe('Q4-2026');
});

it('a due date reads in full, in India time', () => {
  // 20:00 UTC on 27 Dec is already 28 Dec in India.
  expect(formatIstLongDate(new Date('2026-12-27T20:00:00.000Z'))).toBe('28 December 2026');
});
