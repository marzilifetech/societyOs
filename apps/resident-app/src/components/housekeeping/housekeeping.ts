import { formatWhen, type StatusTone } from '@marzi/ui-core';

/** A cleaning, as `GET /housekeeping` lists it for a resident. */
export type HousekeepingRequest = {
  id: string;
  type: string;
  scheduledAt: string;
  status: string;
  notes?: string | null;
  /** A Prisma Decimal: a string on the wire. */
  rating?: string | number | null;
  review?: string | null;
};

export const HOUSEKEEPING_KEY = ['housekeeping'] as const;

/** The kinds of cleaning the server takes, in its own values. */
export const CLEANINGS = [
  { value: 'REGULAR', label: 'Regular clean' },
  { value: 'DEEP_CLEAN', label: 'Deep clean' },
  { value: 'BATHROOM', label: 'Bathroom' },
  { value: 'KITCHEN', label: 'Kitchen' },
  { value: 'WINDOWS', label: 'Windows' },
];

export function cleaningLabel(type: string): string {
  return CLEANINGS.find((c) => c.value === type)?.label ?? type;
}

/** Where a cleaning stands, in words. */
export function cleaningStatus(status: string): { label: string; tone: StatusTone } {
  switch (status) {
    case 'CONFIRMED':
      return { label: 'Confirmed', tone: 'info' };
    case 'IN_PROGRESS':
      return { label: 'Being cleaned', tone: 'progress' };
    case 'COMPLETED':
      return { label: 'Done', tone: 'success' };
    case 'CANCELLED':
      return { label: 'Cancelled', tone: 'neutral' };
    default:
      return { label: 'Requested', tone: 'info' };
  }
}

/** Still to happen, or happening now. */
export const isUpcoming = (r: HousekeepingRequest) =>
  r.status === 'PENDING' || r.status === 'CONFIRMED' || r.status === 'IN_PROGRESS';

/** The server cancels only these; once someone is on the way it refuses. */
export const canCancel = (r: HousekeepingRequest) =>
  r.status === 'PENDING' || r.status === 'CONFIRMED';

export const ratingOf = (r: HousekeepingRequest) => Number(r.rating ?? 0) || 0;

export const whenLabel = (r: HousekeepingRequest, now = new Date()) =>
  formatWhen(new Date(r.scheduledAt), now);
