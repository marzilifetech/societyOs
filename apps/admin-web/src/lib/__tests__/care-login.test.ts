/**
 * src/lib/care-login.ts — the society picker on the Care sign-in page.
 *
 * What would make these fail: a search for "marzi pune" finding nothing
 * because the name and the city were matched as one string; a capital letter
 * or stray space hiding a society; a society with no city crashing the
 * filter or matching "undefined"; an empty search hiding the list.
 */
import { describe, expect, it } from 'vitest';

import { filterSocieties } from '@/lib/care-login';

const LIST = [
  { id: 'a', name: 'Marzi Senior Living', city: 'Pune' },
  { id: 'b', name: 'Green Acres', city: 'Bengaluru' },
  { id: 'c', name: 'Lakeview Towers' },
];

const ids = (q: string) => filterSocieties(LIST, q).map((s) => s.id);

describe('filterSocieties', () => {
  it('shows everything before a search', () => {
    expect(ids('')).toEqual(['a', 'b', 'c']);
    expect(ids('   ')).toEqual(['a', 'b', 'c']);
  });

  it('matches the name or the city, ignoring case and spaces', () => {
    expect(ids('  GREEN ')).toEqual(['b']);
    expect(ids('pune')).toEqual(['a']);
  });

  it('matches each word anywhere, so name and city can be typed together', () => {
    expect(ids('marzi pune')).toEqual(['a']);
    expect(ids('pune green')).toEqual([]);
  });

  it('never matches a missing city', () => {
    expect(ids('undefined')).toEqual([]);
    expect(ids('lakeview')).toEqual(['c']);
  });
});
