/**
 * src/lib/flats.ts — the Flats & Blocks page.
 *
 * What would make these fail: POST /admin/flats takes an inline body the
 * global ValidationPipe never checks, so a floor typed as "first" reached
 * the database as NaN and a blank block made a flat in block ""; the "All"
 * chip counted only the block on screen; an area cleared while editing was
 * sent as nothing, so the old area stayed.
 */
import { describe, expect, it } from 'vitest';

import {
  areaLabel,
  EMPTY_FLAT,
  flatErrors,
  flatFormFrom,
  flatImportOutcome,
  flatImportSummary,
  flatPayload,
  floorLabel,
  totalFlats,
} from '@/lib/flats';

describe('flatErrors', () => {
  it('accepts a block, a whole-number floor, a unit, and an optional area', () => {
    expect(flatErrors({ block: 'A', floor: '3', number: '304', areaSqft: '' })).toEqual({});
    expect(flatErrors({ block: 'Tower 2', floor: '0', number: 'G-1', areaSqft: '1250' })).toEqual(
      {},
    );
    expect(flatErrors({ block: 'B', floor: '-1', number: 'B1-2', areaSqft: '850.5' })).toEqual({});
  });

  it('says what is missing or wrong, in words', () => {
    expect(flatErrors(EMPTY_FLAT)).toEqual({
      block: 'Enter the block, such as A or Tower 2.',
      number: 'Enter the flat number, such as 304.',
    });
    expect(flatErrors({ block: 'A', floor: 'first', number: '1', areaSqft: '-5' })).toEqual({
      floor: 'Enter the floor as a whole number: 0 for the ground floor.',
      areaSqft: 'Enter the area in square feet, or leave it blank.',
    });
    expect(flatErrors({ block: 'A', floor: '2.5', number: '1', areaSqft: 'big' })).toEqual({
      floor: 'Enter the floor as a whole number: 0 for the ground floor.',
      areaSqft: 'Enter the area in square feet, or leave it blank.',
    });
  });
});

describe('flatPayload', () => {
  it('trims, and sends numbers as numbers', () => {
    expect(flatPayload({ block: ' A ', floor: ' 3 ', number: ' 304 ', areaSqft: '1250' })).toEqual({
      block: 'A',
      floor: 3,
      number: '304',
      areaSqft: 1250,
    });
  });

  it('leaves out a blank area on a new flat, and clears it on an edited one', () => {
    expect(flatPayload({ block: 'A', floor: '1', number: '1', areaSqft: '' })).toEqual({
      block: 'A',
      floor: 1,
      number: '1',
    });
    expect(
      flatPayload({ block: 'A', floor: '1', number: '1', areaSqft: ' ' }, { editing: true }),
    ).toEqual({ block: 'A', floor: 1, number: '1', areaSqft: null });
  });
});

describe('flatFormFrom', () => {
  it('fills the form from a flat', () => {
    expect(flatFormFrom({ block: 'A', floor: 0, number: 'G-1', areaSqft: null })).toEqual({
      block: 'A',
      floor: '0',
      number: 'G-1',
      areaSqft: '',
    });
  });
});

describe('labels', () => {
  it('names floors as people say them', () => {
    expect(floorLabel(0)).toBe('Ground');
    expect(floorLabel(-1)).toBe('Basement 1');
    expect(floorLabel(4)).toBe('4');
  });

  it('writes an area with Indian grouping, or a dash', () => {
    expect(areaLabel(1250)).toBe('1,250 sq ft');
    expect(areaLabel(null)).toBe('—');
  });

  it('counts every flat in every block, whichever block is on screen', () => {
    expect(
      totalFlats([
        { block: 'A', flatCount: 12, occupiedCount: 9 },
        { block: 'B', flatCount: 8, occupiedCount: 2 },
      ]),
    ).toBe(20);
    expect(totalFlats([])).toBe(0);
  });
});

describe('flat import', () => {
  it('says what a file would do before anything is written', () => {
    expect(flatImportSummary({ valid: [{}, {}], errors: [], skipped: 0 })).toBe(
      '2 flats ready to add.',
    );
    expect(
      flatImportSummary({ valid: [{}], errors: [{ row: 4, reason: 'Invalid floor' }], skipped: 3 }),
    ).toBe(
      '1 flat ready to add. 1 row has a problem. 3 already exist and will be left as they are.',
    );
    expect(flatImportSummary({ valid: [], errors: [], skipped: 0 })).toBe(
      'No flats to add in this file.',
    );
  });

  it('says what the import did', () => {
    expect(flatImportOutcome({ created: 12, skipped: 1, errors: [] })).toBe(
      'Added 12 flats. 1 already existed.',
    );
    expect(
      flatImportOutcome({ created: 0, skipped: 0, errors: [{ row: 2, reason: 'Missing block' }] }),
    ).toBe('Added 0 flats. 1 row could not be added.');
  });
});
