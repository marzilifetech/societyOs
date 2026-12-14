import type { AttendanceRecord } from '@/src/lib/attendance-hours';

/** India Standard Time is UTC+5:30 all year. */
const IST_OFFSET_MS = 330 * 60_000;

/** A row of GET /staff/attendance, with the flags the sheet reports. */
export interface AttendanceCsvRecord extends AttendanceRecord {
  isLate?: boolean | null;
  isEarlyDeparture?: boolean | null;
  lateReason?: string | null;
  earlyReason?: string | null;
}

const HEADER = [
  'Date',
  'Check in',
  'Check out',
  'Hours',
  'Status',
  'Late',
  'Left early',
  'Late reason',
  'Early reason',
];

/** "09:05" in India time, or empty for a time it cannot read. */
function istClock(iso: string | null | undefined): string {
  const ms = iso ? Date.parse(iso) : Number.NaN;
  if (Number.isNaN(ms)) return '';
  return new Date(ms + IST_OFFSET_MS).toISOString().slice(11, 16);
}

/** "8.50" — hours between check-in and check-out; empty while still open. */
function hours(r: AttendanceCsvRecord): string {
  const inMs = r.checkIn ? Date.parse(r.checkIn) : Number.NaN;
  const outMs = r.checkOut ? Date.parse(r.checkOut) : Number.NaN;
  if (Number.isNaN(inMs) || Number.isNaN(outMs)) return '';
  return (Math.max(0, outMs - inMs) / 3_600_000).toFixed(2);
}

/**
 * One cell, safe to open in a spreadsheet: a value a spreadsheet would run
 * as a formula (= + - @, or a leading tab or carriage return) gets a leading
 * apostrophe, and a comma, quote or line break is quoted per RFC 4180.
 */
function cell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/**
 * A month of attendance as CSV, India time, days in order. Starts with a
 * byte-order mark so Excel reads Indic text as UTF-8; lines end CRLF.
 */
export function toAttendanceCsv(records: readonly AttendanceCsvRecord[]): string {
  const rows = [...records]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((r) =>
      [
        r.date.slice(0, 10),
        istClock(r.checkIn),
        istClock(r.checkOut),
        hours(r),
        r.status ?? '',
        r.isLate ? 'Yes' : 'No',
        r.isEarlyDeparture ? 'Yes' : 'No',
        r.lateReason ?? '',
        r.earlyReason ?? '',
      ]
        .map(cell)
        .join(','),
    );
  return `﻿${[HEADER.join(','), ...rows].join('\r\n')}\r\n`;
}
