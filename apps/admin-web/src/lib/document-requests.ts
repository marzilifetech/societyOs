/** The admin Document requests page: statuses, the deliver form, and due days. */
import type { StatusTone } from '@marzi/ui-core';

import { formatDate, societyDay } from '@/lib/datetime';
import { humanizeEnum } from '@/lib/display';

const VIEW: Record<string, { label: string; tone: StatusTone }> = {
  PENDING: { label: 'New', tone: 'info' },
  PROCESSING: { label: 'Being prepared', tone: 'progress' },
  READY: { label: 'Ready', tone: 'progress' },
  DELIVERED: { label: 'Delivered', tone: 'success' },
  REJECTED: { label: 'Turned down', tone: 'neutral' },
};

export const DOC_REQUEST_STATUSES = Object.keys(VIEW);

export function docRequestStatusView(status: string): { label: string; tone: StatusTone } {
  return VIEW[status] ?? { label: humanizeEnum(status) || '—', tone: 'neutral' };
}

export function isOpenRequest(status: string): boolean {
  return status !== 'DELIVERED' && status !== 'REJECTED';
}

/** The link is what the resident's app opens: a web address or nothing. */
export function deliverErrors(form: { link: string }): { link?: string } {
  const link = form.link.trim();
  if (!link) return {};
  try {
    const url = new URL(link);
    if (url.protocol === 'https:' || url.protocol === 'http:') return {};
  } catch {
    // Not a URL at all: fall through to the message.
  }
  return { link: 'Paste a web link starting with https://, or leave it blank.' };
}

/** "Needed today", "Needed by 9 Dec 2026", or overdue; by the society's day. */
export function neededByView(
  requiredBy: string | null | undefined,
  now: Date = new Date(),
): { label: string; overdue: boolean } | null {
  if (!requiredBy) return null;
  const due = societyDay(new Date(requiredBy));
  const today = societyDay(now);
  if (due === today) return { label: 'Needed today', overdue: false };
  if (due < today) return { label: `Was needed by ${formatDate(requiredBy)}`, overdue: true };
  return { label: `Needed by ${formatDate(requiredBy)}`, overdue: false };
}
