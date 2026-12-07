/**
 * src/lib/medical-admin.ts — the admin Medical page's appointment statuses
 * and counts.
 *
 * What would make these fail: an appointment status drawn blank or in a
 * colour that says the wrong thing; a "Total Today" figure that counted
 * whatever the filter showed (the old card's label); a no-show counted as
 * still to come.
 */
import { describe, expect, it } from 'vitest';

import {
  appointmentCounts,
  appointmentStatusView,
  averageResolutionMinutes,
  resolutionMinutes,
  resolutionTone,
} from '@/lib/medical-admin';

describe('appointmentStatusView', () => {
  it('an appointment still to come is info; done is success; cancelled is neutral', () => {
    expect(appointmentStatusView('SCHEDULED')).toEqual({ label: 'Scheduled', tone: 'info' });
    expect(appointmentStatusView('BOOKED')).toEqual({ label: 'Booked', tone: 'info' });
    expect(appointmentStatusView('CONFIRMED')).toEqual({ label: 'Confirmed', tone: 'info' });
    expect(appointmentStatusView('COMPLETED')).toEqual({ label: 'Completed', tone: 'success' });
    expect(appointmentStatusView('CANCELLED')).toEqual({ label: 'Cancelled', tone: 'neutral' });
  });

  it('a no-show is a warning, and an unknown status still reads as words', () => {
    expect(appointmentStatusView('NO_SHOW')).toEqual({ label: 'No-show', tone: 'warning' });
    expect(appointmentStatusView('RESCHEDULED')).toEqual({ label: 'Rescheduled', tone: 'neutral' });
  });
});

describe('appointmentCounts', () => {
  it('counts what is shown, what is done and what is still to come', () => {
    const appts = ['SCHEDULED', 'BOOKED', 'COMPLETED', 'CANCELLED', 'NO_SHOW'].map((status) => ({
      status,
    }));
    expect(appointmentCounts(appts)).toEqual({ shown: 5, completed: 1, upcoming: 2 });
  });
});

describe('SOS resolution time', () => {
  const at = (min: number) => new Date(Date.UTC(2026, 11, 7, 10, min)).toISOString();

  it('is the minutes from the alert to its resolution, or null while open', () => {
    expect(resolutionMinutes({ alertTime: at(0), resolvedAt: at(7) })).toBe(7);
    expect(resolutionMinutes({ alertTime: at(0), resolvedAt: null })).toBeNull();
  });

  it('averages only the alerts that were resolved', () => {
    expect(
      averageResolutionMinutes([
        { alertTime: at(0), resolvedAt: at(4) },
        { alertTime: at(0), resolvedAt: at(8) },
        { alertTime: at(0), resolvedAt: null },
      ]),
    ).toBe(6);
  });

  it('is null, not "0 min" with a tick, when nothing has been resolved', () => {
    expect(averageResolutionMinutes([{ alertTime: at(0), resolvedAt: null }])).toBeNull();
    expect(averageResolutionMinutes([])).toBeNull();
  });

  it('is good within 5 minutes, slow within 10, too slow after', () => {
    expect(resolutionTone(5)).toBe('success');
    expect(resolutionTone(9.5)).toBe('progress');
    expect(resolutionTone(12)).toBe('danger');
  });
});
