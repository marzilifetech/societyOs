import { formatWhen } from '@marzi/ui-core';

/** backend notice.dto.ts NoticeCategory, in the order the form offers them. */
export const NOTICE_CATEGORIES = [
  'GENERAL',
  'MAINTENANCE',
  'EVENT',
  'EMERGENCY',
  'FINANCE',
] as const;
export type NoticeCategory = (typeof NOTICE_CATEGORIES)[number];

/** A notice as GET /notices returns it to an admin. */
export type AdminNotice = {
  id: string;
  title: string;
  body?: string | null;
  category?: string | null;
  isPinned?: boolean;
  targetAudience?: string | null;
  createdAt: string;
  expiresAt?: string | null;
  createdBy?: { name?: string | null } | null;
};

/** The create/edit form. `expiresAt` is a date field's YYYY-MM-DD, or ''. */
export type NoticeForm = {
  title: string;
  body: string;
  category: string;
  isPinned: boolean;
  expiresAt: string;
};

export const EMPTY_NOTICE: NoticeForm = {
  title: '',
  body: '',
  category: 'GENERAL',
  isPinned: false,
  expiresAt: '',
};

const IST = 'Asia/Kolkata';

/** "MAINTENANCE" → "Maintenance". A notice with no category is General. */
export function categoryLabel(category: string | null | undefined): string {
  const words = String(category || 'GENERAL')
    .toLowerCase()
    .replace(/_/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/**
 * The pin button's route. The backend's pin route always sets isPinned=true,
 * so a pinned notice must go through unpin.
 */
export function pinAction(notice: Pick<AdminNotice, 'id' | 'isPinned'>): {
  path: string;
  label: string;
  done: string;
} {
  return notice.isPinned
    ? { path: `/notices/${notice.id}/unpin`, label: 'Unpin', done: 'Notice unpinned' }
    : { path: `/notices/${notice.id}/pin`, label: 'Pin to top', done: 'Notice pinned to the top' };
}

/**
 * The chosen date as the END of that day in India. A bare YYYY-MM-DD is read
 * as UTC midnight, which took the notice down at 5:30 am on the chosen day.
 */
export function noticeExpiry(date: string): string | undefined {
  return date ? `${date}T23:59:59+05:30` : undefined;
}

/** A stored expiry as the India date it falls on, for a date field. */
export function expiryDateInput(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('en-CA', { timeZone: IST }).format(d); // YYYY-MM-DD
}

/** "10 Dec 2026", in India time. */
export function shortDate(iso: string | null | undefined, withYear = false): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-IN', {
    timeZone: IST,
    day: 'numeric',
    month: 'short',
    ...(withYear ? { year: 'numeric' } : {}),
  });
}

/** The body for POST /notices and PATCH /notices/:id. */
export function noticePayload(form: NoticeForm) {
  return {
    title: form.title.trim(),
    body: form.body.trim(),
    category: form.category,
    isPinned: form.isPinned,
    expiresAt: noticeExpiry(form.expiresAt),
  };
}

export type PushTarget = 'ALL' | 'BLOCK' | 'FLAT' | 'INDIVIDUAL';

export type PushForm = {
  title: string;
  body: string;
  targetType: PushTarget;
  /** Comma-separated block names, flat numbers or user IDs. */
  targetIds: string;
  /** A datetime-local value, or '' to send now. */
  scheduledAt: string;
};

export const EMPTY_PUSH: PushForm = {
  title: '',
  body: '',
  targetType: 'ALL',
  targetIds: '',
  scheduledAt: '',
};

function ids(raw: string): string[] {
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

/** The body for POST /admin/notifications/push. */
export function pushPayload(form: PushForm): {
  title: string;
  body: string;
  targetType: PushTarget;
  targetIds?: string[];
  scheduledAt?: string;
} {
  const targetIds = form.targetType === 'ALL' ? [] : ids(form.targetIds);
  return {
    title: form.title.trim(),
    body: form.body.trim(),
    targetType: form.targetType,
    ...(targetIds.length > 0 ? { targetIds } : {}),
    ...(form.scheduledAt ? { scheduledAt: new Date(form.scheduledAt).toISOString() } : {}),
  };
}

const TARGET_NOUN: Record<Exclude<PushTarget, 'ALL'>, string> = {
  BLOCK: 'blocks',
  FLAT: 'flats',
  INDIVIDUAL: 'users',
};

/** The confirmation question: what, to whom, when. */
export function pushSummary(form: PushForm): string {
  const who =
    form.targetType === 'ALL'
      ? 'all residents'
      : `${TARGET_NOUN[form.targetType]} ${ids(form.targetIds).join(', ')}`;
  const when = form.scheduledAt ? `at ${formatWhen(new Date(form.scheduledAt))}` : 'now';
  return `Send “${form.title.trim()}” to ${who} ${when}?`;
}
