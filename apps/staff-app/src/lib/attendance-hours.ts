/** India Standard Time is UTC+5:30 all year. */
const IST_OFFSET_MS = 330 * 60_000;
const DAY_MS = 24 * 60 * 60_000;
/** An open shift older than this is a forgotten check-out, not work. */
const LONGEST_SHIFT_MS = 16 * 60 * 60_000;

/** A row of GET /staff/attendance: `date` is the IST day at UTC midnight. */
export interface AttendanceRecord {
  date: string;
  checkIn?: string | null;
  checkOut?: string | null;
  status?: string | null;
}

export type HoursRange = 'day' | 'week' | 'month';

export interface HoursSummary {
  minutes: number;
  /** Past days with a check-in and no check-out: counted as nothing. */
  missingCheckOuts: number;
}

/** "2026-12-14" — the IST calendar day of an instant. */
function istDay(ms: number): string {
  return new Date(ms + IST_OFFSET_MS).toISOString().slice(0, 10);
}

/** First and last IST day (inclusive, "YYYY-MM-DD") of the range around `now`. */
function rangeDays(range: HoursRange, now: Date): [string, string] {
  const today = istDay(now.getTime());
  if (range === 'day') return [today, today];
  if (range === 'month') return [`${today.slice(0, 7)}-01`, `${today.slice(0, 7)}-31`];
  const midnight = Date.parse(`${today}T00:00:00.000Z`);
  const sinceMonday = (new Date(midnight).getUTCDay() + 6) % 7;
  const monday = midnight - sinceMonday * DAY_MS;
  const toDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);
  return [toDay(monday), toDay(monday + 6 * DAY_MS)];
}

/**
 * Minutes worked in the day, week (Monday–Sunday) or month around `now`,
 * India time. A shift counts on the day it began (a night shift is not split
 * at midnight). A shift still open counts up to now while it is plausibly
 * running (under 16 h); an older one is a forgotten check-out — counted as
 * nothing and reported in `missingCheckOuts`. Leave and absence are nothing.
 */
export function hoursWorked(
  records: readonly AttendanceRecord[],
  range: HoursRange,
  now: Date,
): HoursSummary {
  const [first, last] = rangeDays(range, now);
  let minutes = 0;
  let missingCheckOuts = 0;
  for (const r of records) {
    const day = r.date.slice(0, 10);
    if (day < first || day > last) continue;
    if (r.status === 'ON_LEAVE' || r.status === 'ABSENT') continue;
    const inMs = r.checkIn ? Date.parse(r.checkIn) : Number.NaN;
    if (Number.isNaN(inMs)) continue;
    const outMs = r.checkOut ? Date.parse(r.checkOut) : Number.NaN;
    if (!Number.isNaN(outMs)) {
      minutes += Math.max(0, Math.floor((outMs - inMs) / 60_000));
    } else if (now.getTime() - inMs < LONGEST_SHIFT_MS) {
      minutes += Math.max(0, Math.floor((now.getTime() - inMs) / 60_000));
    } else {
      missingCheckOuts += 1;
    }
  }
  return { minutes, missingCheckOuts };
}

/** "8 h 30 min", "45 min", "0 h". */
export function formatHours(minutes: number): string {
  if (minutes <= 0) return '0 h';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (!h) return `${m} min`;
  return m ? `${h} h ${m} min` : `${h} h`;
}

/**
 * The months whose records are needed for today, this week and this month:
 * this month, and last month too when this week began in it.
 */
export function monthsCovering(now: Date): { month: number; year: number }[] {
  const [monday] = rangeDays('week', now);
  const today = istDay(now.getTime());
  const months = [{ month: Number(today.slice(5, 7)), year: Number(today.slice(0, 4)) }];
  if (monday.slice(0, 7) !== today.slice(0, 7)) {
    months.push({ month: Number(monday.slice(5, 7)), year: Number(monday.slice(0, 4)) });
  }
  return months;
}
