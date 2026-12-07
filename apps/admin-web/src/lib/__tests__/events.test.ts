/**
 * src/lib/events.ts — creating, editing and listing society events.
 *
 * What would make these fail: the start time read in the browser's zone; a
 * new event allowed to start in the past; the places cut below the number of
 * people already registered (the API checks neither); an event whose day has
 * gone listed as "Upcoming" (nothing ever sets COMPLETED); a cancelled event
 * sorted above the ones people can still attend.
 */
import { describe, expect, it } from 'vitest';

import {
  EMPTY_EVENT,
  eventErrors,
  eventFormFrom,
  eventPayload,
  eventStatusView,
  seatsView,
  sortEvents,
  type EventForm,
} from '@/lib/events';

const NOW = new Date('2026-12-07T06:00:00Z'); // 11:30 IST

const valid: EventForm = {
  ...EMPTY_EVENT,
  title: 'Diwali dinner',
  venue: 'Clubhouse',
  startAt: '2026-12-10T19:00',
};

describe('eventErrors', () => {
  it('accepts a complete new event', () => {
    expect(eventErrors(valid, { now: NOW })).toEqual({});
  });

  it('needs a title, a venue and a start time', () => {
    const errors = eventErrors({ ...EMPTY_EVENT }, { now: NOW });
    expect(Object.keys(errors).sort()).toEqual(['startAt', 'title', 'venue']);
  });

  it('needs a new event to start from now on, read in society time', () => {
    // 11:00 IST today is half an hour ago.
    expect(eventErrors({ ...valid, startAt: '2026-12-07T11:00' }, { now: NOW }).startAt).toBe(
      'Choose a time from now on.',
    );
    expect(eventErrors({ ...valid, startAt: '2026-12-07T12:00' }, { now: NOW }).startAt).toBe(
      undefined,
    );
  });

  it('lets an edit keep a start time that has passed', () => {
    expect(
      eventErrors(
        { ...valid, startAt: '2026-12-01T19:00' },
        { now: NOW, savedStartAt: '2026-12-01T19:00' },
      ),
    ).toEqual({});
  });

  it('takes blank places as no limit, otherwise a whole number of at least 1', () => {
    expect(eventErrors({ ...valid, capacity: '' }, { now: NOW }).capacity).toBeUndefined();
    expect(eventErrors({ ...valid, capacity: '0' }, { now: NOW }).capacity).toBeTruthy();
    expect(eventErrors({ ...valid, capacity: '2.5' }, { now: NOW }).capacity).toBeTruthy();
  });

  it('does not cut the places below the people already registered', () => {
    expect(eventErrors({ ...valid, capacity: '10' }, { now: NOW, registered: 12 }).capacity).toBe(
      '12 people have registered. Allow at least 12 places.',
    );
    expect(
      eventErrors({ ...valid, capacity: '12' }, { now: NOW, registered: 12 }).capacity,
    ).toBeUndefined();
  });
});

describe('eventPayload', () => {
  it('trims, sends society time as an instant, and blank places as no limit', () => {
    expect(eventPayload({ ...valid, title: ' Diwali dinner ', description: '  ' })).toEqual({
      title: 'Diwali dinner',
      description: '',
      category: 'OTHER',
      date: '2026-12-10T13:30:00.000Z',
      venue: 'Clubhouse',
      capacity: null,
    });
    expect(eventPayload({ ...valid, capacity: '40' }).capacity).toBe(40);
  });
});

describe('eventFormFrom', () => {
  it('fills the form in society time', () => {
    expect(
      eventFormFrom({
        title: 'Yoga',
        description: null,
        category: 'SPORTS',
        date: '2026-12-10T01:00:00.000Z',
        venue: 'Garden',
        capacity: null,
      }),
    ).toEqual({
      title: 'Yoga',
      description: '',
      category: 'SPORTS',
      startAt: '2026-12-10T06:30',
      venue: 'Garden',
      capacity: '',
    });
  });
});

describe('eventStatusView', () => {
  it('reads upcoming, past and cancelled from status and date', () => {
    const future = '2026-12-10T13:30:00Z';
    const past = '2026-12-01T13:30:00Z';
    expect(eventStatusView({ status: 'PUBLISHED', date: future }, NOW)).toEqual({
      label: 'Upcoming',
      tone: 'info',
      past: false,
    });
    expect(eventStatusView({ status: 'PUBLISHED', date: past }, NOW)).toEqual({
      label: 'Took place',
      tone: 'neutral',
      past: true,
    });
    expect(eventStatusView({ status: 'COMPLETED', date: future }, NOW).label).toBe('Took place');
    expect(eventStatusView({ status: 'CANCELLED', date: future }, NOW)).toEqual({
      label: 'Cancelled',
      tone: 'danger',
      past: true,
    });
  });
});

describe('sortEvents', () => {
  it('puts upcoming events first, soonest first; then the rest, latest first', () => {
    const events = [
      { id: 'cancelled-soon', status: 'CANCELLED', date: '2026-12-08T00:00:00Z' },
      { id: 'past-old', status: 'PUBLISHED', date: '2026-10-01T00:00:00Z' },
      { id: 'later', status: 'PUBLISHED', date: '2026-12-20T00:00:00Z' },
      { id: 'soon', status: 'PUBLISHED', date: '2026-12-09T00:00:00Z' },
      { id: 'past-recent', status: 'PUBLISHED', date: '2026-12-01T00:00:00Z' },
    ];
    expect(sortEvents(events, NOW).map((e) => e.id)).toEqual([
      'soon',
      'later',
      'cancelled-soon',
      'past-recent',
      'past-old',
    ]);
  });
});

describe('seatsView', () => {
  it('counts places taken against the limit', () => {
    expect(seatsView(12, 40)).toEqual({ label: '12 of 40 places taken', full: false, percent: 30 });
    expect(seatsView(40, 40)).toEqual({ label: 'Full: 40 of 40 places', full: true, percent: 100 });
  });

  it('counts registrations when there is no limit', () => {
    expect(seatsView(1, null)).toEqual({ label: '1 registered', full: false, percent: null });
  });
});
