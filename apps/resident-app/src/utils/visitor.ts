import { formatWhen, timeAgo, type StatusTone } from '@marzi/ui-core';

import { FREQUENCY_PRESETS, type Day } from '../lib/visitorConfig';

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

const DECIDED: Record<string, { done: Message; what: string }> = {
  APPROVED: {
    done: { title: 'Entry approved', body: 'Security has been notified to let them in.' },
    what: 'approved',
  },
  LEFT_AT_SECURITY: {
    done: { title: 'Left at security', body: 'Security will keep the package at the desk.' },
    what: 'left at security',
  },
  REJECTED: {
    done: { title: 'Entry denied', body: 'Security has been notified to deny entry.' },
    what: 'denied',
  },
};

/** Message for a decision result (or an existing decision). */
export function decisionMessage(decision: string | null | undefined, applied: boolean): Message {
  const known = DECIDED[up(decision)];
  const done = known?.done ?? { title: 'Decision recorded', body: 'Security has been notified.' };
  if (applied) return done;
  const what = known?.what ?? 'decided';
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

const CHIP_TONE: Record<string, StatusTone> = {
  // A live pass: nothing is waiting on the resident, so not amber.
  EXPECTED: 'info',
  CHECKED_IN: 'success',
  CHECKED_OUT: 'neutral',
  DENIED: 'danger',
  REJECTED: 'danger',
  LEFT_AT_SECURITY: 'warning',
  EXPIRED: 'neutral',
};

/**
 * A visitor's chip on the list: "Waiting for you" in amber while a decision is
 * open (ui-core's visitor PENDING), otherwise what the pass says, in the
 * design system's tones.
 */
export function visitorChip(
  v: VisitorLike & { validUntil?: string | null },
  now: number = Date.now(),
): { label: string; tone: StatusTone } {
  if (canDecideVisitor(v)) return { label: 'Waiting for you', tone: 'progress' };
  const display = visitorStatusDisplay(v, now);
  return { label: display.label, tone: CHIP_TONE[display.key] ?? 'neutral' };
}

/** Requests waiting on the resident first, then the newest. Returns a new array. */
export function sortVisitors<T extends VisitorLike & { createdAt?: string | null }>(
  list: readonly T[],
): T[] {
  const time = (v: T) => (v.createdAt ? Date.parse(v.createdAt) : 0);
  return [...list].sort((a, b) => {
    const open = Number(canDecideVisitor(b)) - Number(canDecideVisitor(a));
    return open || time(b) - time(a);
  });
}

/** An open request goes to the decision screen; anything else to the pass. */
export function visitorHref(v: VisitorLike & { id: string }): string {
  return canDecideVisitor(v) ? `/visitor/review/${v.id}` : `/visitor/${v.id}`;
}

/** "Added today, 10:30 am", or "Added on Wed, 2 Dec, 10:30 am" for an earlier day. */
export function addedLine(
  createdAt: string | null | undefined,
  now: Date = new Date(),
): string | null {
  if (!createdAt) return null;
  const at = new Date(createdAt);
  if (Number.isNaN(at.getTime())) return null;
  return `Added ${inSentence(formatWhen(at, now))}`;
}

/** formatWhen mid-sentence: "today, 4:30 pm", or "on Wed, 2 Dec, 4:30 pm". */
function inSentence(when: string): string {
  return /^(Today|Yesterday),/.test(when)
    ? `${when.charAt(0).toLowerCase()}${when.slice(1)}`
    : `on ${when}`;
}

const whenOf = (iso: string | null | undefined, now: Date): string | null => {
  if (!iso) return null;
  const at = new Date(iso);
  return Number.isNaN(at.getTime()) ? null : formatWhen(at, now);
};

export type PassVisitor = VisitorLike & {
  name?: string | null;
  qrToken?: string | null;
  phone?: string | null;
  purpose?: string | null;
  vehicleNo?: string | null;
  createdAt?: string | null;
  validUntil?: string | null;
  entryAt?: string | null;
  exitAt?: string | null;
};

/** What "Share pass" sends: who, the code, until when, and what to do with it. */
export function passShareMessage(v: PassVisitor, now: Date = new Date()): string {
  const until = whenOf(v.validUntil, now);
  return [
    `Gate pass for ${v.name?.trim() || 'your visitor'}`,
    `Code: ${v.qrToken ?? ''}`,
    ...(until ? [`Valid until ${inSentence(until).replace(/^on /, '')}`] : []),
    '',
    'Show this code at the gate.',
  ].join('\n');
}

/** The pass's details as label and value, leaving out anything unknown. */
export function passFacts(v: PassVisitor, now: Date = new Date()): [string, string][] {
  const usable = isGatePassUsable(v, now.getTime());
  const rows: [string, string | null | undefined][] = [
    ['Phone', v.phone],
    ['Purpose', v.purpose],
    ['Vehicle', v.vehicleNo],
    ['Invited', whenOf(v.createdAt, now)],
    ['Valid until', usable ? whenOf(v.validUntil, now) : null],
    ['Checked in', whenOf(v.entryAt, now)],
    ['Checked out', whenOf(v.exitAt, now)],
  ];
  return rows.filter((r): r is [string, string] => !!r[1]?.trim());
}

/**
 * Why a pass that never got used no longer works, or null while it does (and
 * once the visit has happened, which the facts already say).
 */
export function passNotice(v: PassVisitor, now: number = Date.now()): Message | null {
  const status = up(v.status);
  if (status === 'DENIED') {
    return { title: 'Pass cancelled', body: 'The gate will not let them in with this pass.' };
  }
  if (status !== 'EXPECTED' || isGatePassUsable(v, now)) return null;
  switch (up(v.approvalStatus)) {
    case 'REJECTED':
      return { title: 'Turned away', body: 'Entry was refused, so this pass no longer works.' };
    case 'LEFT_AT_SECURITY':
      return { title: 'Left at security', body: 'The delivery is waiting at the security desk.' };
    default:
      return {
        title: 'Pass expired',
        body: 'This pass is past its end time. Invite them again if they are still coming.',
      };
  }
}

/** "Arrived today, 3:20 pm · 10 min ago": when, and how long they have waited. */
export function arrivedLine(
  createdAt: string | null | undefined,
  now: Date = new Date(),
): string | null {
  const when = whenOf(createdAt, now);
  if (!when) return null;
  return `Arrived ${inSentence(when)} · ${timeAgo(createdAt, now)}`;
}

/** The toast after a decision: what the gate does next, or that someone decided first. */
export function decisionToast(result: { decision?: string | null; applied?: boolean }): {
  tone: 'success' | 'warning';
  message: string;
} {
  const applied = result.applied !== false;
  const { title, body } = decisionMessage(result.decision, applied);
  return { tone: applied ? 'success' : 'warning', message: `${title}. ${body}` };
}

// ─── Inviting a visitor ──────────────────────────────────────────────────────

export type InviteForm = { name: string; phone: string; purpose: string; vehicleNo: string };
export type InviteRepeat = { isRecurring: boolean; days: readonly Day[]; until: string };

export const WEEK: readonly Day[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const PHONE_ERROR = 'Enter a 10-digit mobile number.';

/**
 * A phone the guard can actually call: ten digits once a +91 or a leading 0
 * is set aside. Blank is fine; the field is optional.
 */
export function phoneError(phone: string): string | null {
  if (!phone.trim()) return null;
  let digits = phone.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  return digits.length === 10 ? null : PHONE_ERROR;
}

/** Why the pass cannot be made yet, in the order the form asks; null when it can. */
export function inviteError(form: InviteForm, repeat: InviteRepeat): string | null {
  if (!form.name.trim()) return 'Add your visitor’s name.';
  if (repeat.isRecurring && repeat.days.length === 0) return 'Choose the days they come.';
  return phoneError(form.phone);
}

/** The POST /visitors body: trimmed, blanks left out, days in week order. */
export function invitePayload(form: InviteForm, repeat: InviteRepeat): Record<string, unknown> {
  const body: Record<string, unknown> = {};
  (Object.keys(form) as (keyof InviteForm)[]).forEach((key) => {
    const value = form[key].trim();
    if (value) body[key] = value;
  });
  if (repeat.isRecurring) {
    body.isRecurring = true;
    body.recurringDays = WEEK.filter((d) => repeat.days.includes(d));
    if (repeat.until) body.recurringUntil = repeat.until;
  }
  return body;
}

/** The preset that describes exactly these days, or null for a custom set. */
export function presetFor(days: readonly Day[]): string | null {
  const match = FREQUENCY_PRESETS.find(
    (p) => p.days.length === days.length && p.days.every((d) => days.includes(d)),
  );
  return match?.label ?? null;
}

/**
 * How long after arriving a pending visitor still gets the floating gate card
 * (PendingVisitorsPill). A gate approval never expires on the server, so an
 * unanswered prompt stays PENDING forever; past this, the visitor is not
 * plausibly at the gate, and the prompt is answered from the Visitors list.
 */
export const GATE_CARD_WINDOW_MS = 4 * 60 * 60 * 1000;

/**
 * The pending visitors who get the gate card, in the order given. One with no
 * usable arrival time is kept: better an extra prompt than a guest left
 * waiting outside. A future arrival (the phone's clock behind) is kept too.
 */
export function waitingAtGate<T extends VisitorLike & { createdAt?: string | null }>(
  visitors: readonly T[],
  now: Date = new Date(),
): T[] {
  return visitors.filter((v) => {
    if (up(v.approvalStatus) !== 'PENDING') return false;
    const arrived = v.createdAt ? Date.parse(v.createdAt) : Number.NaN;
    if (Number.isNaN(arrived)) return true;
    return now.getTime() - arrived <= GATE_CARD_WINDOW_MS;
  });
}
