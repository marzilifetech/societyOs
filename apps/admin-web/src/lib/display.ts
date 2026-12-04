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

/** An enum code in words: `IN_PROGRESS` → "In progress"; '' for nothing. */
export function humanizeEnum(code: string | null | undefined): string {
  if (!code) return '';
  const words = code.toLowerCase().replace(/_/g, ' ').trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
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
