/** The admin Packages page's statuses and search. */
import type { StatusTone } from '@marzi/ui-core';

import { humanizeEnum } from '@/lib/display';

/** The API's PackageStatus. NOTIFIED and RETURNED were offered and never existed. */
export const PACKAGE_STATUSES = ['PENDING', 'COLLECTED'] as const;

const VIEW: Record<string, { label: string; tone: StatusTone }> = {
  PENDING: { label: 'Awaiting collection', tone: 'info' },
  COLLECTED: { label: 'Collected', tone: 'success' },
};

export function packageStatusView(status: string): { label: string; tone: StatusTone } {
  return VIEW[status] ?? { label: humanizeEnum(status) || '—', tone: 'neutral' };
}

export function canCollect(status: string): boolean {
  return status === 'PENDING';
}

type Searchable = {
  courierName?: string | null;
  trackingNumber?: string | null;
  resident?: {
    user?: { name?: string | null } | null;
    flat?: { block?: string | null; number?: string | null } | null;
  } | null;
};

/** Letters and digits only, so "A-101", "a101" and "A 101" all meet. */
const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

export function matchesPackageSearch(pkg: Searchable, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const text = [pkg.resident?.user?.name, pkg.courierName, pkg.trackingNumber]
    .filter(Boolean)
    .map((s) => String(s).toLowerCase());
  if (text.some((s) => s.includes(q))) return true;
  const flat = pkg.resident?.flat;
  const squashed = squash(q);
  return Boolean(flat?.number) && squashed.length > 0
    ? squash(`${flat?.block ?? ''}${flat?.number ?? ''}`).includes(squashed)
    : false;
}
