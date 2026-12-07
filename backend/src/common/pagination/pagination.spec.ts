/**
 * Optional cursor paging for list endpoints.
 *
 * What would make these fail: a request without `limit` no longer getting
 * the whole list as a plain array (every shipped admin build reads it that
 * way); a paged answer whose `data` is not an array (old builds that
 * already send `limit`, like the dashboard's `?limit=5`, would crash); the
 * extra look-ahead row leaking into a page; a last page that still offers
 * a next cursor; a cursor that repeats the row it names; an unstable order,
 * which splits or repeats rows that share a createdAt across a page
 * boundary; a limit above the maximum accepted.
 */
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';

import { LIST_MAX_LIMIT, NEWEST_FIRST, PaginationQueryDto, pageArgs, toPage } from './pagination';

const rows = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `r${i + 1}` }));

describe('pageArgs', () => {
  it('without a limit asks for everything, as before', () => {
    expect(pageArgs(undefined)).toEqual({});
    expect(pageArgs({})).toEqual({});
  });

  it('asks for one row more than the page, to know if another follows', () => {
    expect(pageArgs({ limit: 20 })).toEqual({ take: 21 });
  });

  it('starts after the cursor row, never on it', () => {
    expect(pageArgs({ limit: 20, cursor: 'r20' })).toEqual({
      take: 21,
      cursor: { id: 'r20' },
      skip: 1,
    });
  });
});

describe('toPage', () => {
  it('without a limit returns the rows themselves', () => {
    const all = rows(3);
    expect(toPage(all, undefined)).toBe(all);
  });

  it('a full page drops the look-ahead row and names the last row as the cursor', () => {
    expect(toPage(rows(21), { limit: 20 })).toEqual({
      data: rows(20),
      meta: { limit: 20, nextCursor: 'r20' },
    });
  });

  it('the last page has no next cursor', () => {
    expect(toPage(rows(7), { limit: 20 })).toEqual({
      data: rows(7),
      meta: { limit: 20, nextCursor: null },
    });
    expect(toPage([], { limit: 20 })).toEqual({ data: [], meta: { limit: 20, nextCursor: null } });
  });

  it('a page of exactly the limit, with nothing after it, is the last page', () => {
    expect(toPage(rows(20), { limit: 20 })).toMatchObject({ meta: { nextCursor: null } });
  });
});

describe('NEWEST_FIRST', () => {
  it('breaks createdAt ties on the id, so pages never split or repeat a row', () => {
    expect(NEWEST_FIRST).toEqual([{ createdAt: 'desc' }, { id: 'desc' }]);
  });
});

describe('PaginationQueryDto', () => {
  const check = (query: Record<string, string>) =>
    validateSync(plainToInstance(PaginationQueryDto, query), { whitelist: true }).map(
      (e) => e.property,
    );

  it('accepts no paging at all, or a limit and a cursor', () => {
    expect(check({})).toEqual([]);
    expect(check({ limit: '50', cursor: 'abc' })).toEqual([]);
    expect(plainToInstance(PaginationQueryDto, { limit: '50' }).limit).toBe(50);
  });

  it(`refuses a limit below 1, above ${LIST_MAX_LIMIT}, or not a whole number`, () => {
    expect(check({ limit: '0' })).toEqual(['limit']);
    expect(check({ limit: String(LIST_MAX_LIMIT + 1) })).toEqual(['limit']);
    expect(check({ limit: 'ten' })).toEqual(['limit']);
    expect(check({ limit: '2.5' })).toEqual(['limit']);
  });

  it('refuses an absurd cursor', () => {
    expect(check({ cursor: 'x'.repeat(65) })).toEqual(['cursor']);
  });
});
