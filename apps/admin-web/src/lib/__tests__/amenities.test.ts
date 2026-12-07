/**
 * src/lib/amenities.ts — the admin Amenities form.
 *
 * What would make these fail: an amenity saved closing before it opens, or
 * with a booking slot longer than the hours it is open (no slot could ever
 * be booked); a slot length outside the API's 5–720 minutes reaching the
 * server as a 400; numbers sent as strings; an edit losing the saved hours.
 */
import { describe, expect, it } from 'vitest';

import {
  amenityErrors,
  amenityFormFrom,
  amenityPayload,
  EMPTY_AMENITY,
  type AmenityForm,
} from '@/lib/amenities';

const valid: AmenityForm = { ...EMPTY_AMENITY, name: 'Swimming pool' };

describe('amenityErrors', () => {
  it('accepts the defaults with a name', () => {
    expect(amenityErrors(valid)).toEqual({});
  });

  it('needs a name of 2 to 100 characters', () => {
    expect(amenityErrors({ ...valid, name: ' ' }).name).toBeTruthy();
    expect(amenityErrors({ ...valid, name: 'G' }).name).toBeTruthy();
    expect(amenityErrors({ ...valid, name: 'x'.repeat(101) }).name).toBeTruthy();
  });

  it('needs it to close after it opens', () => {
    expect(amenityErrors({ ...valid, openTime: '22:00', closeTime: '06:00' }).closeTime).toBe(
      'Choose a closing time after it opens.',
    );
    expect(
      amenityErrors({ ...valid, openTime: '09:00', closeTime: '09:00' }).closeTime,
    ).toBeTruthy();
    expect(amenityErrors({ ...valid, openTime: '', closeTime: '22:00' }).openTime).toBeTruthy();
  });

  it('needs a slot of 5 to 720 whole minutes that fits in the opening hours', () => {
    expect(amenityErrors({ ...valid, slotDurationMin: '4' }).slotDurationMin).toBeTruthy();
    expect(amenityErrors({ ...valid, slotDurationMin: '721' }).slotDurationMin).toBeTruthy();
    expect(amenityErrors({ ...valid, slotDurationMin: '30.5' }).slotDurationMin).toBeTruthy();
    expect(
      amenityErrors({ ...valid, openTime: '09:00', closeTime: '10:00', slotDurationMin: '90' })
        .slotDurationMin,
    ).toBe('A slot cannot be longer than the hours it is open.');
  });

  it('needs at least one place and a price that is not negative', () => {
    expect(amenityErrors({ ...valid, capacity: '0' }).capacity).toBeTruthy();
    expect(amenityErrors({ ...valid, capacity: '2.5' }).capacity).toBeTruthy();
    expect(amenityErrors({ ...valid, pricePerSlot: '-1' }).pricePerSlot).toBeTruthy();
    expect(amenityErrors({ ...valid, pricePerSlot: 'free' }).pricePerSlot).toBeTruthy();
    expect(amenityErrors({ ...valid, pricePerSlot: '' }).pricePerSlot).toBeUndefined();
  });
});

describe('amenityPayload', () => {
  it('trims text and sends numbers as numbers', () => {
    expect(
      amenityPayload({
        name: '  Gym ',
        description: ' Ground floor ',
        openTime: '05:30',
        closeTime: '21:00',
        slotDurationMin: '45',
        capacity: '12',
        pricePerSlot: '',
      }),
    ).toEqual({
      name: 'Gym',
      description: 'Ground floor',
      openTime: '05:30',
      closeTime: '21:00',
      slotDurationMin: 45,
      capacity: 12,
      pricePerSlot: 0,
    });
  });
});

describe('amenityFormFrom', () => {
  it('fills the form from a saved amenity, defaulting what was never set', () => {
    expect(
      amenityFormFrom({
        name: 'Clubhouse',
        description: null,
        capacity: 40,
        openTime: '10:00',
        pricePerSlot: 500,
      }),
    ).toEqual({
      name: 'Clubhouse',
      description: '',
      openTime: '10:00',
      closeTime: '22:00',
      slotDurationMin: '60',
      capacity: '40',
      pricePerSlot: '500',
    });
  });
});
