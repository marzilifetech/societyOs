/**
 * What the console shows for a flat and a person, from the shapes the API
 * returns. The backend includes `resident.user` (the name lives on the user)
 * and `resident.flat` ({ block, number }); there is no `resident.name` and no
 * `resident.unit`. Read through these helpers instead of guessing keys.
 */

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

const VISITOR_APPROVAL: Record<string, { label: string; color: string }> = {
  PENDING: { label: 'Needs approval', color: 'bg-amber-100 text-amber-700' },
  APPROVED: { label: 'Approved', color: 'bg-green-100 text-green-700' },
  REJECTED: { label: 'Rejected', color: 'bg-red-100 text-red-700' },
  // The resident accepted the delivery but asked for it to stay at the gate.
  LEFT_AT_SECURITY: { label: 'Left at security', color: 'bg-blue-100 text-blue-700' },
};

/** A visitor's approval in words; no status means pre-approved by the resident. */
export function visitorApproval(status: string | null | undefined): {
  label: string;
  color: string;
} {
  return (
    VISITOR_APPROVAL[status ?? 'APPROVED'] ?? {
      label: humanizeEnum(status) || '—',
      color: 'bg-gray-100 text-gray-600',
    }
  );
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

const SERVICE_REQUEST_STATUS: Record<string, { label: string; color: string }> = {
  PENDING: { label: 'Pending', color: 'bg-blue-100 text-blue-700' },
  ASSIGNED: { label: 'Assigned', color: 'bg-purple-100 text-purple-700' },
  IN_PROGRESS: { label: 'In progress', color: 'bg-amber-100 text-amber-700' },
  COMPLETED: { label: 'Completed', color: 'bg-green-100 text-green-700' },
  REJECTED: { label: 'Rejected', color: 'bg-red-100 text-red-700' },
  CLOSED: { label: 'Closed', color: 'bg-gray-100 text-gray-600' },
  CANCELLED: { label: 'Cancelled', color: 'bg-gray-100 text-gray-600' },
};

/**
 * A service request's status, for the list, the dashboard and the detail —
 * one map, so a status cannot be missing from one of them (CANCELLED was, in
 * two, and showed as "Pending"). An unknown status is shown in words.
 */
export function serviceRequestStatus(status: string | null | undefined): {
  label: string;
  color: string;
} {
  return (
    SERVICE_REQUEST_STATUS[status ?? ''] ?? {
      label: humanizeEnum(status) || '—',
      color: 'bg-gray-100 text-gray-600',
    }
  );
}

const LAUNDRY_STATUS: Record<string, { label: string; color: string }> = {
  SCHEDULED: { label: 'Scheduled', color: 'bg-amber-100 text-amber-700' },
  PICKED_UP: { label: 'Picked up', color: 'bg-blue-100 text-blue-700' },
  IN_PROGRESS: { label: 'Washing', color: 'bg-blue-100 text-blue-700' },
  READY: { label: 'Ready', color: 'bg-purple-100 text-purple-700' },
  DELIVERED: { label: 'Delivered', color: 'bg-green-100 text-green-700' },
  CANCELLED: { label: 'Cancelled', color: 'bg-gray-100 text-gray-600' },
};

/** A laundry booking's status in words, from the backend's LaundryBookingStatus. */
export function laundryStatus(status: string | null | undefined): { label: string; color: string } {
  return (
    LAUNDRY_STATUS[status ?? ''] ?? {
      label: humanizeEnum(status) || '—',
      color: 'bg-gray-100 text-gray-600',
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

const WALLET_TXN_STATUS: Record<string, { label: string; color: string }> = {
  COMPLETED: { label: 'Completed', color: 'bg-green-100 text-green-700' },
  PENDING: { label: 'Pending', color: 'bg-amber-100 text-amber-700' },
  FAILED: { label: 'Failed', color: 'bg-red-100 text-red-700' },
};

/**
 * A wallet transaction's state (WalletTxnStatus: PENDING | COMPLETED |
 * FAILED). The page keyed SUCCESS, which never comes, so it read "COMPLETED".
 */
export function walletTxnStatus(status: string | null | undefined): {
  label: string;
  color: string;
} {
  return (
    WALLET_TXN_STATUS[status ?? ''] ?? {
      label: humanizeEnum(status) || '—',
      color: 'bg-gray-100 text-gray-600',
    }
  );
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
