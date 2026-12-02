/**
 * Calendar dates ("YYYY-MM-DD") in the phone's local time zone.
 *
 * `toISOString().slice(0, 10)` gives the UTC date, which in India (+05:30) is
 * still YESTERDAY between midnight and 05:30. Bookings, attendance and pickups
 * landed on the wrong day. Every user of this product is in IST, so that
 * window is hit every single night.
 *
 * Moved here from apps/resident-app/src/utils/date.ts: these are pure
 * functions, staff-app needs the same ones (its DateField reimplemented a
 * subset inline), and getting them wrong is a whole-day error on a booking.
 */

const pad = (n: number): string => String(n).padStart(2, '0');

/** The local calendar date of `date` (default: now) as YYYY-MM-DD. */
export function localDateString(date: Date = new Date()): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/**
 * Parses a value from the API or a picker.
 *
 * A bare YYYY-MM-DD is read as LOCAL midnight — the JS default reads it as UTC
 * midnight, which is the bug above. Anything else goes through `new Date`.
 * Returns null when the value is not a date, rather than an Invalid Date that
 * silently renders as "Invalid Date" three components later.
 */
export function parseLocalDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const d = new Date(year, month - 1, day);

  // The components must survive the trip, because the Date constructor ROLLS
  // OVER instead of rejecting: `new Date(2026, 12, 45)` is 14 February 2027.
  // A malformed API value or a typo would otherwise be accepted as a date
  // eleven months away, silently, on a leave request or a booking. Returning
  // null makes the caller handle it — and every caller already treats null as
  // "no value", which is a far better outcome than a confidently wrong date.
  //
  // This also rejects 2026-02-30, which JS reads as 2 March.
  if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day) {
    return null;
  }
  return d;
}

/** The local wall-clock time of `date` as HH:MM, 24-hour. */
export function localTimeString(date: Date): string {
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
