/**
 * What the console shows for a flat and a person, from the shapes the API
 * returns. The backend includes `resident.user` (the name lives on the user)
 * and `resident.flat` ({ block, number }); there is no `resident.name` and no
 * `resident.unit`. Read through these helpers instead of guessing keys.
 */

import type { StatusTone } from '@marzi/ui-core';

type FlatLike = { block?: string | null; number?: string | null } | null | undefined;
type PersonLike =
  | { name?: string | null; user?: { name?: string | null } | null }
  | null
  | undefined;

/** "A-101"; just "101" without a block; "—" when unknown — never "undefined-101". */
export function flatLabel(flat: FlatLike): string {
  const number = flat?.number?.trim();
  if (!number) return '—';
  const block = flat?.block?.trim();
  return block ? `${block}-${number}` : number;
}

/** A person's name from `{ user: { name } }` or `{ name }`; the fallback otherwise. */
export function personName(person: PersonLike, fallback = '—'): string {
  const name = (person?.user?.name ?? person?.name)?.trim();
  return name || fallback;
}

/**
 * Feedback's review state, from its status (SUBMITTED → ACKNOWLEDGED →
 * RESOLVED). There is no `isReviewed` on the API; reading it kept every item
 * "Pending" after "Mark Reviewed".
 */
export function feedbackState(status: string | null | undefined): {
  reviewed: boolean;
  label: 'Pending' | 'Reviewed' | 'Resolved';
} {
  if (status === 'RESOLVED') return { reviewed: true, label: 'Resolved' };
  if (status === 'ACKNOWLEDGED') return { reviewed: true, label: 'Reviewed' };
  return { reviewed: false, label: 'Pending' };
}

/** Codes whose plain words are not the code itself. */
const KNOWN_LABELS: Record<string, string> = {
  FORM_HELP: 'Document help',
  NO_SHOW: 'No-show',
  PAYMENT_CERT: 'Payment certificate',
  WASH_AND_FOLD: 'Wash & fold',
  WASH_AND_IRON: 'Wash & iron',
};

