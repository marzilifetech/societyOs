/**
 * Formats people read, Indian and in IST — whatever timezone the device or
 * the server is in. Every society runs on IST; a phone set to another zone, or
 * a server in UTC, must not move a visit to the wrong hour (the service
 * reminder bug).
 */

const IST = 'Asia/Kolkata';

/** `₹1,25,000`; paise only when there are some (`₹1,250.50`); a real minus sign. */
export function formatINR(amount: number): string {
  const abs = Math.abs(amount);
  const whole = Number.isInteger(abs);
  const s = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(abs);
  return amount < 0 ? `−${s}` : s;
}

function istParts(d: Date, withYear: boolean) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: IST,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    ...(withYear ? { year: 'numeric' as const } : {}),
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  return {
    weekday: get('weekday'),
    day: get('day'),
    month: get('month'),
    year: get('year'),
    time: `${get('hour')}:${get('minute')} ${get('dayPeriod').toLowerCase()}`,
  };
}

function istDayKey(d: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: IST }).format(d); // YYYY-MM-DD
}

/**
 * "Today, 4:30 pm" · "Yesterday, 9:05 pm" · "Sat, 28 Nov, 9:00 am" ·
 * "28 Nov 2025, 9:00 am" for another year.
 */
export function formatWhen(date: Date, now: Date = new Date()): string {
  const day = istDayKey(date);
  const yesterday = istDayKey(new Date(now.getTime() - 24 * 3_600_000));
  const sameYear = day.slice(0, 4) === istDayKey(now).slice(0, 4);
  const p = istParts(date, !sameYear);
  if (day === istDayKey(now)) return `Today, ${p.time}`;
  if (day === yesterday) return `Yesterday, ${p.time}`;
  if (sameYear) return `${p.weekday}, ${p.day} ${p.month}, ${p.time}`;
  return `${p.day} ${p.month} ${p.year}, ${p.time}`;
}

/** `+91 ••••• 43210`: enough to recognise, not enough to copy. */
export function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  const last5 = digits.slice(-5);
  const hasCountry = phone.trim().startsWith('+') && digits.length > 10;
  const country = hasCountry ? `+${digits.slice(0, digits.length - 10)} ` : '';
  return `${country}••••• ${last5}`;
}

/** `B-101`, or just the number when there is no block. */
export function flatLabel(
  flat: { block?: string | null; number?: string | null } | null | undefined,
): string {
  if (!flat?.number) return '';
  return flat.block ? `${flat.block}-${flat.number}` : flat.number;
}

/** "1 vote", "3 votes" — a count whose noun agrees with it. */
export function plural(count: number, singular: string, pluralForm = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : pluralForm}`;
}

const MINUTE_MS = 60_000;

/**
 * "just now", "45 min ago", "1 hr ago", "5 hrs ago", "1 day ago". '' for a
 * missing or unreadable date. A time slightly ahead (device clock skew) is
 * "just now", never a negative count.
 */
export function timeAgo(
  value: string | number | Date | null | undefined,
  now: Date = new Date(),
): string {
  if (value === null || value === undefined || value === '') return '';
  const then = value instanceof Date ? value : new Date(value);
  const ms = now.getTime() - then.getTime();
  if (Number.isNaN(ms)) return '';
  const minutes = Math.floor(ms / MINUTE_MS);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${plural(hours, 'hr')} ago`;
  return `${plural(Math.floor(hours / 24), 'day')} ago`;
}
