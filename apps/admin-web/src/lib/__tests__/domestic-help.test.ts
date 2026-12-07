/**
 * src/lib/domestic-help.ts — the admin Domestic help directory.
 *
 * What would make these fail: a role filter the API has no value for (NANNY
 * was offered and always came back empty); counts that leave a role out.
 */
import { describe, expect, it } from 'vitest';

import { DOMESTIC_ROLES, roleCounts } from '@/lib/domestic-help';

describe('DOMESTIC_ROLES', () => {
  it('is exactly the API’s DomesticHelpRole', () => {
    expect(DOMESTIC_ROLES).toEqual(['COOK', 'MAID', 'DRIVER', 'GARDENER', 'OTHER']);
  });
});

describe('roleCounts', () => {
  it('counts every role, and all of them', () => {
    expect(roleCounts([{ role: 'COOK' }, { role: 'MAID' }, { role: 'MAID' }])).toEqual({
      ALL: 3,
      COOK: 1,
      MAID: 2,
      DRIVER: 0,
      GARDENER: 0,
      OTHER: 0,
    });
  });
});