/** An enum code in words: `IN_PROGRESS` → "In progress"; '' for nothing. */
export function humanizeEnum(code: string | null | undefined): string {
  if (!code) return '';
  const known = KNOWN_LABELS[code];
  if (known) return known;
  const words = code.toLowerCase().replace(/_/g, ' ').trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** "1 complaint", "3 complaints" — a count with its noun agreeing. */
export function plural(count: number, singular: string, pluralForm = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : pluralForm}`;
}

const DAY_MS = 86_400_000;

/**
 * Days of leave from the first to the last day, counting both — as the
 * backend and the staff app do. `Math.ceil(to − from)` left out the last day:
 * a one-day leave read "0 days". Null when a date is missing or unreadable.
 */
export function leaveDays(
  from: string | null | undefined,
  to: string | null | undefined,
): number | null {
  if (!from || !to) return null;
  const start = Date.parse(from.slice(0, 10));
  const end = Date.parse(to.slice(0, 10));
  if (Number.isNaN(start) || Number.isNaN(end)) return null;
  return Math.max(1, Math.round((end - start) / DAY_MS) + 1);
}

function dayMonth(value: string | Date): string | null {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    timeZone: 'Asia/Kolkata',
  });
}

/** "4 Dec 2026", in India time; "—" for no date or an unreadable one. */
export function dayLabel(value: string | Date | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  });
}

/**
 * "4 Dec – 5 Dec", or "4 Dec" for one day; "—" without both ends. A visit
 * with no window (a guest-parking request) rendered `new Date(null)` — 1 Jan.
 */
export function dateRange(
  from: string | Date | null | undefined,
  until: string | Date | null | undefined,
): string {
  if (!from || !until) return '—';
  const start = dayMonth(from);
  const end = dayMonth(until);
  if (!start || !end) return '—';
  return start === end ? start : `${start} – ${end}`;
}

/** Who did it, for the audit log: "Priya Sharma · Admin"; "System" for no one. */
export function actorLabel(entry: {
  actorId?: string | null;
  actorName?: string | null;
  actorRole?: string | null;
}): string {
  if (!entry.actorId) return 'System';
  const name = entry.actorName?.trim() || 'Unnamed account';
  const role = humanizeEnum(entry.actorRole);
  return role ? `${name} · ${role}` : name;
}

const SERVICE_REQUEST_STATUS: Record<string, { label: string; tone: StatusTone }> = {
  PENDING: { label: 'Pending', tone: 'info' },
  ASSIGNED: { label: 'Assigned', tone: 'info' },
  IN_PROGRESS: { label: 'In progress', tone: 'progress' },
  COMPLETED: { label: 'Completed', tone: 'success' },
  REJECTED: { label: 'Rejected', tone: 'danger' },
  CLOSED: { label: 'Closed', tone: 'neutral' },
  CANCELLED: { label: 'Cancelled', tone: 'neutral' },
};

/**
 * A service request's status, for the list, the dashboard and the detail —
 * one map, so a status cannot be missing from one of them (CANCELLED was, in
 * two, and showed as "Pending"). An unknown status is shown in words.
 */
export function serviceRequestStatus(status: string | null | undefined): {
  label: string;
  /** For a StatusChip. */
  tone: StatusTone;
} {
  return (
    SERVICE_REQUEST_STATUS[status ?? ''] ?? {
      label: humanizeEnum(status) || '—',

      tone: 'neutral',
    }
  );
}

const LAUNDRY_STATUS: Record<string, { label: string; tone: StatusTone }> = {
  SCHEDULED: { label: 'Scheduled', tone: 'info' },
  PICKED_UP: { label: 'Picked up', tone: 'progress' },
  IN_PROGRESS: { label: 'Washing', tone: 'progress' },
  READY: { label: 'Ready', tone: 'success' },
  DELIVERED: { label: 'Delivered', tone: 'neutral' },
  CANCELLED: { label: 'Cancelled', tone: 'neutral' },
};

/** A laundry booking's status in words, from the backend's LaundryBookingStatus. */
export function laundryStatus(status: string | null | undefined): {
  label: string;
  tone: StatusTone;
} {
  return (
    LAUNDRY_STATUS[status ?? ''] ?? {
      label: humanizeEnum(status) || '—',
      tone: 'neutral',
    }
  );
}

const LAUNDRY_NEXT: Record<string, { status: string; label: string }> = {
  SCHEDULED: { status: 'PICKED_UP', label: 'Mark picked up' },
  PICKED_UP: { status: 'IN_PROGRESS', label: 'Start washing' },
  IN_PROGRESS: { status: 'READY', label: 'Mark ready' },
  READY: { status: 'DELIVERED', label: 'Mark delivered' },
};

/** The one action the console offers on a booking — the next step, or none at the end. */
export function laundryNextStep(
  status: string | null | undefined,
): { status: string; label: string } | null {
  return LAUNDRY_NEXT[status ?? ''] ?? null;
}

/** How many items a vendor order holds, from its JSON `items` list; null if not a list. */
export function orderItemCount(items: unknown): number | null {
  if (!Array.isArray(items)) return null;
  return items.reduce((sum: number, line: unknown) => {
    const quantity = Number((line as { quantity?: unknown } | null)?.quantity);
    return sum + (Number.isFinite(quantity) && quantity > 0 ? quantity : 1);
  }, 0);
}

const WALLET_TXN_STATUS: Record<string, { label: string; tone: StatusTone }> = {
  COMPLETED: { label: 'Completed', tone: 'success' },
  PENDING: { label: 'Pending', tone: 'warning' },
  FAILED: { label: 'Failed', tone: 'danger' },
};

/**
 * A wallet transaction's state (WalletTxnStatus: PENDING | COMPLETED |
 * FAILED). The page keyed SUCCESS, which never comes, so it read "COMPLETED".
 */
export function walletTxnStatus(status: string | null | undefined): {
  label: string;
  tone: StatusTone;
} {
  return WALLET_TXN_STATUS[status ?? ''] ?? { label: humanizeEnum(status) || '—', tone: 'neutral' };
}

const WALLET_TXN_TYPE: Record<string, { label: string; tone: StatusTone }> = {
  CREDIT: { label: 'Credit', tone: 'success' },
  DEBIT: { label: 'Debit', tone: 'warning' },
  REFUND: { label: 'Refund', tone: 'info' },
};

/** A wallet transaction's type: money in, money out, or a refund. */
export function walletTxnType(type: string | null | undefined): {
  label: string;
  tone: StatusTone;
} {
  return WALLET_TXN_TYPE[type ?? ''] ?? { label: humanizeEnum(type) || '—', tone: 'neutral' };
}

/**
 * A top dish on the canteen dashboard: "4.5 avg · 3 ratings". The analytics
 * send ratings per dish, not orders — the card read "undefined orders".
 */
export function topDishSummary(dish: {
  averageRating?: number | null;
  totalRatings?: number | null;
}): string {
  const count = dish.totalRatings ?? 0;
  if (!count) return 'No ratings yet';
  return `${(dish.averageRating ?? 0).toFixed(1)} avg · ${plural(count, 'rating')}`;
}

/** Whether an instant falls on a YYYY-MM-DD calendar day in India. */
export function onIstDay(iso: string | null | undefined, day: string): boolean {
  if (!iso) return false;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return false;
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(date) === day;
}

/** "45 min", "1 h", "2 h 5 min"; "—" when unknown. */
export function durationLabel(minutes: number | null | undefined): string {
  if (minutes == null || !Number.isFinite(minutes)) return '—';
  const m = Math.max(0, Math.round(minutes));
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest ? `${h} h ${rest} min` : `${h} h`;
}
