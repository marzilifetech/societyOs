import { statusLabel, statusToTone, type StatusTone } from '@marzi/ui-core';

import type { Visitor } from '@societyos/api-client';

/** A visitor as /admin/visitors returns it: with the host and the approval. */
export type AdminVisitor = Visitor & {
  resident?: { name: string; unit?: { flatNumber?: string | null; tower?: string | null } };
  /** PENDING | APPROVED | REJECTED | LEFT_AT_SECURITY; null when pre-approved. */
  approvalStatus?: string | null;
  type?: 'GUEST' | 'DELIVERY';
  deliveryPartner?: string | null;
};

export type StatusView = { label: string; tone: StatusTone };

export const STATUS_FILTERS = ['ALL', 'PENDING', 'CHECKED_IN', 'CHECKED_OUT', 'DENIED'] as const;
export type StatusFilter = (typeof STATUS_FILTERS)[number];
export type DateFilter = 'TODAY' | 'WEEK' | 'ALL';
export type ApprovalFilter = 'ALL' | 'NEEDS_APPROVAL';

/**
 * Where the visitor is. "Expected" is a calm info: they are booked, not
 * waiting at the gate — that wait is the approval column's amber.
 */
const STATUS: Record<string, StatusView> = {
  PENDING: { label: 'Expected', tone: 'info' },
  CHECKED_IN: { label: 'Inside', tone: 'success' },
  CHECKED_OUT: { label: 'Checked out', tone: 'neutral' },
  DENIED: { label: 'Denied', tone: 'danger' },
  EXPIRED: { label: 'Expired', tone: 'neutral' },
};

export function visitorStatusView(status: string): StatusView {
  return STATUS[status] ?? { label: statusLabel('visitor', status), tone: 'neutral' };
}

const APPROVAL_LABEL: Record<string, string> = {
  PENDING: 'Needs approval',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  // The resident accepted the delivery but asked for it to stay at the gate.
  LEFT_AT_SECURITY: 'Left at security',
};

/** The resident's answer. No status means the resident pre-approved them. */
export function visitorApprovalView(status: string | null | undefined): StatusView {
  const code = status ?? 'APPROVED';
  return {
    label: APPROVAL_LABEL[code] ?? statusLabel('visitor', code),
    tone: statusToTone('visitor', code),
  };
}

export type VisitorAction = 'approve' | 'reject' | 'check-in' | 'check-out';

/**
 * What the admin can do for this visitor now. Never Check in while the
 * resident has not answered: the approval comes first.
 */
export function visitorActions(v: AdminVisitor): VisitorAction[] {
  if (v.approvalStatus === 'PENDING') return ['approve', 'reject'];
  if (v.status === 'PENDING') return ['check-in'];
  if (v.status === 'CHECKED_IN') return ['check-out'];
  return [];
}

export function filterVisitors(
  list: AdminVisitor[],
  { approval, search }: { approval: ApprovalFilter; search: string },
): AdminVisitor[] {
  const q = search.trim().toLowerCase();
  return list.filter((v) => {
    if (approval === 'NEEDS_APPROVAL' && v.approvalStatus !== 'PENDING') return false;
    if (!q) return true;
    return [v.name, v.phone, v.purpose, v.resident?.name].some((field) =>
      (field ?? '').toLowerCase().includes(q),
    );
  });
}

export function visitorCounts(
  list: AdminVisitor[],
): Record<StatusFilter, number> & { needsApproval: number } {
  const count = (status: string) => list.filter((v) => v.status === status).length;
  return {
    ALL: list.length,
    PENDING: count('PENDING'),
    CHECKED_IN: count('CHECKED_IN'),
    CHECKED_OUT: count('CHECKED_OUT'),
    DENIED: count('DENIED'),
    needsApproval: list.filter((v) => v.approvalStatus === 'PENDING').length,
  };
}

/** The list endpoint for the period and status chosen. */
export function visitorsQuery(date: DateFilter, status: StatusFilter): string {
  const params = new URLSearchParams();
  if (date === 'TODAY') params.set('date', 'today');
  if (date === 'WEEK') params.set('date', 'week');
  if (status !== 'ALL') params.set('status', status);
  const qs = params.toString();
  return `/admin/visitors${qs ? `?${qs}` : ''}`;
}

function clock(iso: string, timeZone?: string): string {
  return new Date(iso).toLocaleTimeString('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone,
  });
}

/** The visit's times in words: "Not in yet", "In at 10:40 am", "10:40 am – 11:35 am". */
export function visitTimes(v: AdminVisitor, timeZone?: string): string {
  if (!v.checkedInAt) return 'Not in yet';
  if (!v.checkedOutAt) return `In at ${clock(v.checkedInAt, timeZone)}`;
  return `${clock(v.checkedInAt, timeZone)} – ${clock(v.checkedOutAt, timeZone)}`;
}
