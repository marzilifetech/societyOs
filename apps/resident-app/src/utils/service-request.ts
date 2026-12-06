import type { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';

import { statusLabel, type StatusTone } from '@marzi/ui-core';

// ─── Status ──────────────────────────────────────────────────────────────────

/** The backend's ServiceRequestStatus, in words. */
const STATUS: Record<string, { label: string; tone: StatusTone }> = {
  PENDING: { label: 'Requested', tone: 'info' },
  ASSIGNED: { label: 'Assigned', tone: 'progress' },
  IN_PROGRESS: { label: 'In progress', tone: 'progress' },
  COMPLETED: { label: 'Completed', tone: 'success' },
  // CLOSED is the resident having confirmed the work (POST /confirm).
  CLOSED: { label: 'Completed', tone: 'success' },
  REJECTED: { label: 'Rejected', tone: 'neutral' },
  CANCELLED: { label: 'Cancelled', tone: 'neutral' },
};

export function serviceStatus(status: string | null | undefined): {
  label: string;
  tone: StatusTone;
} {
  const key = String(status ?? '').toUpperCase();
  return STATUS[key] ?? { label: statusLabel('request', key || 'UNKNOWN'), tone: 'neutral' };
}

const ACTIVE = new Set(['PENDING', 'ASSIGNED', 'IN_PROGRESS']);

/** Not yet finished: still open, and still cancellable. */
export function isServiceActive(status: string | null | undefined): boolean {
  return ACTIVE.has(String(status ?? '').toUpperCase());
}

export const SERVICE_STEPS = ['Requested', 'Assigned', 'In progress', 'Completed'] as const;

/** Which of SERVICE_STEPS the request is on. */
export function serviceStepIndex(status: string | null | undefined): number {
  switch (String(status ?? '').toUpperCase()) {
    case 'ASSIGNED':
      return 1;
    case 'IN_PROGRESS':
      return 2;
    case 'COMPLETED':
    case 'CLOSED':
      return 3;
    default:
      return 0;
  }
}

type ProviderShape = {
  assignedTo?: { user?: { name?: string | null }; name?: string | null } | null;
};

/** The assigned staff member's name, whichever shape the backend sent. */
export function serviceProviderName(req: ProviderShape): string | null {
  return req.assignedTo?.user?.name ?? req.assignedTo?.name ?? null;
}

// ─── Categories ──────────────────────────────────────────────────────────────

export type ServiceCategory = {
  /** The wire value POST /service-requests takes: the label itself. */
  value: string;
  label: string;
  icon: ComponentProps<typeof Ionicons>['name'];
  subtitle: string;
};

/**
 * What a resident can book. The backend stores the category as free text
 * and keys SLAs by it, so the wire value IS the label.
 */
export const SERVICE_CATEGORIES: readonly ServiceCategory[] = [
  { value: 'Plumber', label: 'Plumber', icon: 'water-outline', subtitle: 'Leaks, taps and drains' },
  {
    value: 'Electrician',
    label: 'Electrician',
    icon: 'flash-outline',
    subtitle: 'Lights, switches and wiring',
  },
  {
    value: 'Carpenter',
    label: 'Carpenter',
    icon: 'hammer-outline',
    subtitle: 'Doors, furniture and fittings',
  },
  {
    value: 'Painter',
    label: 'Painter',
    icon: 'color-palette-outline',
    subtitle: 'Walls and touch-ups',
  },
  {
    value: 'Appliance Repair',
    label: 'Appliance Repair',
    icon: 'construct-outline',
    subtitle: 'Fridge, washer and more',
  },
];

export function findServiceCategory(key: string | null | undefined): ServiceCategory | undefined {
  if (!key) return undefined;
  const k = key.trim().toLowerCase();
  return SERVICE_CATEGORIES.find((c) => c.value.toLowerCase() === k);
}
