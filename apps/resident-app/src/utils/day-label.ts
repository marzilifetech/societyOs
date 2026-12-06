import { localDateString } from '@marzi/ui-core';

const shortDay = new Intl.DateTimeFormat('en-IN', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});

/** The calendar day `offset` days from `now`, on the phone's clock, as YYYY-MM-DD. */
export function dayKey(offset = 0, now: Date = new Date()): string {
  return localDateString(new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset));
}

/**
 * "Today" · "Tomorrow" · "Wed, 9 Dec" for a calendar day. Takes YYYY-MM-DD or
 * a @db.Date as the API sends it (UTC midnight), whose first ten characters
 * are the day whatever the phone's time zone.
 */
export function dayLabel(day: string, now: Date = new Date()): string {
  const key = day.slice(0, 10);
  if (key === dayKey(0, now)) return 'Today';
  if (key === dayKey(1, now)) return 'Tomorrow';
  return shortDay.format(new Date(`${key}T00:00:00Z`));
}

/** "18:00" → "6:00 pm"; "09:00" → "9:00 am". */
export function timeLabel(hhmm: string): string {
  const [hours, minutes] = hhmm.split(':').map(Number);
  const total = hours * 60 + (minutes || 0);
  const h = Math.floor(total / 60) % 24;
  const m = String(total % 60).padStart(2, '0');
  return `${h % 12 || 12}:${m} ${h < 12 ? 'am' : 'pm'}`;
}
