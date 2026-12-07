/**
 * src/lib/packages.ts — the admin Packages page's statuses and search.
 *
 * What would make these fail: filtering on statuses the API does not have
 * (NOTIFIED and RETURNED were offered and could never match — PackageStatus
 * is PENDING | COLLECTED); a search that misses a flat typed as "A-101" or
 * "a101"; a collected package offered "Mark collected".
 */
import { describe, expect, it } from 'vitest';

import {
  canCollect,
  matchesPackageSearch,
  PACKAGE_STATUSES,
  packageStatusView,
} from '@/lib/packages';

describe('packageStatusView', () => {
  it('covers exactly the API’s statuses', () => {
    expect(PACKAGE_STATUSES).toEqual(['PENDING', 'COLLECTED']);
    expect(packageStatusView('PENDING')).toEqual({ label: 'Awaiting collection', tone: 'info' });
    expect(packageStatusView('COLLECTED')).toEqual({ label: 'Collected', tone: 'success' });
    expect(packageStatusView('LOST')).toEqual({ label: 'Lost', tone: 'neutral' });
  });

  it('collects only what is waiting', () => {
    expect(canCollect('PENDING')).toBe(true);
    expect(canCollect('COLLECTED')).toBe(false);
  });
});

describe('matchesPackageSearch', () => {
  const pkg = {
    courierName: 'Blue Dart',
    trackingNumber: 'BD123456',
    resident: { user: { name: 'Asha Rao' }, flat: { block: 'A', number: '101' } },
  };

  it('matches name, courier, tracking number and flat, ignoring case', () => {
    expect(matchesPackageSearch(pkg, '')).toBe(true);
    expect(matchesPackageSearch(pkg, 'asha')).toBe(true);
    expect(matchesPackageSearch(pkg, 'blue dart')).toBe(true);
    expect(matchesPackageSearch(pkg, 'bd1234')).toBe(true);
    expect(matchesPackageSearch(pkg, 'Ramesh')).toBe(false);
  });

  it('finds a flat however it is typed', () => {
    expect(matchesPackageSearch(pkg, 'A-101')).toBe(true);
    expect(matchesPackageSearch(pkg, 'a101')).toBe(true);
    expect(matchesPackageSearch(pkg, 'A 101')).toBe(true);
  });

  it('copes with a package that has no resident or tracking number', () => {
    expect(matchesPackageSearch({ courierName: 'Amazon' }, 'amazon')).toBe(true);
    expect(matchesPackageSearch({ courierName: 'Amazon' }, 'a101')).toBe(false);
  });
});
