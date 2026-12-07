/**
 * The admin Staff page: what it says about each person, their leave and
 * their loans — decided here, apart from how it is drawn.
 */

import type { StatusTone } from '@marzi/ui-core';

import type { LeaveStatus } from '@societyos/api-client';

import { humanizeEnum } from '@/lib/display';
import { nationalNumber } from '@/lib/phone-input';

type View = { label: string; tone: StatusTone };

type Standing = {
  /** Account state, from User.status. */
  status?: string | null;
  leavingDate?: string | null;
};

/**
 * Why a person's row needs a second look, if it does. Deactivation blocks
 * sign-in but leaves employment intact, so it needs its own visible state —
 * the row used to look untouched after "Deactivate" reported success.
 */
export function staffStanding(s: Standing): View | null {
  if (s.leavingDate) return { label: 'Ex-staff', tone: 'neutral' };
  if (s.status && s.status !== 'ACTIVE') return { label: humanizeEnum(s.status), tone: 'warning' };
  return null;
}

/** Reactivate for any account that is not active; Deactivate otherwise. */
export function canReactivate(s: Standing): boolean {
  return Boolean(s.status && s.status !== 'ACTIVE');
}

const LEAVE_TONE: Record<string, StatusTone> = {
  PENDING: 'progress',
  APPROVED: 'success',
  REJECTED: 'danger',
  CANCELLED: 'neutral',
};

export function leaveStatusView(status: string): View {
  return { label: humanizeEnum(status), tone: LEAVE_TONE[status] ?? 'neutral' };
}

const LOAN_TONE: Record<string, StatusTone> = {
  PENDING: 'progress',
  APPROVED: 'success',
  REJECTED: 'danger',
  REPAID: 'neutral',
};

export function loanStatusView(status: string): View {
  return { label: humanizeEnum(status), tone: LOAN_TONE[status] ?? 'neutral' };
}

export type LeaveFilter = 'All' | 'PENDING' | 'APPROVED' | 'REJECTED';

export const LEAVE_FILTERS: LeaveFilter[] = ['All', 'PENDING', 'APPROVED', 'REJECTED'];

export function filterLeaves<T extends { status: LeaveStatus }>(
  leaves: T[],
  tab: LeaveFilter,
): T[] {
  return tab === 'All' ? leaves : leaves.filter((l) => l.status === tab);
}

export function leaveCounts(leaves: { status: LeaveStatus }[]): Record<LeaveFilter, number> {
  return {
    All: leaves.length,
    PENDING: filterLeaves(leaves, 'PENDING').length,
    APPROVED: filterLeaves(leaves, 'APPROVED').length,
    REJECTED: filterLeaves(leaves, 'REJECTED').length,
  };
}

/** "Ravi Kumar" → "RK"; "?" for no name. */
export function initials(name: string | null | undefined): string {
  const words = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return '?';
  return words
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');
}

// ─── Adding someone ──────────────────────────────────────────────────────────

export type NewStaffForm = {
  name: string;
  /** As typed or pasted; read through `nationalNumber`. */
  phone: string;
  designation: string;
  categories: string[];
  salary: string;
  department: string;
  gender: string;
  /** `YYYY-MM-DD` from the date picker. */
  dateOfBirth: string;
};

export const EMPTY_NEW_STAFF: NewStaffForm = {
  name: '',
  phone: '',
  designation: '',
  categories: [],
  salary: '',
  department: '',
  gender: '',
  dateOfBirth: '',
};

export function newStaffErrors(
  form: NewStaffForm,
): Partial<Record<'name' | 'phone' | 'designation' | 'salary', string>> {
  const errors: Partial<Record<'name' | 'phone' | 'designation' | 'salary', string>> = {};
  if (!form.name.trim()) errors.name = 'Enter their full name.';
  if (nationalNumber(form.phone).length !== 10) {
    errors.phone = 'Enter all 10 digits of their mobile number.';
  }
  if (!form.designation) errors.designation = 'Choose a designation.';
  const salary = form.salary.trim();
  if (salary && !(Number(salary) > 0)) errors.salary = 'Enter the salary in rupees, like 25000.';
  return errors;
}

/** The POST /admin/staff body: +91 and the ten digits, and only what was given. */
export function newStaffPayload(form: NewStaffForm): Record<string, unknown> {
  const salary = form.salary.trim();
  return {
    phone: `+91${nationalNumber(form.phone)}`,
    name: form.name.trim(),
    designation: form.designation,
    categories: form.categories,
    ...(salary && { salary: Number(salary) }),
    ...(form.department && { department: form.department }),
    ...(form.gender && { gender: form.gender }),
    ...(form.dateOfBirth && { dateOfBirth: form.dateOfBirth }),
  };
}

/**
 * Whom "Mark as left" would act on: the person, for a resignation or a
 * termination; nobody for an ordinary leave — an emergency leave is a leave.
 */
export function leaverToMarkAsLeft(leave: {
  leaveType?: string | null;
  staff?: { id?: string | null } | null;
  staffId?: string | null;
}): string | null {
  const type = (leave.leaveType ?? '').toUpperCase();
  if (type !== 'RESIGNATION' && type !== 'TERMINATION') return null;
  return leave.staff?.id || leave.staffId || null;
}

/**
 * A rate from the leaderboard (a fraction, 0–1) as a percentage, toned
 * against its bar. No figure is a dash — the old page drew it as 0% in red.
 */
export function rateView(
  rate: number | null | undefined,
  bar: { good: number; fair: number },
): View {
  if (rate == null) return { label: '—', tone: 'neutral' };
  const label = `${Math.round(rate * 100)}%`;
  if (rate >= bar.good) return { label, tone: 'success' };
  if (rate >= bar.fair) return { label, tone: 'progress' };
  return { label, tone: 'danger' };
}
