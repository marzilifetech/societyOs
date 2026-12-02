/**
 * Strangler shim. These moved to @marzi/ui-core, where staff-app can use them
 * too — its DateField had reimplemented a subset of `parseLocalDate` inline.
 *
 * The shared version is stricter: it rejects a well-formed string that is not a
 * real date. This version accepted `2026-13-45` and returned 14 February 2027,
 * because the JS Date constructor rolls over instead of rejecting — a
 * confidently wrong date eleven months away, on a booking or a leave request.
 * Callers already treat null as "no value", so returning null is strictly
 * better. See packages/ui-core/src/date.test.ts.
 */
export { localDateString, parseLocalDate, localTimeString } from '@marzi/ui-core';
