/**
 * India Standard Time helpers.
 *
 * Every society in the product operates on IST, but timestamps are stored in
 * UTC and rendered on whatever machine happens to be reading them. Exports and
 * schedule displays that used the host's default zone drifted by the 5h30m
 * offset — the same class of bug that made a service request scheduled for one
 * time consistently display as another.
 *
 * Everything user-facing goes through here so there is exactly one definition
 * of "what time is it for this society".
 */
export const SOCIETY_TIME_ZONE = 'Asia/Kolkata';

/** `YYYY-MM-DD HH:mm` in IST, or '' for null/invalid input. */
export function formatIst(value: Date | string | null | undefined): string {
  if (!value) return '';
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: SOCIETY_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(d);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')} ${get('hour')}:${get('minute')}`;
}

/** `YYYY-MM-DD` in IST. */
export function formatIstDate(value: Date | string | null | undefined): string {
  return formatIst(value).slice(0, 10);
}

/**
 * `Fri, 4 Dec, 10:30 am` in IST, for text people read (push messages,
 * reminders); '' for null/invalid input. Built from parts so the punctuation
 * does not depend on the ICU version.
 */
export function formatIstFriendly(value: Date | string | null | undefined): string {
  if (!value) return '';
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: SOCIETY_TIME_ZONE,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).formatToParts(d);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${get('weekday')}, ${get('day')} ${get('month')}, ${get('hour')}:${get('minute')} ${get('dayPeriod').toLowerCase()}`;
}

/**
 * A billing period as people say it: "2026-12" → "December 2026". A value it
 * cannot read is returned as it is, never "Invalid Date".
 */
export function formatBillingPeriod(period: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(period.trim());
  if (!m) return period;
  const month = Number(m[2]);
  if (month < 1 || month > 12) return period;
  // Mid-month, so no time zone can move it into a neighbouring month.
  return new Date(Date.UTC(Number(m[1]), month - 1, 15)).toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric',
    timeZone: SOCIETY_TIME_ZONE,
  });
}

/** A date in full, in India time: "28 December 2026" (no clock time). */
export function formatIstLongDate(value: Date | string): string {
  return new Date(value).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: SOCIETY_TIME_ZONE,
  });
}

/** India has had no daylight saving since 1945, so the offset is fixed. */
const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;

/**
 * A `YYYY-MM-DD` calendar day in IST as a UTC range for a Prisma filter:
 * `{ gte: midnight, lt: next midnight }`. `setHours()` on the server's clock
 * (UTC) put everything before 05:30 IST on the day before. Null for anything
 * that is not a real calendar day.
 */
export function istDayBounds(day: string): { gte: Date; lt: Date } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!match) return null;
  const [, y, m, d] = match.map(Number);
  const utcMidnight = Date.UTC(y, m - 1, d);
  const check = new Date(utcMidnight);
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== m - 1 || check.getUTCDate() !== d)
    return null;
  const start = utcMidnight - IST_OFFSET_MS;
  return { gte: new Date(start), lt: new Date(start + 24 * 60 * 60 * 1000) };
}
