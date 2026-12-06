import { describe, expect, it } from 'vitest';

import {
  SOS_SNOOZE_MS,
  attendanceTiles,
  birthdayLine,
  dashboardDate,
  inboxRows,
  isSnoozed,
  moneyTiles,
  nextEventThisWeek,
  registrationLabel,
  upcomingEvents,
  type DashboardEvent,
} from '@/lib/dashboard';

const NOW = new Date('2026-12-06T06:30:00.000Z'); // Sun 6 Dec, 12:00 IST

const event = (over: Partial<DashboardEvent>): DashboardEvent => ({
  id: 'e',
  title: 'Event',
  startAt: '2026-12-10T12:00:00.000Z',
  venue: 'Clubhouse',
  registeredCount: 0,
  maxAttendees: 0,
  ...over,
});

describe('dashboardDate', () => {
  it('the full date in society time', () => {
    expect(dashboardDate(NOW)).toBe('Sunday, 6 December 2026');
  });
  it('is the IST day, not the UTC day, just after midnight IST', () => {
    expect(dashboardDate(new Date('2026-12-06T19:00:00.000Z'))).toBe('Monday, 7 December 2026');
  });
});

describe('inboxRows', () => {
  const none = {
    activeSos: 0,
    overdueBills: 0,
    pendingResidents: [],
    openComplaints: 0,
    birthdaysToday: 0,
  };

  it('is empty when nothing needs the admin', () => {
    expect(inboxRows(none)).toEqual([]);
  });

  it('ranks by impact: SOS, bills, residents, complaints, birthdays', () => {
    const rows = inboxRows({
      activeSos: 1,
      overdueBills: 2,
      pendingResidents: [{ id: 'r1', name: 'Asha' }],
      openComplaints: 3,
      birthdaysToday: 1,
    });
    expect(rows.map((r) => r.kind)).toEqual([
      'sos',
      'bills',
      'resident',
      'complaints',
      'birthdays',
    ]);
    expect(rows[0]).toMatchObject({ label: '1 open SOS alert', href: '/sos', tone: 'danger' });
    expect(rows[1].label).toBe('2 overdue maintenance bills');
    expect(rows[2]).toMatchObject({ label: 'Approve Asha', href: '/residents/r1' });
    expect(rows[3].label).toBe('3 pending complaints');
    expect(rows[4]).toMatchObject({ label: '1 birthday today', href: '#today-at-society' });
  });

  it('lists at most three residents, and five rows in all', () => {
    const rows = inboxRows({
      ...none,
      activeSos: 2,
      pendingResidents: [1, 2, 3, 4].map((n) => ({ id: `r${n}`, name: `R${n}` })),
      openComplaints: 1,
    });
    expect(rows).toHaveLength(5);
    expect(rows.filter((r) => r.kind === 'resident')).toHaveLength(3);
    expect(rows.some((r) => r.kind === 'complaints')).toBe(true);
  });

  it('a resident with no name falls back to their phone, then a placeholder', () => {
    const rows = inboxRows({
      ...none,
      pendingResidents: [
        { id: 'a', phone: '+919876543210' },
        { id: 'b', name: '  ' },
      ],
    });
    expect(rows.map((r) => r.label)).toEqual(['Approve +919876543210', 'Approve a new resident']);
  });
});

describe('upcomingEvents', () => {
  it('only future, published events, soonest first, at most three', () => {
    const events = [
      event({ id: 'late', startAt: '2026-12-20T10:00:00.000Z', isUpcoming: true }),
      event({ id: 'soon', startAt: '2026-12-07T10:00:00.000Z', isUpcoming: true }),
      event({ id: 'mid', startAt: '2026-12-12T10:00:00.000Z', isUpcoming: true }),
      event({ id: 'later', startAt: '2026-12-25T10:00:00.000Z', isUpcoming: true }),
      event({ id: 'flagged-off', startAt: '2026-12-08T10:00:00.000Z', isUpcoming: false }),
    ];
    expect(upcomingEvents(events, NOW).map((e) => e.id)).toEqual(['soon', 'mid', 'late']);
  });
  it('an older API without isUpcoming: cancelled, draft and past events are out', () => {
    const events = [
      event({ id: 'ok', status: 'PUBLISHED' }),
      event({ id: 'cancelled', status: 'CANCELLED' }),
      event({ id: 'draft', status: 'DRAFT' }),
      event({ id: 'past', startAt: '2026-12-01T10:00:00.000Z' }),
    ];
    expect(upcomingEvents(events, NOW).map((e) => e.id)).toEqual(['ok']);
  });
});

