/**
 * Birthdays on the Notice Board and the Birthdays page. GET
 * /residents/birthdays returns every date of birth, unordered. The board
 * showed the first three under "Upcoming Birthdays", each labelled "Today";
 * the Birthdays page was blank when none fell in the next two weeks.
 *
 * What would make these fail: a birthday months away shown as upcoming; a
 * date labelled "Today" that isn't; the turn of a (leap) year counted wrong.
 */
import { birthdayLabel, daysUntilBirthday, upcomingBirthdays } from '../src/lib/birthdays';

// Local dates, as the phone sees its own day.
const day = (y: number, m: number, d: number) => new Date(y, m - 1, d, 10, 0, 0);
const dob = (m: number, d: number) => new Date(1960, m - 1, d).toISOString();

it('lists only the next two weeks, soonest first, each labelled with its date', () => {
  const today = day(2026, 12, 4);
  const list = [
    { id: 'mar', date: dob(3, 1) },
    { id: 'dec12', date: dob(12, 12) },
    { id: 'dec5', date: dob(12, 5) },
  ];
  const upcoming = upcomingBirthdays(list, today);
  expect(upcoming.map((b) => b.id)).toEqual(['dec5', 'dec12']);
  expect(upcoming.map((b) => birthdayLabel(b.date, today))).toEqual(['5 Dec', '12 Dec']);
});

it('only a birthday on this very day is "Today"', () => {
  const today = day(2026, 12, 4);
  expect(birthdayLabel(dob(12, 4), today)).toBe('Today');
  expect(daysUntilBirthday(dob(12, 4), today)).toBe(0);
});

it('counts across the end of a leap year by calendar date', () => {
  // 31 Dec 2028 (a leap year) → 1 Jan is tomorrow, not "today".
  expect(daysUntilBirthday(dob(1, 1), day(2028, 12, 31))).toBe(1);
});
