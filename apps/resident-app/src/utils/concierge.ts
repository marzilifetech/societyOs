/**
 * Concierge / help-request status helpers.
 *
 * Backend ConciergeStatus: PENDING | ASSIGNED | ACCEPTED | IN_PROGRESS |
 * COMPLETED | CANCELLED. Everything that hasn't finished is "active" — the
 * screens used to treat a brand-new (PENDING) or ACCEPTED request as neither
 * active nor past.
 */

import type { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';

import type { StatusTone } from '@marzi/ui-core';

export type ConciergeTone = 'pending' | 'active' | 'resolved' | 'cancelled' | 'neutral';

const norm = (status: string | null | undefined) => String(status ?? '').toUpperCase();

export function isConciergeCompleted(status: string | null | undefined): boolean {
  return norm(status) === 'COMPLETED';
}

export function isConciergeCancelled(status: string | null | undefined): boolean {
  const s = norm(status);
  return s === 'CANCELLED' || s === 'CANCELED';
}

export function isConciergeActive(status: string | null | undefined): boolean {
  return !isConciergeCompleted(status) && !isConciergeCancelled(status);
}

export function conciergeStatus(status: string | null | undefined): {
  tone: ConciergeTone;
  label: string;
} {
  switch (norm(status)) {
    case 'PENDING':
      return { tone: 'pending', label: 'Requested' };
    case 'ASSIGNED':
      return { tone: 'active', label: 'Assigned' };
    case 'ACCEPTED':
      return { tone: 'active', label: 'Accepted' };
    case 'IN_PROGRESS':
      return { tone: 'active', label: 'In Progress' };
    case 'COMPLETED':
      return { tone: 'resolved', label: 'Completed' };
    case 'CANCELLED':
    case 'CANCELED':
      return { tone: 'cancelled', label: 'Cancelled' };
    default:
      return { tone: 'neutral', label: status ? String(status) : 'Unknown' };
  }
}

const CHIP_TONE: Record<ConciergeTone, StatusTone> = {
  pending: 'info',
  active: 'progress',
  resolved: 'success',
  cancelled: 'neutral',
  neutral: 'neutral',
};

/** The design-system tone for a status chip (StatusChip / Badge). */
export function conciergeStatusTone(status: string | null | undefined): StatusTone {
  return CHIP_TONE[conciergeStatus(status).tone];
}

/**
 * Tracker step for a status: 0 Requested (PENDING), 1 Assigned (ASSIGNED /
 * ACCEPTED), 2 On the way (IN_PROGRESS), 3 Completed.
 */
export function conciergeStepIndex(status: string | null | undefined): number {
  switch (norm(status)) {
    case 'COMPLETED':
      return 3;
    case 'IN_PROGRESS':
      return 2;
    case 'ASSIGNED':
    case 'ACCEPTED':
      return 1;
    default:
      return 0;
  }
}

const TYPE_LABELS: Record<string, string> = {
  TAXI: 'Cab Booking',
  COURIER: 'Package Pickup',
  PHARMACY: 'Pharmacy',
  FORM_HELP: 'Document Help',
  OTHER: 'Other Help',
};

/** Human label for a ConciergeRequestType (falls back to the raw value). */
export function conciergeTypeLabel(type: string | null | undefined): string {
  if (!type) return 'Request';
  return TYPE_LABELS[norm(type)] ?? String(type);
}

export type HelpCategory = {
  /** What goes on the wire as the request's `type`. */
  value: string;
  /** What the resident reads. */
  label: string;
  icon: ComponentProps<typeof Ionicons>['name'];
  subtitle: string;
};

/**
 * The help a resident can ask the concierge desk for, shared by the hub and
 * the request form so the two cannot disagree. The API maps keys it has no
 * enum member for (HEAVY_LIFTING, MINOR_FIX, ELDERLY_ASSIST) onto OTHER and
 * keeps the label in the description, so the desk still sees what was asked.
 */
export const HELP_CATEGORIES: readonly HelpCategory[] = [
  {
    value: 'COURIER',
    label: 'Package Pickup',
    icon: 'cube-outline',
    subtitle: 'Collect a parcel or package',
  },
  {
    value: 'HEAVY_LIFTING',
    label: 'Heavy Lifting',
    icon: 'barbell-outline',
    subtitle: 'Move furniture or appliances',
  },
  {
    value: 'FORM_HELP',
    label: 'Document Collect',
    icon: 'document-text-outline',
    subtitle: 'Pick up letters or documents',
  },
  {
    value: 'ELDERLY_ASSIST',
    label: 'Elderly Assist',
    icon: 'accessibility-outline',
    subtitle: 'Help getting around',
  },
  {
    value: 'MINOR_FIX',
    label: 'Minor Fix',
    icon: 'construct-outline',
    subtitle: 'Small repairs in the flat',
  },
  {
    value: 'OTHER',
    label: 'Other Help',
    icon: 'help-circle-outline',
    subtitle: 'Any other help needed',
  },
];

/**
 * The category a link names, by wire value or by label: the hub used to pass
 * the label, which the form could not match, so the resident's choice
 * arrived unselected.
 */
export function findHelpCategory(key: string | null | undefined): HelpCategory | undefined {
  if (!key) return undefined;
  const k = key.trim().toUpperCase();
  return HELP_CATEGORIES.find((c) => c.value === k || c.label.toUpperCase() === k);
}
