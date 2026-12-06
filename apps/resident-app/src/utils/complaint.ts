import type { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';

import { statusLabel, type StatusTone } from '@marzi/ui-core';

/** Spellings that differ from the title-cased enum value. */
const CATEGORY_LABELS: Record<string, string> = { NEIGHBOR: 'Neighbour' };

/** "NOISE" → "Noise": the API returns the enum value, lists showed it raw. */
export function complaintCategoryLabel(category: string | null | undefined): string | null {
  if (!category) return null;
  const key = category.toUpperCase();
  if (CATEGORY_LABELS[key]) return CATEGORY_LABELS[key];
  return key
    .toLowerCase()
    .split('_')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

// ─── Status ──────────────────────────────────────────────────────────────────

/**
 * The backend's ComplaintStatus: OPEN, UNDER_REVIEW, RESOLVED, CLOSED,
 * REJECTED. Nothing else is ever sent, so there is no "Assigned" or "In
 * progress" step to draw.
 */
const STATUS: Record<string, { label: string; tone: StatusTone }> = {
  OPEN: { label: 'Raised', tone: 'info' },
  UNDER_REVIEW: { label: 'Being reviewed', tone: 'progress' },
  RESOLVED: { label: 'Resolved', tone: 'success' },
  CLOSED: { label: 'Resolved', tone: 'success' },
  // The society turned it down; the resident cancelled nothing.
  REJECTED: { label: 'Rejected', tone: 'neutral' },
};

export function complaintStatus(status: string | null | undefined): {
  label: string;
  tone: StatusTone;
} {
  const key = String(status ?? '').toUpperCase();
  return STATUS[key] ?? { label: statusLabel('request', key || 'UNKNOWN'), tone: 'neutral' };
}

export function isComplaintActive(status: string | null | undefined): boolean {
  const key = String(status ?? '').toUpperCase();
  return key === 'OPEN' || key === 'UNDER_REVIEW';
}

export function isComplaintResolved(status: string | null | undefined): boolean {
  const key = String(status ?? '').toUpperCase();
  return key === 'RESOLVED' || key === 'CLOSED';
}

export const COMPLAINT_STEPS = ['Raised', 'Being reviewed', 'Resolved'] as const;

/** Which of COMPLAINT_STEPS the complaint is on. */
export function complaintStepIndex(status: string | null | undefined): number {
  const key = String(status ?? '').toUpperCase();
  if (isComplaintResolved(key)) return 2;
  if (key === 'UNDER_REVIEW') return 1;
  return 0;
}

// ─── Categories ──────────────────────────────────────────────────────────────

export type ComplaintCategory = {
  /** The wire value POST /complaints takes. */
  value: string;
  label: string;
  icon: ComponentProps<typeof Ionicons>['name'];
  subtitle: string;
};

/** What a resident can complain about, in the order the grid shows them. */
export const COMPLAINT_CATEGORIES: readonly ComplaintCategory[] = [
  {
    value: 'NOISE',
    label: 'Noise',
    icon: 'volume-high-outline',
    subtitle: 'Loud music, parties or construction',
  },
  { value: 'PARKING', label: 'Parking', icon: 'car-outline', subtitle: 'Blocked or misused spots' },
  {
    value: 'CLEANLINESS',
    label: 'Cleanliness',
    icon: 'sparkles-outline',
    subtitle: 'Litter, garbage or common areas',
  },
  { value: 'WATER', label: 'Water', icon: 'water-outline', subtitle: 'Supply, pressure or leaks' },
  {
    value: 'MAINTENANCE',
    label: 'Maintenance',
    icon: 'construct-outline',
    subtitle: 'Lifts, lights or repairs',
  },
  {
    value: 'NEIGHBOR',
    label: 'Neighbour',
    icon: 'people-outline',
    subtitle: 'A problem with a neighbour',
  },
  {
    value: 'COMMUNITY',
    label: 'Community',
    icon: 'business-outline',
    subtitle: 'Clubhouse, garden or events',
  },
  { value: 'PETS', label: 'Pets', icon: 'paw-outline', subtitle: 'Pets in shared spaces' },
  {
    value: 'OTHER',
    label: 'Other',
    icon: 'help-circle-outline',
    subtitle: 'Anything else',
  },
];

/**
 * A category by its wire value ("NEIGHBOR") or by its label ("Neighbour"),
 * which is what the hub passed before and older links still carry.
 */
export function findComplaintCategory(
  key: string | null | undefined,
): ComplaintCategory | undefined {
  if (!key) return undefined;
  const k = key.trim().toLowerCase();
  return COMPLAINT_CATEGORIES.find(
    (c) => c.value.toLowerCase() === k || c.label.toLowerCase() === k,
  );
}

/** The icon for any category the backend may send, SECURITY included. */
export function complaintCategoryIcon(
  key: string | null | undefined,
): ComponentProps<typeof Ionicons>['name'] {
  if (String(key ?? '').toUpperCase() === 'SECURITY') return 'shield-outline';
  return findComplaintCategory(key)?.icon ?? 'chatbubble-ellipses-outline';
}
