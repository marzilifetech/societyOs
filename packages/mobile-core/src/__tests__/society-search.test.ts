/**
 * src/society-search.ts — "Find your society", the first screen of both apps.
 *
 * What would make these fail: a society with no city crashing the filter (it
 * did, on staff's very first screen) or matching the word "undefined"; name
 * and city being matched as one phrase, so "marzi pune" finds nothing; case or
 * stray spaces hiding a society; an empty search hiding the list.
 */
import { filterSocieties } from '../society-search';

const LIST = [
  { id: 'a', name: 'Marzi Senior Living', city: 'Pune' },
  { id: 'b', name: 'Green Acres', city: 'Bengaluru' },
  { id: 'c', name: 'Lakeview Towers', city: null },
  { id: 'd', name: 'Rose Court' },
];

const ids = (q: string) => filterSocieties(LIST, q).map((s) => s.id);

describe('filterSocieties', () => {
  it('shows everything before a search', () => {
    expect(ids('')).toEqual(['a', 'b', 'c', 'd']);
    expect(ids('   ')).toEqual(['a', 'b', 'c', 'd']);
  });

  it('matches the name or the city, ignoring case and spaces', () => {
    expect(ids('  GREEN ')).toEqual(['b']);
    expect(ids('pune')).toEqual(['a']);
  });

  it('matches each word anywhere, so name and city can be typed together', () => {
    expect(ids('marzi pune')).toEqual(['a']);
    expect(ids('pune green')).toEqual([]);
  });

  it('never matches or crashes on a missing city', () => {
    expect(ids('undefined')).toEqual([]);
    expect(ids('null')).toEqual([]);
    expect(ids('lakeview')).toEqual(['c']);
    expect(ids('rose')).toEqual(['d']);
  });

  it('copes with a missing list while it loads', () => {
    expect(filterSocieties(undefined, 'pune')).toEqual([]);
  });
});
