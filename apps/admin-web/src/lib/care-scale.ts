export type CareScale = 'default' | 'senior';

/** Where the portal remembers the scale between its pages. */
export const CARE_SCALE_KEY = 'care_scale';

const isScale = (v: string | null): v is CareScale => v === 'default' || v === 'senior';

/**
 * The Care portal's scale. The resident app opens it with ?scale= matching
 * its senior mode; pages after the first have no query string, so the last
 * value the app sent is remembered.
 */
export function careScale(param: string | null, stored: string | null): CareScale {
  if (isScale(param)) return param;
  if (isScale(stored)) return stored;
  return 'default';
}
