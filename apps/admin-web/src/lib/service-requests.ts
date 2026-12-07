/**
 * The admin Service requests list: which requests it flags, how it filters,
 * which status moves it offers — decided here, apart from how it is drawn.
 */

import { fromDateTimeLocalValue, toDateTimeLocalValue } from '@/lib/datetime';

type Flat = { block?: string | null; number?: string | null } | null;

export type ServiceRequestRow = {
  id: string;
  category: string;
  description: string;
  status: string;
  createdAt: string;
  scheduledTime?: string | null;
  preferredTime?: string | null;
  reminderMinutes?: number | null;
  isPaid?: boolean;
  rating?: number | string | null;
  disputeReason?: string | null;
  confirmedAt?: string | null;
  autoAssigned?: boolean;
  tags?: string[] | null;
  resident?: {
    id: string;
    name?: string | null;
    user?: { name?: string | null } | null;
    flat?: Flat;
  } | null;
};

/** The status a request can move to next, by hand. */
const NEXT_STATUS: Record<string, string[]> = {
  PENDING: ['ASSIGNED', 'REJECTED'],
  ASSIGNED: ['IN_PROGRESS'],
  IN_PROGRESS: ['COMPLETED'],
};

export function nextStatuses(status: string): string[] {
  return NEXT_STATUS[status] ?? [];
}

const OPEN_STATUSES = new Set(['PENDING', 'ASSIGNED', 'IN_PROGRESS']);
const HOUR = 3_600_000;

/**
 * How long an open request has waited, when that is worth flagging. A
 * finished request is never late — the old badge called a request completed
 * last month "Critical".
 */
export function waitingFlag(
  sr: Pick<ServiceRequestRow, 'status' | 'createdAt'>,
  now: number,
): { label: string; tone: 'danger' | 'progress' } | null {
  if (!OPEN_STATUSES.has(sr.status)) return null;
  const hours = (now - new Date(sr.createdAt).getTime()) / HOUR;
  if (hours > 96) return { label: 'Open 4+ days', tone: 'danger' };
  if (hours > 48) return { label: 'Open 2+ days', tone: 'progress' };
  return null;
}

/** A finished job rated 2 or less, or a job in progress the resident disputes. */
export function isDisputed(
  sr: Pick<ServiceRequestRow, 'status' | 'rating' | 'disputeReason'>,
): boolean {
  const lowRating = sr.status === 'COMPLETED' && sr.rating != null && Number(sr.rating) <= 2;
  return lowRating || (sr.status === 'IN_PROGRESS' && Boolean(sr.disputeReason));
}

/** "urgent, lift ,, urgent" → ['urgent', 'lift']. Empty clears the tags. */
export function parseTags(text: string): string[] {
  return [
    ...new Set(
      text
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
    ),
  ];
}

export type ServiceRequestTab = 'ALL' | 'CREATED' | 'SCHEDULED' | 'COMPLETED';

export function filterByTab<T extends Pick<ServiceRequestRow, 'status' | 'scheduledTime'>>(
  requests: T[],
  tab: ServiceRequestTab,
): T[] {
  switch (tab) {
    case 'CREATED':
      return requests.filter((r) => r.status === 'PENDING');
    case 'SCHEDULED':
      return requests.filter(
        (r) => (r.status === 'ASSIGNED' || r.status === 'IN_PROGRESS') && Boolean(r.scheduledTime),
      );
    case 'COMPLETED':
      return requests.filter((r) => r.status === 'COMPLETED' || r.status === 'CLOSED');
    default:
      return requests;
  }
}

// ─── The detail form ─────────────────────────────────────────────────────────

export type DetailDraft = {
  description: string;
  category: string;
  /** The picker's `YYYY-MM-DDTHH:MM`, in society time. */
  scheduled: string;
  reminder: string;
  isPaid: boolean;
};

type DetailFields = Pick<
  ServiceRequestRow,
  'description' | 'category' | 'scheduledTime' | 'reminderMinutes' | 'isPaid'
>;

export function draftFrom(sr: DetailFields): DetailDraft {
  return {
    description: sr.description ?? '',
    category: sr.category ?? '',
    scheduled: toDateTimeLocalValue(sr.scheduledTime),
    reminder: sr.reminderMinutes == null ? '' : String(sr.reminderMinutes),
    isPaid: Boolean(sr.isPaid),
  };
}

export type DraftErrors = Partial<Record<'description' | 'category' | 'reminder', string>>;

/**
 * What to PATCH: only the fields that changed and are valid. A cleared time or
 * reminder is left as it was — the endpoint has no "remove" for either.
 */
export function draftChanges(
  sr: DetailFields,
  draft: DetailDraft,
): { patch: Record<string, unknown>; errors: DraftErrors } {
  const patch: Record<string, unknown> = {};
  const errors: DraftErrors = {};

  const description = draft.description.trim();
  if (!description) errors.description = 'Describe the problem.';
  else if (description !== sr.description) patch.description = description;

  const category = draft.category.trim();
  if (!category) errors.category = 'Say what kind of work this is.';
  else if (category !== sr.category) patch.category = category;

  const scheduledTime = fromDateTimeLocalValue(draft.scheduled);
  const savedTime = sr.scheduledTime ? new Date(sr.scheduledTime).toISOString() : null;
  if (scheduledTime && scheduledTime !== savedTime) patch.scheduledTime = scheduledTime;

  const reminder = draft.reminder.trim();
  if (reminder && !(/^\d+$/.test(reminder) && Number(reminder) > 0)) {
    errors.reminder = 'Enter minutes as a whole number, like 30.';
  } else if (reminder && Number(reminder) !== sr.reminderMinutes) {
    patch.reminderMinutes = Number(reminder);
  }

  if (draft.isPaid !== Boolean(sr.isPaid)) patch.isPaid = draft.isPaid;

  return { patch, errors };
}
