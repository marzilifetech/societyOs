/**
 * A number plate as a guard types it at the gate (a cab now, guest parking
 * next). What would make these fail: "ka 01 ab 1234" and "KA01AB1234" stored
 * as two different cars; a blank or two-letter plate accepted as a vehicle.
 */
import { isPlausiblePlate, normalisePlate } from '../src/lib/vehicle-plate';

it.each([
  ['ka 01 ab 1234', 'KA01AB1234'],
  ['KA-01-AB-1234', 'KA01AB1234'],
  ['  mh12de1433 ', 'MH12DE1433'],
  ['22 bh 1234 aa', '22BH1234AA'],
])('normalisePlate(%p) → %p', (typed, stored) => {
  expect(normalisePlate(typed)).toBe(stored);
});

it.each(['KA01AB1234', 'DL3C', '22BH1234AA'])('accepts %p', (plate) => {
  expect(isPlausiblePlate(plate)).toBe(true);
});

it.each(['', 'KA0', '   ', 'KA01AB1234KA01AB1'])('rejects %p', (plate) => {
  expect(isPlausiblePlate(normalisePlate(plate))).toBe(false);
});
