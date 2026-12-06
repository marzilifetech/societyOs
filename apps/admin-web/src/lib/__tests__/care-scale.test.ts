/**
 * src/lib/care-scale.ts — whether the Care portal draws at the senior scale.
 *
 * The resident app opens the portal with ?scale=senior when its senior mode
 * is on. What would make these fail: the setting lost on the next page (the
 * portal navigates without the query string); a stray value switching the
 * scale; a resident who turned senior mode off still seeing it.
 */
import { describe, expect, it } from 'vitest';

import { careScale } from '@/lib/care-scale';

describe('careScale', () => {
  it('follows what the app asked for', () => {
    expect(careScale('senior', null)).toBe('senior');
    expect(careScale('default', 'senior')).toBe('default');
  });

  it('remembers it on pages opened without the parameter', () => {
    expect(careScale(null, 'senior')).toBe('senior');
  });

  it('ignores a value it does not know', () => {
    expect(careScale('huge', null)).toBe('default');
    expect(careScale(null, 'huge')).toBe('default');
    expect(careScale('huge', 'senior')).toBe('senior');
  });

  it('is the default scale when nothing says otherwise', () => {
    expect(careScale(null, null)).toBe('default');
  });
});
