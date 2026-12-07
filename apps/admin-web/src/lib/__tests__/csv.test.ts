/**
 * src/lib/csv.ts — a CSV built in the browser.
 *
 * What would make these fail: a name with a comma that shifts every column
 * after it (the appointments export joined fields with a bare comma); a
 * quote or a line break that ends a cell early; a cell starting with = + -
 * or @ that a spreadsheet runs as a formula when the admin opens the file.
 */
import { describe, expect, it } from 'vitest';

import { toCsv } from '@/lib/csv';

describe('toCsv', () => {
  it('joins plain cells with commas and rows with CRLF', () => {
    expect(
      toCsv([
        ['Resident', 'Flat'],
        ['Asha Rao', 'A-101'],
      ]),
    ).toBe('Resident,Flat\r\nAsha Rao,A-101');
  });

  it('quotes a cell with a comma, a quote or a line break, doubling the quote', () => {
    expect(toCsv([['Rao, Asha', 'said "hi"', 'two\nlines']])).toBe(
      '"Rao, Asha","said ""hi""","two\nlines"',
    );
  });

  it('defuses a cell a spreadsheet would run as a formula', () => {
    expect(toCsv([['=HYPERLINK("x")', '+91', '-1', '@SUM(A1)']])).toBe(
      `"'=HYPERLINK(""x"")",'+91,'-1,'@SUM(A1)`,
    );
  });

  it('writes numbers as they are, and nothing for null', () => {
    expect(toCsv([[42, -3, null, undefined]])).toBe('42,-3,,');
  });
});
