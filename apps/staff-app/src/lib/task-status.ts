/**
 * A task's status, as the staff app shows and counts it.
 *
 * GET /service-requests/assigned returns every status. A resident's
 * cancellation (CANCELLED) keeps the guard assigned, and the office's
 * "Resolve dispute" closes a job (CLOSED). The screens knew neither, so both
 * sat in Active Tasks as "Pending" for good.
 */
import { statusToTone, type StatusTone as ChipTone } from '@marzi/ui-core';

import { FINISHED_TASK_TONES, TASK_STATUS_TONES, toneFor, type StatusTone } from './status-theme';

const ACTIVE = new Set(['PENDING', 'ASSIGNED', 'IN_PROGRESS']);
const DONE = new Set(['COMPLETED', 'CLOSED']);
const FINISHED = new Set(['COMPLETED', 'CLOSED', 'CANCELLED', 'REJECTED']);
const KNOWN = new Set([...ACTIVE, ...FINISHED, 'DISPUTED']);

/** Work still to do: what Active Tasks, the Pending tile and the briefing count. */
export function isActiveTask(status: string | null | undefined): boolean {
  return ACTIVE.has(status ?? '');
}

/** Done: completed by the guard, or closed by the office. */
export function isDoneTask(status: string | null | undefined): boolean {
  return DONE.has(status ?? '');
}

/** Over, one way or another: no SLA clock runs on it. */
export function isFinishedTask(status: string | null | undefined): boolean {
  return FINISHED.has(status ?? '');
}

/** The tasks.status.* key for a status; an unknown one reads as pending work. */
export function taskStatusKey(status: string | null | undefined): string {
  return status && KNOWN.has(status) ? status : 'PENDING';
}

/** The chip for a status — CLOSED and CANCELLED included, never "Pending". */
export function taskTone(status: string | null | undefined): StatusTone {
  if (status === 'CLOSED' || status === 'CANCELLED') return FINISHED_TASK_TONES[status];
  return toneFor(TASK_STATUS_TONES, status, 'PENDING');
}

/**
 * The design-system tone for a task's chip: the shared task tones, a closed
 * job as done, a cancelled one as over. An unknown status looks like pending
 * work, matching taskStatusKey's label.
 */
export function taskStatusTone(status: string | null | undefined): ChipTone {
  if (status === 'CLOSED') return 'success';
  if (status === 'CANCELLED') return 'neutral';
  return statusToTone('task', taskStatusKey(status));
}
