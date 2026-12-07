/**
 * src/lib/parking.ts — the admin Parking page.
 *
 * What would make these fail: type filters for values the API never has
 * (CAR, BIKE, EV and HANDICAPPED were offered; ParkingSlotType is OWNED |
 * VISITOR, so four of six chips were always empty); the free/taken filter
 * reading the wrong way; a guest logged with no plate.
 */
import { describe, expect, it } from 'vitest';

import { filterSlots, guestErrors, SLOT_TYPES, slotTypeLabel } from '@/lib/parking';

describe('slot types', () => {
  it('are exactly the API’s ParkingSlotType', () => {
    expect(SLOT_TYPES).toEqual(['OWNED', 'VISITOR']);
    expect(slotTypeLabel('OWNED')).toBe('Allotted to a flat');
    expect(slotTypeLabel('VISITOR')).toBe('Visitor bay');
  });
});

describe('filterSlots', () => {
  const slots = [
    { type: 'OWNED', isOccupied: true },
    { type: 'VISITOR', isOccupied: false },
    { type: 'VISITOR', isOccupied: true },
  ];

  it('filters by type and by whether the bay is free', () => {
    expect(filterSlots(slots, 'ALL', 'ALL')).toHaveLength(3);
    expect(filterSlots(slots, 'VISITOR', 'ALL')).toHaveLength(2);
    expect(filterSlots(slots, 'VISITOR', 'FREE')).toEqual([{ type: 'VISITOR', isOccupied: false }]);
    expect(filterSlots(slots, 'ALL', 'TAKEN')).toHaveLength(2);
  });
});

describe('guestErrors', () => {
  it('needs a plate', () => {
    expect(guestErrors({ vehiclePlate: '  ' }).vehiclePlate).toBeDefined();
    expect(guestErrors({ vehiclePlate: 'MH01AB1234' })).toEqual({});
  });
});
