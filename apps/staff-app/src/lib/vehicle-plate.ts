/**
 * A number plate as a guard types it: spaces, dashes and lower case are how a
 * plate is read aloud, not how it is stored. One car, one string, so a cab
 * logged as "ka 01 ab 1234" and parked as "KA01AB1234" is the same vehicle.
 */
export function normalisePlate(typed: string): string {
  return typed.replace(/[^0-9a-z]/gi, '').toUpperCase();
}

/** Four to twelve letters and digits: short enough for "DL3C", long enough for BH series. */
export function isPlausiblePlate(plate: string): boolean {
  return /^[0-9A-Z]{4,12}$/.test(plate);
}
