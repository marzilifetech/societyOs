import type { StatusTone } from '@marzi/ui-core';

/** A slot as `GET /parking/my` gives it. */
export type ParkingSlot = { id: string; slotNumber: string; type: string };

/** A guest's car told to the gate: a pre-approved visitor, from `GET /parking/guest-history`. */
export type GuestCar = {
  id: string;
  vehiclePlate?: string | null;
  visitorName?: string | null;
  status: string;
  createdAt: string;
};

export const SLOTS_KEY = ['parking-my'] as const;
export const GUESTS_KEY = ['parking-guest-history'] as const;

export const slotKind = (type: string) => (type === 'VISITOR' ? 'Visitor slot' : 'Your own slot');

/** The visitor's status, as the gate would say it. */
const GUEST_STATUS: Record<string, { label: string; tone: StatusTone }> = {
  EXPECTED: { label: 'Expected', tone: 'info' },
  CHECKED_IN: { label: 'Arrived', tone: 'success' },
  CHECKED_OUT: { label: 'Left', tone: 'neutral' },
  DENIED: { label: 'Turned away', tone: 'danger' },
  EXPIRED: { label: 'Expired', tone: 'neutral' },
};

export const guestStatus = (status: string) =>
  GUEST_STATUS[status] ?? { label: 'Expected', tone: 'info' as StatusTone };
