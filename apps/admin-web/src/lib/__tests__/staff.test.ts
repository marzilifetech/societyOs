/**
 * src/lib/staff.ts — what the admin Staff page says about each person, their
 * leave and their loans, decided apart from how it is drawn.
 *
 * What would make these fail: a deactivated person whose row looks like
 * everyone else's (the "shown as done but not processed" report); a rejected
 * account labelled "Suspended"; a leave or loan status drawn blank or in a
 * calm colour while it waits on the admin; filter counts that disagree with
 * the list; initials that break on a one-word or empty name.
 */
import { describe, expect, it } from 'vitest';

import {
  canReactivate,
  filterLeaves,
  initials,
  leaveCounts,
  leaveStatusView,
  loanStatusView,
  staffStanding,
} from '@/lib/staff';

describe('staffStanding', () => {
  it('says nothing for someone active and employed', () => {
    expect(staffStanding({ status: 'ACTIVE', leavingDate: null })).toBeNull();
    expect(staffStanding({})).toBeNull();
  });

  it('marks someone who has left as ex-staff, whatever their account says', () => {
    expect(staffStanding({ status: 'INACTIVE', leavingDate: '2026-11-30' })).toEqual({
      label: 'Ex-staff',
      tone: 'neutral',
    });
  });

  it('names every account state that blocks sign-in, in its own words', () => {
    expect(staffStanding({ status: 'INACTIVE' })).toEqual({ label: 'Inactive', tone: 'warning' });
    expect(staffStanding({ status: 'PENDING' })).toEqual({ label: 'Pending', tone: 'warning' });
    expect(staffStanding({ status: 'SUSPENDED' })).toEqual({
      label: 'Suspended',
      tone: 'warning',
    });
    expect(staffStanding({ status: 'REJECTED' })).toEqual({ label: 'Rejected', tone: 'warning' });
  });
});

describe('canReactivate', () => {
  it('is offered for any account that is not active, and only then', () => {
    expect(canReactivate({ status: 'INACTIVE' })).toBe(true);
    expect(canReactivate({ status: 'SUSPENDED' })).toBe(true);
    expect(canReactivate({ status: 'ACTIVE' })).toBe(false);
    expect(canReactivate({})).toBe(false);
  });
});

describe('leave and loan status', () => {
  it('a leave waiting on the admin is amber; the rest say how it ended', () => {
    expect(leaveStatusView('PENDING')).toEqual({ label: 'Pending', tone: 'progress' });
    expect(leaveStatusView('APPROVED')).toEqual({ label: 'Approved', tone: 'success' });
    expect(leaveStatusView('REJECTED')).toEqual({ label: 'Rejected', tone: 'danger' });
    expect(leaveStatusView('CANCELLED')).toEqual({ label: 'Cancelled', tone: 'neutral' });
  });

  it('a loan reads the same way, and a repaid loan is finished', () => {
    expect(loanStatusView('PENDING')).toEqual({ label: 'Pending', tone: 'progress' });
    expect(loanStatusView('APPROVED')).toEqual({ label: 'Approved', tone: 'success' });
    expect(loanStatusView('REPAID')).toEqual({ label: 'Repaid', tone: 'neutral' });
  });

  it('a status nobody knows yet still reads as words, in neutral', () => {
    expect(leaveStatusView('ON_HOLD')).toEqual({ label: 'On hold', tone: 'neutral' });
    expect(loanStatusView('WRITTEN_OFF')).toEqual({ label: 'Written off', tone: 'neutral' });
  });
});

describe('leave filters', () => {
  const leaves = [
    { id: 'a', status: 'PENDING' as const },
    { id: 'b', status: 'APPROVED' as const },
    { id: 'c', status: 'PENDING' as const },
    { id: 'd', status: 'CANCELLED' as const },
  ];

  it('each filter shows exactly what its count says', () => {
    const counts = leaveCounts(leaves);
    expect(counts).toEqual({ All: 4, PENDING: 2, APPROVED: 1, REJECTED: 0 });
    for (const tab of ['All', 'PENDING', 'APPROVED', 'REJECTED'] as const) {
      expect([tab, filterLeaves(leaves, tab).length]).toEqual([tab, counts[tab]]);
    }
    expect(filterLeaves(leaves, 'PENDING').map((l) => l.id)).toEqual(['a', 'c']);
  });
});

describe('initials', () => {
  it('is the first letters of the first two words', () => {
    expect(initials('Ravi Kumar Sharma')).toBe('RK');
    expect(initials('  asha   rao ')).toBe('AR');
  });

  it('copes with one word, or none', () => {
    expect(initials('Suresh')).toBe('S');
    expect(initials('')).toBe('?');
    expect(initials(undefined)).toBe('?');
  });
});
