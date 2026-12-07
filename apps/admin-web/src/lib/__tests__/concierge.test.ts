/**
 * src/lib/concierge.ts — the admin Concierge page's statuses and next step.
 *
 * What would make these fail: an assigned or accepted request shown as
 * Pending, or left with no action at all (it could only be started from
 * PENDING); a finished request offered a step.
 */
import { describe, expect, it } from 'vitest';

import { conciergeNextStep, conciergeStatusView } from '@/lib/concierge';

describe('conciergeStatusView', () => {
  it('names and tones every ConciergeStatus', () => {
    expect(
      ['PENDING', 'ASSIGNED', 'ACCEPTED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'].map(
        conciergeStatusView,
      ),
    ).toEqual([
      { label: 'Pending', tone: 'info' },
      { label: 'Assigned', tone: 'info' },
      { label: 'Accepted', tone: 'info' },
      { label: 'In progress', tone: 'progress' },
      { label: 'Completed', tone: 'success' },
      { label: 'Cancelled', tone: 'neutral' },
    ]);
  });
});

describe('conciergeNextStep', () => {
  it('starts anything waiting, completes what is under way', () => {
    expect(conciergeNextStep('PENDING')).toEqual({ status: 'IN_PROGRESS', label: 'Start' });
    expect(conciergeNextStep('ASSIGNED')?.status).toBe('IN_PROGRESS');
    expect(conciergeNextStep('ACCEPTED')?.status).toBe('IN_PROGRESS');
    expect(conciergeNextStep('IN_PROGRESS')).toEqual({ status: 'COMPLETED', label: 'Complete' });
  });

  it('offers nothing once a request is closed', () => {
    expect(conciergeNextStep('COMPLETED')).toBeNull();
    expect(conciergeNextStep('CANCELLED')).toBeNull();
  });
});
