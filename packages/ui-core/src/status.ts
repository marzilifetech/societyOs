/**
 * Domain status → visual tone. One map, platform-free, unit-testable.
 *
 * WHAT THIS REPLACES
 *
 * Four unrelated mappings for the same idea:
 *   - apps/staff-app/src/lib/status-theme.ts — five Records of raw Tailwind
 *     class pairs (`bg-blue-100 dark:bg-blue-950/60`)
 *   - apps/resident-app/src/components/ui/StatusChip.tsx — eight tones as
 *     inline rgba triples
 *   - apps/resident-app/src/components/ui/redesign.tsx — the `rd` kit's third
 *     set
 *   - inline ternaries in individual screens
 *
 * WHY IT IS KEYED BY DOMAIN AND NOT BY A SINGLE FLAT STATUS NAME
 *
 * Because `PENDING` genuinely means two different things, and the apps already
 * say so: in staff-app a PENDING *task* is blue (`info` — queued, nothing owed
 * by you) and a PENDING *visitor* is amber (`progress` — someone is standing at
 * the gate waiting on you). A flat map would have to pick one and silently
 * recolour the other. Keeping the domain in the key keeps both correct.
 *
 * THREE DISAGREEMENTS THIS SURFACES RATHER THAN RESOLVES
 *
 * 1. `PENDING`: blue for tasks, amber for visitors, within staff-app. Correct,
 *    per above, and now explicit rather than accidental.
 * 2. resident-app renders `progress` in BURGUNDY (brand) while staff-app
 *    renders in-progress in AMBER. Mapped to `progress` (amber) here because
 *    amber is the shared meaning of "being worked on" and the brand colour on
 *    a status chip competes with real brand actions. A product call —
 *    flagged, and the resident chips do not change until a screen migrates.
 * 3. `LEFT_AT_SECURITY` is the only user of orange in either app. Mapped to
 *    `warning`, the nearest tone, which is a real (small) visual change when
 *    that screen migrates.
 *
 * The tones themselves are in @marzi/tokens (semantic.ts) and are
 * contrast-tested there.
 */

import type { StatusTone } from './contract';

export type { StatusTone };

/** Staff task lifecycle. */
export type TaskStatus =
  | 'PENDING'
  | 'ASSIGNED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'REJECTED'
  | 'DISPUTED';

export const TASK_STATUS_TONE: Record<TaskStatus, StatusTone> = {
  // Queued, nobody is blocked. Blue in both apps today.
  PENDING: 'info',
  // Owned but not started. staff-app uses purple, which is not a tone we keep —
  // there is no "assigned" colour in the palette and inventing one would mean a
  // seventh tone for one status. `info` keeps it in the same family as PENDING,
  // which is what it is: not yet acted on.
  ASSIGNED: 'info',
  IN_PROGRESS: 'progress',
  COMPLETED: 'success',
  REJECTED: 'danger',
  DISPUTED: 'danger',
};

/** Visitor gate approval. */
export type VisitorApprovalStatus =
  | 'PENDING'
  | 'APPROVED'
  | 'CHECKED_IN'
  | 'CHECKED_OUT'
  | 'LEFT_AT_SECURITY'
  | 'REJECTED'
  | 'DENIED';

export const VISITOR_STATUS_TONE: Record<VisitorApprovalStatus, StatusTone> = {
  // Amber, NOT blue: someone is at the gate waiting on a resident to answer.
  PENDING: 'progress',
  APPROVED: 'success',
  CHECKED_IN: 'success',
  CHECKED_OUT: 'neutral',
  // The only orange in either app. `warning` is the nearest tone; see §3 above.
  LEFT_AT_SECURITY: 'warning',
  REJECTED: 'danger',
  DENIED: 'danger',
};

/** Staff shift. */
export type ShiftStatus = 'SCHEDULED' | 'COMPLETED' | 'MISSED';

export const SHIFT_STATUS_TONE: Record<ShiftStatus, StatusTone> = {
  SCHEDULED: 'info',
  COMPLETED: 'success',
  MISSED: 'danger',
};

/** Notice category. Not a status, but it uses the same chip. */
export type NoticeCategory = 'WELFARE' | 'POLICY' | 'SAFETY' | 'SCHEDULE';

