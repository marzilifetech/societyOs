/**
 * Hours worked (BRD §4.1): today, this week, this month — the society's time.
 *
 * What would make these fail: a forgotten check-out counted as days of work;
 * a shift still running shown as 0; a night shift split or lost at midnight;
 * leave counted as work; the week starting on Sunday or in UTC; another
 * month's days in this month's total.
 */
import { formatHours, hoursWorked, monthsCovering } from '../src/lib/attendance-hours';

/** An instant given as IST wall-clock time. */
const ist = (s: string) => new Date(`${s}+05:30`);
/** A record as GET /staff/attendance sends it: the IST day at UTC midnight. */
const rec = (day: string, checkIn?: string, checkOut?: string, status = 'PRESENT') => ({
  date: `${day}T00:00:00.000Z`,
  checkIn: checkIn ? ist(`${day}T${checkIn}`).toISOString() : null,
  checkOut: checkOut ? checkOut : null,
  status,
});
const out = (dayTime: string) => ist(dayTime).toISOString();

// Monday 14 December 2026.
const MON_NOON = ist('2026-12-14T12:00:00');

describe('hoursWorked', () => {
  it('counts a day in and out', () => {
    const records = [rec('2026-12-14', '09:00:00', out('2026-12-14T17:30:00'))];
    expect(hoursWorked(records, 'day', ist('2026-12-14T20:00:00'))).toEqual({
      minutes: 510,
      missingCheckOuts: 0,
    });
  });

  it('counts a shift still open today up to now', () => {
    const records = [rec('2026-12-14', '09:00:00')];
    expect(hoursWorked(records, 'day', MON_NOON)).toEqual({ minutes: 180, missingCheckOuts: 0 });
  });

  it('counts an open shift on a past day as nothing, and flags it', () => {
    const records = [rec('2026-12-14', '09:00:00')];
    const thursday = ist('2026-12-17T10:00:00');
    expect(hoursWorked(records, 'week', thursday)).toEqual({ minutes: 0, missingCheckOuts: 1 });
  });

  it('keeps counting a night shift that is still open past midnight', () => {
    const records = [rec('2026-12-14', '22:00:00')];
    const tuesday2am = ist('2026-12-15T02:00:00');
    expect(hoursWorked(records, 'week', tuesday2am)).toEqual({ minutes: 240, missingCheckOuts: 0 });
  });

  it('puts a finished night shift on the day it began', () => {
    const records = [rec('2026-12-14', '22:00:00', out('2026-12-15T06:00:00'))];
    const tuesday = ist('2026-12-15T10:00:00');
    expect(hoursWorked(records, 'day', tuesday).minutes).toBe(0);
    expect(hoursWorked(records, 'week', tuesday).minutes).toBe(480);
  });

  it('counts leave and absence as nothing', () => {
    const records = [
      rec('2026-12-14', undefined, undefined, 'ON_LEAVE'),
      rec('2026-12-15', undefined, undefined, 'ABSENT'),
    ];
    expect(hoursWorked(records, 'week', ist('2026-12-16T10:00:00'))).toEqual({
      minutes: 0,
      missingCheckOuts: 0,
    });
  });

  it('runs the week Monday to Sunday, India time', () => {
    const records = [
      rec('2026-12-13', '09:00:00', out('2026-12-13T10:00:00')), // Sunday before
      rec('2026-12-14', '09:00:00', out('2026-12-14T11:00:00')), // Monday
      rec('2026-12-20', '09:00:00', out('2026-12-20T12:00:00')), // Sunday
      rec('2026-12-21', '09:00:00', out('2026-12-21T13:00:00')), // next Monday
    ];
    // Sunday 20 Dec, 11:30 pm IST: still this week.
    expect(hoursWorked(records, 'week', ist('2026-12-20T23:30:00')).minutes).toBe(120 + 180);
    // Monday 14 Dec, 1 am IST is still Sunday 13 Dec in UTC; in India the week is 14–20 Dec
    // (a UTC week would be 7–13 Dec: 60 min).
    expect(hoursWorked(records, 'week', ist('2026-12-14T01:00:00')).minutes).toBe(120 + 180);
  });

  it('totals this month only', () => {
    const records = [
      rec('2026-11-30', '09:00:00', out('2026-11-30T17:00:00')),
      rec('2026-12-01', '09:00:00', out('2026-12-01T17:00:00')),
      rec('2026-12-14', '09:00:00', out('2026-12-14T11:00:00')),
    ];
    expect(hoursWorked(records, 'month', ist('2026-12-14T20:00:00')).minutes).toBe(480 + 120);
  });

  it('never counts a check-out before its check-in', () => {
    const records = [rec('2026-12-14', '09:00:00', out('2026-12-14T08:00:00'))];
    expect(hoursWorked(records, 'day', MON_NOON).minutes).toBe(0);
  });
});

describe('formatHours', () => {
  it.each([
    [0, '0 h'],
    [45, '45 min'],
    [60, '1 h'],
    [510, '8 h 30 min'],
    [10_000, '166 h 40 min'],
  ])('%i minutes reads %s', (minutes, text) => {
    expect(formatHours(minutes)).toBe(text);
  });
});

describe('monthsCovering', () => {
  it('is this month when the week began in it', () => {
    expect(monthsCovering(MON_NOON)).toEqual([{ month: 12, year: 2026 }]);
  });

  it('adds last month when this week began in it', () => {
    // Tuesday 1 Dec 2026: the week began on Monday 30 Nov.
    expect(monthsCovering(ist('2026-12-01T10:00:00'))).toEqual([
      { month: 12, year: 2026 },
      { month: 11, year: 2026 },
    ]);
    // Friday 1 Jan 2027: the week began on Monday 28 Dec 2026.
    expect(monthsCovering(ist('2027-01-01T10:00:00'))).toEqual([
      { month: 1, year: 2027 },
      { month: 12, year: 2026 },
    ]);
  });
});
