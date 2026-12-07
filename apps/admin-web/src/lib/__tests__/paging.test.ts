/**
 * src/lib/paging.ts — Next without a page count.
 *
 * What would make this fail: a Next button that leads to an empty page and
 * calls it "nothing here" (the housekeeping page's Next never disabled).
 */
import { describe, expect, it } from 'vitest';

import { hasNextPage } from '@/lib/paging';

describe('hasNextPage', () => {
  it('only when the page came back full', () => {
    expect(hasNextPage(20, 20)).toBe(true);
    expect(hasNextPage(19, 20)).toBe(false);
    expect(hasNextPage(0, 20)).toBe(false);
  });
});
