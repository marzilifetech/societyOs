import type { StatusTone } from '@marzi/ui-core';

/** A request as `GET /document-requests/my` gives it: the type in words and the note read back. */
export type DocumentRequest = {
  id: string;
  type: string;
  status: string;
  requestedAt: string;
  notes?: string | null;
  /** The office's file, when it attached one. */
  url?: string | null;
  /** Why the office turned it down. */
  adminNotes?: string | null;
  /** A Decimal, so it can arrive as a string. */
  rating?: number | string | null;
};

export const REQUESTS_KEY = ['document-requests'] as const;
export const requestKey = (id: string) => ['document-request', id] as const;

/** What the server understands, each in words. "Something else" needs a description. */
export const OTHER = 'Other';
export const DOCUMENTS = [
  { value: 'NOC', label: 'NOC (no-objection certificate)' },
  { value: 'Possession Letter', label: 'Possession letter' },
  { value: 'Maintenance Receipt', label: 'Maintenance receipt' },
  { value: 'Ownership Certificate', label: 'Ownership certificate' },
  { value: 'Society Certificate', label: 'Society certificate' },
  { value: OTHER, label: 'Something else' },
];

export const documentLabel = (value: string) =>
  DOCUMENTS.find((d) => d.value === value)?.label ?? value;

const STATUS: Record<string, { label: string; tone: StatusTone }> = {
  PENDING: { label: 'Requested', tone: 'info' },
  PROCESSING: { label: 'Being prepared', tone: 'progress' },
  READY: { label: 'Ready', tone: 'success' },
  // What the office's approve writes.
  DELIVERED: { label: 'Ready', tone: 'success' },
  REJECTED: { label: 'Turned down', tone: 'danger' },
};

export const requestStatus = (status: string) =>
  STATUS[status] ?? { label: 'Requested', tone: 'info' as StatusTone };

export const ratingOf = (r: Pick<DocumentRequest, 'rating'>) => Number(r.rating ?? 0) || 0;
