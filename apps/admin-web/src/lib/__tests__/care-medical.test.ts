/**
 * src/lib/care-medical.ts — the Care portal's appointment rules.
 *
 * What would make these fail: a slot that has already gone today still being
 * offered (or tomorrow's slots hidden because the clock is past them); 12 PM
 * or 12 AM read the wrong way round; a rescheduled visit sent for the wrong
 * day because a bare date was read as UTC; a missed visit told it "has been
 * completed"; the date strip starting anywhere but today, or naming a day
 * only by its abbreviation to a screen reader.
 */
import { describe, expect, it } from 'vitest';

import {
  appointmentSummary,
  bookAgainHref,
  dateOptions,
  fmtDateTime,
  isUpcoming,
  removePastSlots,
  slotMinutes,
  statusMeta,
  toStartIso,
} from '@/lib/care-medical';

describe('slotMinutes', () => {
  it.each([
    ['9:05 AM', 545],
    ['12:00 PM', 720],
    ['12:30 AM', 30],
    ['4:30 PM', 990],
    ['16:30', 990],
  ])('%s is %i minutes into the day', (slot, minutes) => {
    expect(slotMinutes(slot)).toBe(minutes);
  });

  it('cannot read a slot without a time', () => {
    expect(slotMinutes('Morning')).toBeNull();
  });
});

describe('removePastSlots', () => {
  const slots = [
    { timeSlot: '9:00 AM', available: true },
    { timeSlot: '11:00 AM', available: true },
    { timeSlot: '4:00 PM', available: false },
    { timeSlot: 'Evening', available: true },
  ];
  const now = new Date(2026, 11, 14, 10, 15);

  it('drops the times already gone today, keeping ones it cannot read', () => {
    expect(removePastSlots(slots, '2026-12-14', now).map((s) => s.timeSlot)).toEqual([
      '11:00 AM',
      '4:00 PM',
      'Evening',
    ]);
  });

  it('keeps every slot on another day', () => {
    expect(removePastSlots(slots, '2026-12-15', now)).toHaveLength(4);
  });
});

describe('dateOptions', () => {
  const days = dateOptions(new Date(2026, 11, 31, 18, 0));

  it('offers a week from today, across the month and year end', () => {
    expect(days.map((d) => d.value)).toEqual([
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
      '2027-01-03',
      '2027-01-04',
      '2027-01-05',
      '2027-01-06',
    ]);
    expect(days[1].day).toBe('1');
  });

  it('calls the first day Today and names every day in full for a screen reader', () => {
    expect(days[0].label).toBe('Today');
    expect(days[1].label).toBe('Fri');
    expect(days[1].fullLabel).toBe('Friday 1 January');
    expect(days[0].fullLabel).toBe('Today, Thursday 31 December');
  });
});

describe('toStartIso', () => {
  it('is the slot on that calendar day, in local time', () => {
    expect(toStartIso('2026-12-14', '10:30 AM')).toBe(new Date(2026, 11, 14, 10, 30).toISOString());
    expect(toStartIso('2026-12-14', '12:15 PM')).toBe(new Date(2026, 11, 14, 12, 15).toISOString());
  });

  it('falls back to the start of the day when the slot has no time', () => {
    expect(toStartIso('2026-12-14', 'Evening')).toBe(new Date(2026, 11, 14).toISOString());
  });
});

describe('fmtDateTime', () => {
  it('writes the date out, with the slot', () => {
    expect(fmtDateTime('2026-12-14', '10:00 AM')).toBe('14 December 2026, 10:00 AM');
    expect(fmtDateTime('2026-12-14')).toBe('14 December 2026');
  });

  it('shows what it was given when it cannot read the date', () => {
    expect(fmtDateTime('soon', '10:00 AM')).toBe('soon, 10:00 AM');
  });
});

describe('statusMeta and appointmentSummary', () => {
  it('treats booked and confirmed as upcoming', () => {
    expect(isUpcoming('BOOKED')).toBe(true);
    expect(isUpcoming('CONFIRMED')).toBe(true);
    expect(isUpcoming('COMPLETED')).toBe(false);
    expect(statusMeta('CONFIRMED')).toEqual({ tone: 'info', label: 'Upcoming' });
  });

  it('never tells a missed visit it was completed', () => {
    expect(statusMeta('NO_SHOW').label).toBe('Missed');
    expect(appointmentSummary('NO_SHOW').title).toBe('Appointment missed');
    expect(appointmentSummary('COMPLETED').title).toBe('Appointment completed');
  });

  it('gives each outcome its own tone', () => {
    expect(appointmentSummary('BOOKED').tone).toBe('info');
    expect(appointmentSummary('COMPLETED').tone).toBe('success');
    expect(appointmentSummary('CANCELLED').tone).toBe('danger');
    expect(appointmentSummary('NO_SHOW').tone).toBe('neutral');
  });
});

describe('bookAgainHref', () => {
  it('returns to the same doctor when it knows who that was', () => {
    expect(bookAgainHref({ doctorId: 'd1' })).toBe('/care/medical/book?doctorId=d1');
    expect(bookAgainHref({})).toBe('/care/medical/book');
  });
});
