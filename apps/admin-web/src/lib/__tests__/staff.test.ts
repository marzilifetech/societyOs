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
  EMPTY_NEW_STAFF,
  filterLeaves,
  initials,
  leaveCounts,
  leaverToMarkAsLeft,
  leaveStatusView,
  loanStatusView,
  newStaffErrors,
  newStaffPayload,
  rateView,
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

describe('the add-staff form', () => {
  const filled = {
    ...EMPTY_NEW_STAFF,
    name: '  Rajesh Kumar ',
    phone: '98765 43210',
    designation: 'Security Guard',
  };

  it('needs a name, all ten digits and a designation — and says which is missing', () => {
    expect(newStaffErrors(EMPTY_NEW_STAFF)).toEqual({
      name: 'Enter their full name.',
      phone: 'Enter all 10 digits of their mobile number.',
      designation: 'Choose a designation.',
    });
    expect(newStaffErrors({ ...filled, phone: '98765 4321' }).phone).toBe(
      'Enter all 10 digits of their mobile number.',
    );
    expect(newStaffErrors(filled)).toEqual({});
  });

  it('will not take a salary that is not an amount', () => {
    expect(newStaffErrors({ ...filled, salary: 'abc' }).salary).toBe(
      'Enter the salary in rupees, like 25000.',
    );
    expect(newStaffErrors({ ...filled, salary: '0' }).salary).toBe(
      'Enter the salary in rupees, like 25000.',
    );
    expect(newStaffErrors({ ...filled, salary: '25000' })).toEqual({});
  });

  it('sends the number with +91, the name trimmed, and leaves out what was not given', () => {
    expect(newStaffPayload(filled)).toEqual({
      phone: '+919876543210',
      name: 'Rajesh Kumar',
      designation: 'Security Guard',
      categories: [],
    });
  });

  it('sends everything that was given', () => {
    expect(
      newStaffPayload({
        ...filled,
        phone: '+91 98765 43210',
        categories: ['SECURITY'],
        salary: '25000',
        department: 'SECURITY',
        gender: 'MALE',
        dateOfBirth: '1980-04-12',
      }),
    ).toEqual({
      phone: '+919876543210',
      name: 'Rajesh Kumar',
      designation: 'Security Guard',
      categories: ['SECURITY'],
      salary: 25000,
      department: 'SECURITY',
      gender: 'MALE',
      dateOfBirth: '1980-04-12',
    });
  });
});

describe('leaverToMarkAsLeft', () => {
  const staff = { id: 's1', name: 'Asha Rao', role: 'GUARD' };

  it('is the person, for a resignation or a termination', () => {
    expect(leaverToMarkAsLeft({ leaveType: 'RESIGNATION', staff })).toBe('s1');
    expect(leaverToMarkAsLeft({ leaveType: 'termination', staff })).toBe('s1');
  });

  it('falls back to staffId when the staff record carries no id', () => {
    expect(
      leaverToMarkAsLeft({ leaveType: 'RESIGNATION', staff: { ...staff, id: '' }, staffId: 's2' }),
    ).toBe('s2');
  });

  it('is nobody for an ordinary leave — an emergency leave is a leave', () => {
    expect(leaverToMarkAsLeft({ leaveType: 'EMERGENCY', staff })).toBeNull();
    expect(leaverToMarkAsLeft({ leaveType: 'SICK', staff })).toBeNull();
  });
});

describe('rateView', () => {
  it('reads a fraction as a whole percentage, toned against its bar', () => {
    expect(rateView(0.85, { good: 0.8, fair: 0.6 })).toEqual({ label: '85%', tone: 'success' });
    expect(rateView(0.8, { good: 0.8, fair: 0.6 })).toEqual({ label: '80%', tone: 'success' });
    expect(rateView(0.7, { good: 0.8, fair: 0.6 })).toEqual({ label: '70%', tone: 'progress' });
    expect(rateView(0.59, { good: 0.8, fair: 0.6 })).toEqual({ label: '59%', tone: 'danger' });
  });

  it('is a dash, not 0% in red, when there is no figure', () => {
    expect(rateView(undefined, { good: 0.9, fair: 0.75 })).toEqual({ label: '—', tone: 'neutral' });
  });
});
