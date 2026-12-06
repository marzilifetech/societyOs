/**
 * Visitor approval helpers.
 *
 * Visitor.status: EXPECTED | CHECKED_IN | CHECKED_OUT | DENIED | EXPIRED.
 * Visitor.approvalStatus: PENDING | APPROVED | REJECTED | LEFT_AT_SECURITY.
 * POST /visitors/:id/decision returns { decision, applied, visitor } —
 * applied=false means an earlier decision (yours, another family member's or
 * the guard's) already won and `decision` is that earlier one.
 */

export type VisitorLike = { status?: string | null; approvalStatus?: string | null };
export type Message = { title: string; body: string };

const up = (s: string | null | undefined) => String(s ?? '').toUpperCase();

/** A decision is only meaningful while the request is pending and the visitor isn't in/out. */
export function canDecideVisitor(v: VisitorLike): boolean {
  const approval = v.approvalStatus == null ? 'PENDING' : up(v.approvalStatus);
  const status = up(v.status);
  return (
    approval === 'PENDING' && !['CHECKED_IN', 'CHECKED_OUT', 'DENIED', 'EXPIRED'].includes(status)
  );
}

/** What has already happened to a visitor that can no longer be decided on. */
export function visitorSettledMessage(v: VisitorLike): Message {
  switch (up(v.status)) {
    case 'CHECKED_IN':
      return {
        title: 'Already inside',
        body: 'This visitor has already been checked in at the gate.',
      };
    case 'CHECKED_OUT':
      return { title: 'Visit ended', body: 'This visitor has already checked out.' };
    case 'EXPIRED':
      return { title: 'Request expired', body: 'This visitor request has expired.' };
    case 'DENIED':
      return { title: 'Entry denied', body: 'Entry was denied for this visitor.' };
  }
  return decisionMessage(up(v.approvalStatus), true);
}

/** Message for a decision result (or an existing decision). */
export function decisionMessage(decision: string | null | undefined, applied: boolean): Message {
  const d = up(decision);
  const done: Message =
    d === 'APPROVED'
      ? { title: 'Entry Approved', body: 'Security has been notified to let them in.' }
      : d === 'LEFT_AT_SECURITY'
        ? { title: 'Leave at Security', body: 'Security will keep the package at the desk.' }
        : d === 'REJECTED'
          ? { title: 'Entry Denied', body: 'Security has been notified to deny entry.' }
          : { title: 'Decision recorded', body: 'Security has been notified.' };
  if (applied) return done;
  const what =
    d === 'APPROVED'
      ? 'approved'
      : d === 'LEFT_AT_SECURITY'
        ? 'left at security'
        : d === 'REJECTED'
          ? 'denied'
          : 'decided';
  return {
    title: 'Already decided',
    body: `This visitor was already ${what}, so your choice wasn't applied.`,
  };
}

/**
 * Whether a visitor's gate pass can still be used: the visit hasn't started
 * or ended, it wasn't rejected (or turned into a leave-at-security drop) and
 * its validUntil, if any, is still ahead.
 */
export function isGatePassUsable(
  v: VisitorLike & { validUntil?: string | null },
  now: number = Date.now(),
): boolean {
  if (up(v.status) !== 'EXPECTED') return false;
  if (['REJECTED', 'LEFT_AT_SECURITY'].includes(up(v.approvalStatus))) return false;
  if (v.validUntil) {
    const until = new Date(v.validUntil).getTime();
    if (!isNaN(until) && until <= now) return false;
  }
  return true;
}

export type VisitorStatusTone = 'pending' | 'resolved' | 'cancelled' | 'neutral';

const VISIT_STATUS: Record<string, { label: string; tone: VisitorStatusTone }> = {
  EXPECTED: { label: 'Expected', tone: 'pending' },
  CHECKED_IN: { label: 'Checked in', tone: 'resolved' },
  CHECKED_OUT: { label: 'Checked out', tone: 'neutral' },
  DENIED: { label: 'Denied', tone: 'cancelled' },
  EXPIRED: { label: 'Expired', tone: 'neutral' },
};

/**
 * What a visitor's pass says, on the list and on the pass. A rejection only
 * changes approvalStatus, nothing ever writes EXPIRED, and a delivery left at
 * security stays EXPECTED — so all three read "Expected". While the visit is
 * still EXPECTED, the approval (or a lapsed window) decides; once the visitor
 * is in or out, that wins, whatever the approval says.
 */
export function visitorStatusDisplay(
  v: VisitorLike & { validUntil?: string | null },
  now: number = Date.now(),
): { key: string; label: string; tone: VisitorStatusTone } {
  const status = up(v.status);
  if (status === 'EXPECTED') {
    const approval = up(v.approvalStatus);
    if (approval === 'REJECTED') return { key: 'REJECTED', label: 'Rejected', tone: 'cancelled' };
    if (approval === 'LEFT_AT_SECURITY') {
      return { key: 'LEFT_AT_SECURITY', label: 'Left at security', tone: 'neutral' };
    }
    if (!isGatePassUsable(v, now)) return { key: 'EXPIRED', label: 'Expired', tone: 'neutral' };
  }
  const known = VISIT_STATUS[status];
  if (known) return { key: status, ...known };
  const words = status.toLowerCase().replace(/_/g, ' ').trim();
  return {
    key: status,
    label: words.charAt(0).toUpperCase() + words.slice(1),
    tone: 'neutral',
  };
}

/**
 * A delivery partner as a resident should read it. Free text is stored as
 * "Other: <text>" (the backend's validation and the staff lookup need that);
 * alerts read "OTHER: PORTER".
 */
export function deliveryPartnerLabel(partner: string | null | undefined): string | undefined {
  return partner?.replace(/^Other:\s*/i, '').trim() || undefined;
}
