/** The platform Societies list: status, filters and what can be done to each. */
import type { StatusTone } from '@marzi/ui-core';

import { humanizeEnum } from '@/lib/display';

const STATUS: Record<string, { label: string; tone: StatusTone }> = {
  ACTIVE: { label: 'Active', tone: 'success' },
  SUSPENDED: { label: 'Suspended', tone: 'warning' },
  ARCHIVED: { label: 'Archived', tone: 'neutral' },
};

export function societyStatusView(status: string): { label: string; tone: StatusTone } {
  return STATUS[status] ?? { label: humanizeEnum(status) || '—', tone: 'neutral' };
}

export const SOCIETY_FILTERS = ['ALL', 'ACTIVE', 'SUSPENDED', 'ARCHIVED'] as const;
export type SocietyFilter = (typeof SOCIETY_FILTERS)[number];

/** The ?status= in the URL, if it is one the list knows. */
export function societyFilterFrom(param: string | null): SocietyFilter {
  return (SOCIETY_FILTERS as readonly string[]).includes(param ?? '')
    ? (param as SocietyFilter)
    : 'ALL';
}

/** Archived societies are left out unless asked for by name. */
export function societiesPath(filter: SocietyFilter, search: string): string {
  const p = new URLSearchParams();
  if (search.trim()) p.set('search', search.trim());
  if (filter !== 'ALL') p.set('status', filter);
  if (filter === 'ARCHIVED') p.set('includeArchived', 'true');
  const query = p.toString();
  return `/admin/societies${query ? `?${query}` : ''}`;
}

export type SocietyAction = 'suspend' | 'resume' | 'archive' | 'restore';

const ACTIONS: Record<string, SocietyAction[]> = {
  ACTIVE: ['suspend', 'archive'],
  SUSPENDED: ['resume'],
  ARCHIVED: ['restore'],
};

export function societyActions(status: string): SocietyAction[] {
  return ACTIONS[status] ?? [];
}
