/** Residents' property listings, as the office reviews them. */
import type { StatusTone } from '@marzi/ui-core';

import { humanizeEnum } from '@/lib/display';

/** PropertyListingStatus. A resident's new listing is a DRAFT until the office approves it. */
const VIEW: Record<string, { label: string; tone: StatusTone }> = {
  DRAFT: { label: 'Waiting for approval', tone: 'warning' },
  ACTIVE: { label: 'Listed', tone: 'success' },
  UNDER_OFFER: { label: 'Under offer', tone: 'progress' },
  SOLD: { label: 'Sold', tone: 'neutral' },
  WITHDRAWN: { label: 'Withdrawn', tone: 'neutral' },
};

export function listingStatusView(status: string): { label: string; tone: StatusTone } {
  return VIEW[status] ?? { label: humanizeEnum(status) || '—', tone: 'neutral' };
}

export function listingAwaitsDecision(status: string): boolean {
  return status === 'DRAFT';
}

export const LISTING_FILTERS = [...Object.keys(VIEW), 'ALL'] as const;
export type ListingFilter = (typeof LISTING_FILTERS)[number];

const rupees = (value: string | number) =>
  `₹${Number(value).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

/** "1,250 sq ft · Furnished · ₹85,00,000" — the price is a Decimal string. */
export function listingSummary(l: {
  areaSqft: number;
  furnished: boolean;
  price: string | number;
}): string {
  return [
    `${l.areaSqft.toLocaleString('en-IN')} sq ft`,
    l.furnished ? 'Furnished' : 'Unfurnished',
    rupees(l.price),
  ].join(' · ');
}
