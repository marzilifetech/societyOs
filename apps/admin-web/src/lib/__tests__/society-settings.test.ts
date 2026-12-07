/**
 * src/lib/society-settings.ts — turning the settings page's typed amounts
 * and hours into the numbers saved in the society's config.
 *
 * What would make these fail: a blank field saved as 0 instead of cleared
 * (null); a typed value saved as text; a negative or non-numeric value saved
 * instead of refused with the field's name.
 */
import { describe, expect, it } from 'vitest';

import { toNumericConfig } from '@/lib/society-settings';

describe('toNumericConfig', () => {
  it('turns typed values into numbers, and a blank field into null', () => {
    expect(
      toNumericConfig({ parking: '500', water: '', penaltyPerDay: '12.5' }, 'Invalid value'),
    ).toEqual({
      parking: 500,
      water: null,
      penaltyPerDay: 12.5,
    });
  });

  it('zero is a value, not a blank', () => {
    expect(toNumericConfig({ amenity: '0' }, 'Invalid value')).toEqual({ amenity: 0 });
  });

  it('refuses a negative or non-numeric value, naming the field', () => {
    expect(() => toNumericConfig({ parking: '-1' }, 'Invalid value')).toThrow(
      'Invalid value for parking',
    );
    expect(() => toNumericConfig({ Plumbing: 'four' }, 'Invalid SLA value')).toThrow(
      'Invalid SLA value for Plumbing',
    );
  });
});
