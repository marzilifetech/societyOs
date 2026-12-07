/**
 * src/lib/travel.ts — the admin Travel pauses page.
 *
 * What would make these fail: the Pending and Active figures taken from the
 * filtered list (choosing "Pending" showed Active as 0); an unknown status
 * drawn as Pending, as the old page did.
 */
import { describe, expect, it } from 'vitest';

import { travelCounts, travelStatusView } from '@/lib/travel';

describe('travelStatusView', () => {
  it('names and tones every TravelPauseStatus', () => {
    expect(travelStatusView('PENDING')).toEqual({ label: 'Waiting for approval', tone: 'info' });
    expect(travelStatusView('ACTIVE')).toEqual({ label: 'Active', tone: 'success' });
    expect(travelStatusView('COMPLETED')).toEqual({ label: 'Back home', tone: 'neutral' });
    expect(travelStatusView('CANCELLED')).toEqual({ label: 'Cancelled', tone: 'neutral' });
    expect(travelStatusView('EXTENDED')).toEqual({ label: 'Extended', tone: 'neutral' });
  });
});

describe('travelCounts', () => {
  it('counts the whole list, whatever is shown', () => {
    expect(
      travelCounts([
        { status: 'PENDING' },
        { status: 'ACTIVE' },
        { status: 'ACTIVE' },
        { status: 'CANCELLED' },
      ]),
    ).toEqual({ waiting: 1, active: 2, total: 4 });
  });
});
