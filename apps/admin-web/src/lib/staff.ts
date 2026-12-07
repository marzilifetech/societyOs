/**
 * The admin Staff page: what it says about each person, their leave and
 * their loans — decided here, apart from how it is drawn.
 */

import type { StatusTone } from '@marzi/ui-core';

import type { LeaveStatus } from '@societyos/api-client';

import { humanizeEnum } from '@/lib/display';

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
