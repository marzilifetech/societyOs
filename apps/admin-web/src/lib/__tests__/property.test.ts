/**
 * src/lib/property.ts — residents' property listings, as the office reviews them.
 *
 * What would make these fail: Approve and Reject showed only for a status
 * of "PENDING", which PropertyListingStatus does not have — a resident's
 * listing starts as DRAFT — so no listing could ever be approved; the
 * "Pending" filter asked the API for a status that does not exist; raw enum
 * names shown to the office.
 */
import { describe, expect, it } from 'vitest';

import {
  LISTING_FILTERS,
  listingAwaitsDecision,
  listingStatusView,
  listingSummary,
} from '@/lib/property';

describe('listingStatusView', () => {
  it('names every PropertyListingStatus in words, with a tone', () => {
    expect(listingStatusView('DRAFT')).toEqual({ label: 'Waiting for approval', tone: 'warning' });
    expect(listingStatusView('ACTIVE')).toEqual({ label: 'Listed', tone: 'success' });
    expect(listingStatusView('UNDER_OFFER')).toEqual({ label: 'Under offer', tone: 'progress' });
    expect(listingStatusView('SOLD')).toEqual({ label: 'Sold', tone: 'neutral' });
    expect(listingStatusView('WITHDRAWN')).toEqual({ label: 'Withdrawn', tone: 'neutral' });
  });
});

describe('listingAwaitsDecision', () => {
  it('is a resident’s new listing, and nothing else', () => {
    expect(listingAwaitsDecision('DRAFT')).toBe(true);
    for (const s of ['ACTIVE', 'UNDER_OFFER', 'SOLD', 'WITHDRAWN', 'PENDING']) {
      expect(listingAwaitsDecision(s)).toBe(false);
    }
  });
});

describe('LISTING_FILTERS', () => {
  it('asks only for statuses the API has, waiting-for-approval first', () => {
    expect(LISTING_FILTERS[0]).toBe('DRAFT');
    expect(LISTING_FILTERS).not.toContain('PENDING');
    expect(LISTING_FILTERS).toEqual(['DRAFT', 'ACTIVE', 'UNDER_OFFER', 'SOLD', 'WITHDRAWN', 'ALL']);
  });
});

describe('listingSummary', () => {
  it('says the flat in one line: area, furnishing and asking price', () => {
    expect(listingSummary({ areaSqft: 1250, furnished: true, price: '8500000.00' })).toBe(
      '1,250 sq ft · Furnished · ₹85,00,000',
    );
    expect(listingSummary({ areaSqft: 980.5, furnished: false, price: '25000' })).toBe(
      '980.5 sq ft · Unfurnished · ₹25,000',
    );
  });
});
