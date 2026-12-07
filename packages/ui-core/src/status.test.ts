/**
 * The status→tone map is the first thing to move into ui-core because it is
 * pure data with four divergent copies in the apps, and because getting it
 * wrong is visible on every list row in the product.
 *
 * These tests pin the three things a careless consolidation would break.
 */

import {
  ATTENDANCE_STATUS_TONE,
  PRIORITY_TONE,
  REQUEST_STATUS_TONE,
  SHIFT_STATUS_TONE,
  TASK_STATUS_TONE,
  VISITOR_STATUS_TONE,
  knownStatuses,
  statusToTone,
  type StatusDomain,
  type StatusTone,
} from './status';

const TONES: StatusTone[] = ['info', 'progress', 'success', 'warning', 'danger', 'neutral'];

const DOMAINS: StatusDomain[] = [
  'task',
  'visitor',
  'shift',
  'notice',
  'priority',
  'request',
  'attendance',
];

describe('statusToTone', () => {
  it('only ever returns one of the six tones in @marzi/tokens', () => {
    // A seventh tone would need a seventh contrast-tested colour pair, so the
    // map is not allowed to invent one. staff-app's purple ASSIGNED chip is
    // exactly the case this catches.
    for (const domain of DOMAINS) {
      for (const status of knownStatuses(domain)) {
        expect(TONES).toContain(statusToTone(domain, status));
      }
    }
  });

  it('keeps PENDING domain-dependent, because it means two different things', () => {
    // A pending TASK is queued and nobody is blocked → info.
    // A pending VISITOR is a person standing at the gate waiting on a resident
    // to answer → progress. staff-app already renders these differently; a flat
    // status map would have had to silently recolour one of them.
    expect(statusToTone('task', 'PENDING')).toBe('info');
    expect(statusToTone('visitor', 'PENDING')).toBe('progress');
    expect(statusToTone('task', 'PENDING')).not.toBe(statusToTone('visitor', 'PENDING'));
  });

  it('falls back to neutral for a status it has never seen', () => {
    // The backend can add an enum member before the apps know about it. A grey
    // chip is a far better outcome for a resident than a crashed screen.
    expect(statusToTone('task', 'SOME_FUTURE_STATUS')).toBe('neutral');
    expect(statusToTone('visitor', '')).toBe('neutral');
  });

  it('does not use the fallback for anything it claims to know', () => {
    // Guards against the fallback quietly becoming the common case: if someone
    // deletes a map entry, this fails rather than everything turning grey.
    const greyByDesign = new Set(['CHECKED_OUT', 'POLICY', 'LOW', 'CANCELLED', 'CLOSED']);
    for (const domain of DOMAINS) {
      for (const status of knownStatuses(domain)) {
        if (greyByDesign.has(status)) continue;
        expect(statusToTone(domain, status)).not.toBe('neutral');
      }
    }
  });
});

describe('the mappings themselves', () => {
  it('maps every terminal-failure status to danger', () => {
    // These are the ones a user must not miss. Grouping them is the point of
    // having a tone vocabulary at all.
    expect(TASK_STATUS_TONE.REJECTED).toBe('danger');
    expect(TASK_STATUS_TONE.DISPUTED).toBe('danger');
    expect(VISITOR_STATUS_TONE.REJECTED).toBe('danger');
    expect(VISITOR_STATUS_TONE.DENIED).toBe('danger');
    expect(SHIFT_STATUS_TONE.MISSED).toBe('danger');
    expect(PRIORITY_TONE.URGENT).toBe('danger');
    expect(REQUEST_STATUS_TONE.OVERDUE).toBe('danger');
  });

  it('maps every success-shaped status to success', () => {
    expect(TASK_STATUS_TONE.COMPLETED).toBe('success');
    expect(VISITOR_STATUS_TONE.APPROVED).toBe('success');
    expect(VISITOR_STATUS_TONE.CHECKED_IN).toBe('success');
    expect(SHIFT_STATUS_TONE.COMPLETED).toBe('success');
    for (const s of ['RESOLVED', 'COMPLETED', 'ACKNOWLEDGED'] as const) {
      expect(REQUEST_STATUS_TONE[s]).toBe('success');
    }
  });

  it('keeps priority monotonic, so it reads as an escalation', () => {
    // LOW → URGENT must not jump back down the severity ladder.
    const severity: Record<StatusTone, number> = {
      neutral: 0,
      info: 1,
      success: 1,
      progress: 2,
      warning: 3,
      danger: 4,
    };
    const ladder = (['LOW', 'MEDIUM', 'HIGH', 'URGENT'] as const).map(
      (p) => severity[PRIORITY_TONE[p]],
    );
    for (let i = 1; i < ladder.length; i++) {
      expect(ladder[i]).toBeGreaterThan(ladder[i - 1]);
    }
  });

  it('covers every status the two apps actually ship', () => {
    // Transcribed from apps/staff-app/src/lib/status-theme.ts. If a status is
    // added there and not here, its chip silently turns grey — so this list is
    // the contract between the two.
    const shipped: Record<StatusDomain, readonly string[]> = {
      task: ['PENDING', 'ASSIGNED', 'IN_PROGRESS', 'COMPLETED', 'REJECTED', 'DISPUTED'],
      visitor: [
        'PENDING',
        'APPROVED',
        'CHECKED_IN',
        'CHECKED_OUT',
        'LEFT_AT_SECURITY',
        'REJECTED',
        'DENIED',
      ],
      shift: ['SCHEDULED', 'COMPLETED', 'MISSED'],
      // The backend's AttendanceStatus, plus LATE: staff-app shows a day
      // with `isLate` as late whatever its status.
      attendance: ['PRESENT', 'LATE', 'HALF_DAY', 'ABSENT', 'ON_LEAVE'],
      notice: ['WELFARE', 'POLICY', 'SAFETY', 'SCHEDULE'],
      priority: ['LOW', 'MEDIUM', 'HIGH', 'URGENT'],
      request: [
        'PENDING',
        'SUBMITTED',
        'UNDER_REVIEW',
        'IN_PROGRESS',
        'RESOLVED',
        'COMPLETED',
        'ACKNOWLEDGED',
        'CANCELLED',
        'CLOSED',
        'OVERDUE',
      ],
    };
    for (const domain of DOMAINS) {
      expect(knownStatuses(domain).sort()).toEqual([...shipped[domain]].sort());
    }
  });
});

describe('attendance days', () => {
  it('tells a late or half day apart from a present one, and an absence from leave', () => {
    expect(ATTENDANCE_STATUS_TONE.PRESENT).toBe('success');
    expect(ATTENDANCE_STATUS_TONE.LATE).toBe('warning');
    expect(ATTENDANCE_STATUS_TONE.HALF_DAY).toBe('warning');
    expect(ATTENDANCE_STATUS_TONE.ABSENT).toBe('danger');
    expect(ATTENDANCE_STATUS_TONE.ON_LEAVE).toBe('info');
  });
});
