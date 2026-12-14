/**
 * Attendance as a CSV a supervisor or the staff member can open in a
 * spreadsheet (BRD §4.1).
 *
 * What would make these fail: UTC times; a comma, quote or line break in a
 * reason breaking the columns; a reason starting with = + - @ run as a
 * formula when the file is opened (CSV injection); Indic names garbled in
 * Excel for want of a byte-order mark; rows out of date order.
 */
import { toAttendanceCsv } from '../src/lib/attendance-csv';

const ist = (s: string) => new Date(`${s}+05:30`).toISOString();
const row = (over: Record<string, unknown> = {}) => ({
  date: '2026-12-14T00:00:00.000Z',
  checkIn: ist('2026-12-14T09:00:00'),
  checkOut: ist('2026-12-14T17:30:00'),
  status: 'PRESENT',
  isLate: false,
  isEarlyDeparture: false,
  lateReason: null,
  earlyReason: null,
  ...over,
});
const lines = (csv: string) => csv.replace(/^﻿/, '').split('\r\n');

it('starts with a byte-order mark and the header row, lines ending CRLF', () => {
  const csv = toAttendanceCsv([row()]);
  expect(csv.startsWith('﻿')).toBe(true);
  expect(lines(csv)[0]).toBe(
    'Date,Check in,Check out,Hours,Status,Late,Left early,Late reason,Early reason',
  );
  expect(csv.endsWith('\r\n')).toBe(true);
});

it('writes each day in India time, with hours to two places', () => {
  expect(lines(toAttendanceCsv([row()]))[1]).toBe('2026-12-14,09:00,17:30,8.50,PRESENT,No,No,,');
});

it('leaves check-out and hours empty for a day still open, and says Yes for late and early', () => {
  const csv = toAttendanceCsv([
    row({ checkOut: null, isLate: true, isEarlyDeparture: true, lateReason: 'Bus late' }),
  ]);
  expect(lines(csv)[1]).toBe('2026-12-14,09:00,,,PRESENT,Yes,Yes,Bus late,');
});

it('quotes commas, quotes and line breaks', () => {
  const csv = toAttendanceCsv([
    row({ lateReason: 'Bus, then an "auto"', earlyReason: 'Two\nlines' }),
  ]);
  expect(csv).toContain(',"Bus, then an ""auto""","Two\nlines"\r\n');
});

it.each(['=HYPERLINK("http://x")', '+919800000001', '-5', '@SUM(A1)', '\tTab', '\rCR'])(
  'never lets a reason starting %p run as a formula',
  (reason) => {
    const csv = toAttendanceCsv([row({ earlyReason: reason })]);
    const lastCell = lines(csv)[1].split(',').slice(8).join(',');
    expect(lastCell.replace(/^"/, '').startsWith("'")).toBe(true);
  },
);

it('puts the days in date order', () => {
  const csv = toAttendanceCsv([
    row({ date: '2026-12-15T00:00:00.000Z', checkIn: ist('2026-12-15T09:00:00'), checkOut: null }),
    row(),
  ]);
  expect(lines(csv)[1].startsWith('2026-12-14')).toBe(true);
  expect(lines(csv)[2].startsWith('2026-12-15')).toBe(true);
});