export const NOTICE_CATEGORY_TONE: Record<NoticeCategory, StatusTone> = {
  WELFARE: 'success',
  POLICY: 'neutral',
  SAFETY: 'danger',
  SCHEDULE: 'progress',
};

/** Request priority. */
export type Priority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';

export const PRIORITY_TONE: Record<Priority, StatusTone> = {
  LOW: 'neutral',
  MEDIUM: 'info',
  HIGH: 'progress',
  URGENT: 'danger',
};

/** Resident-facing request lifecycle, as resident-app names it. */
export type RequestStatus =
  | 'PENDING'
  | 'SUBMITTED'
  | 'UNDER_REVIEW'
  | 'IN_PROGRESS'
  | 'RESOLVED'
  | 'COMPLETED'
  | 'ACKNOWLEDGED'
  | 'CANCELLED'
  | 'CLOSED'
  | 'OVERDUE';

export const REQUEST_STATUS_TONE: Record<RequestStatus, StatusTone> = {
  PENDING: 'info',
  SUBMITTED: 'info',
  UNDER_REVIEW: 'progress',
  IN_PROGRESS: 'progress',
  RESOLVED: 'success',
  COMPLETED: 'success',
  ACKNOWLEDGED: 'success',
  CANCELLED: 'neutral',
  CLOSED: 'neutral',
  OVERDUE: 'danger',
};

/**
 * A day on the staff attendance calendar: the backend's AttendanceStatus,
 * plus LATE, which staff-app shows for a day with `isLate` whatever its
 * status. Late and half days are warnings, not successes; leave is planned,
 * so it is information, not a failure.
 */
export type AttendanceDayStatus = 'PRESENT' | 'LATE' | 'HALF_DAY' | 'ABSENT' | 'ON_LEAVE';

export const ATTENDANCE_STATUS_TONE: Record<AttendanceDayStatus, StatusTone> = {
  PRESENT: 'success',
  LATE: 'warning',
  HALF_DAY: 'warning',
  ABSENT: 'danger',
  ON_LEAVE: 'info',
};

/** Every domain the chip serves. */
export type StatusDomain =
  | 'task'
  | 'visitor'
  | 'shift'
  | 'notice'
  | 'priority'
  | 'request'
  | 'attendance';

const DOMAINS = {
  task: TASK_STATUS_TONE,
  visitor: VISITOR_STATUS_TONE,
  shift: SHIFT_STATUS_TONE,
  notice: NOTICE_CATEGORY_TONE,
  priority: PRIORITY_TONE,
  request: REQUEST_STATUS_TONE,
  attendance: ATTENDANCE_STATUS_TONE,
} as const satisfies Record<StatusDomain, Record<string, StatusTone>>;

/**
 * Resolve a status to its tone.
 *
 * Falls back to `neutral` rather than throwing, and that is deliberate: the
 * backend can add an enum member before the apps know about it, and a grey chip
 * is a far better outcome for a resident than a crashed screen. The fallback is
 * asserted in a test so it cannot quietly become the common case.
 */
export function statusToTone(domain: StatusDomain, status: string): StatusTone {
  const map = DOMAINS[domain] as Record<string, StatusTone | undefined>;
  return map[status] ?? 'neutral';
}

/** Every status the library knows, per domain. For exhaustiveness tests. */
export function knownStatuses(domain: StatusDomain): string[] {
  return Object.keys(DOMAINS[domain]);
}

/** Words that read better than the code would, per domain. */
const LABEL_OVERRIDES: Partial<Record<StatusDomain, Record<string, string>>> = {
  request: { UNDER_REVIEW: 'Being reviewed', OVERDUE: 'Overdue' },
  visitor: { LEFT_AT_SECURITY: 'Left at security' },
};

/**
 * A status as words: `IN_PROGRESS` → "In progress". Unknown statuses still
 * read as words (the backend can add one before the apps know about it).
 */
export function statusLabel(domain: StatusDomain, status: string): string {
  const override = LABEL_OVERRIDES[domain]?.[status];
  if (override) return override;
  const words = status.toLowerCase().replace(/_/g, ' ').trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}
