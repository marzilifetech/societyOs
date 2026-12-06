/**
 * Birthdays for the Notice Board and the Birthdays page. GET
 * /residents/birthdays returns every date of birth, unordered. Days are
 * counted by calendar date on the phone, so the turn of a (leap) year is
 * right — the old `(day-of-year difference + 365) % 365` was off by one.
 */
const DAY_MS = 86_400_000;

function midnight(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/** Days until the next birthday on this date of birth; 0 for today. */
export function daysUntilBirthday(iso: string, today: Date = new Date()): number {
  const dob = new Date(iso);
  const start = midnight(today);
  let next = new Date(start.getFullYear(), dob.getMonth(), dob.getDate());
  if (next < start) next = new Date(start.getFullYear() + 1, dob.getMonth(), dob.getDate());
  return Math.round((next.getTime() - start.getTime()) / DAY_MS);
}

/** "Today", or the day and month: "12 Dec". */
export function birthdayLabel(iso: string, today: Date = new Date()): string {
  if (daysUntilBirthday(iso, today) === 0) return 'Today';
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

/** Birthdays in the next `days` days (today included), soonest first. */
export function upcomingBirthdays<T extends { date: string }>(
  list: T[],
  today: Date = new Date(),
  days = 14,
): T[] {
  return list
    .filter((b) => b.date && !Number.isNaN(new Date(b.date).getTime()))
    .map((b) => ({ b, inDays: daysUntilBirthday(b.date, today) }))
    .filter(({ inDays }) => inDays <= days)
    .sort((x, y) => x.inDays - y.inDays)
    .map(({ b }) => b);
}