describe('nextEventThisWeek', () => {
  it('the event when it starts within seven days', () => {
    const e = event({ startAt: '2026-12-12T10:00:00.000Z' });
    expect(nextEventThisWeek(e, NOW)).toBe(e);
  });
  it('nothing for an event further out, or no event', () => {
    expect(nextEventThisWeek(event({ startAt: '2026-12-20T10:00:00.000Z' }), NOW)).toBeUndefined();
    expect(nextEventThisWeek(undefined, NOW)).toBeUndefined();
  });
});

describe('registrationLabel', () => {
  it('with a capacity', () => {
    expect(registrationLabel(event({ registeredCount: 12, maxAttendees: 40 }))).toBe(
      '12 of 40 places taken',
    );
  });
  it('without a capacity, never "12 / registered"', () => {
    expect(registrationLabel(event({ registeredCount: 12, maxAttendees: 0 }))).toBe(
      '12 registered',
    );
  });
});

describe('birthdayLine', () => {
  it('no one', () => {
    expect(birthdayLine([])).toEqual({ title: 'No birthdays today', names: '' });
  });
  it('names the first three and counts the rest', () => {
    const people = ['A', 'B', 'C', 'D', 'E'].map((name, i) => ({ id: `${i}`, name }));
    expect(birthdayLine(people)).toEqual({
      title: '5 birthdays today',
      names: 'A, B, C and 2 more',
    });
  });
  it('one person', () => {
    expect(birthdayLine([{ id: '1', name: 'Kamala' }])).toEqual({
      title: '1 birthday today',
      names: 'Kamala',
    });
  });
});

describe('isSnoozed', () => {
  it('snoozed within ten minutes of dismissing', () => {
    expect(SOS_SNOOZE_MS).toBe(10 * 60_000);
    expect(isSnoozed(String(NOW.getTime() - 60_000), NOW)).toBe(true);
  });
  it('back after ten minutes, and never for a missing or garbled value', () => {
    expect(isSnoozed(String(NOW.getTime() - SOS_SNOOZE_MS - 1), NOW)).toBe(false);
    expect(isSnoozed(null, NOW)).toBe(false);
    expect(isSnoozed('soon', NOW)).toBe(false);
  });
  it('a dismissal stamped in the future (clock change) does not snooze forever', () => {
    expect(isSnoozed(String(NOW.getTime() + 60 * 60_000), NOW)).toBe(false);
  });
});

describe('attendanceTiles', () => {
  it('four counts, each with a tone', () => {
    expect(attendanceTiles({ onDuty: 5, checkedOut: 2, onLeave: 1, absent: 3 })).toEqual([
      { label: 'On duty', value: 5, tone: 'success' },
      { label: 'Checked out', value: 2, tone: 'neutral' },
      { label: 'On leave', value: 1, tone: 'info' },
      { label: 'Absent', value: 3, tone: 'danger' },
    ]);
  });
  it('an absence of zero is not shown as danger', () => {
    expect(attendanceTiles({ onDuty: 0, checkedOut: 0, onLeave: 0, absent: 0 })[3].tone).toBe(
      'neutral',
    );
  });
});

describe('moneyTiles', () => {
  it('collected, outstanding and overdue, in Indian grouping, each with a tone', () => {
    expect(
      moneyTiles({
        collected: 845000,
        outstanding: 126500,
        overdue: 38200,
        period: 'December 2026',
      }),
    ).toEqual([
      { label: 'Collected', value: '₹8,45,000', tone: 'success' },
      { label: 'Outstanding', value: '₹1,26,500', tone: 'warning' },
      { label: 'Overdue', value: '₹38,200', tone: 'danger' },
    ]);
  });
  it('nothing overdue is not shown as danger', () => {
    const tiles = moneyTiles({ collected: 0, outstanding: 0, overdue: 0, period: 'x' });
    expect(tiles[2]).toEqual({ label: 'Overdue', value: '₹0', tone: 'neutral' });
  });
});
