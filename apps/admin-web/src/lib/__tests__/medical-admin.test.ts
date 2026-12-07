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

import { appointmentCounts, appointmentStatusView } from '@/lib/medical-admin';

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
