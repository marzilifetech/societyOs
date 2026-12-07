/**
 * src/lib/community.ts — how the admin Community page reads a post.
 *
 * What would make these fail: an anonymous post shown with a name; a post
 * whose `photoUrls` JSON is not a list breaking the page; the page count
 * off by one, so the last few posts can never be reached.
 */
import { describe, expect, it } from 'vitest';

import { pageCount, postAuthor, postPhotos } from '@/lib/community';

describe('postAuthor', () => {
  it('names the resident and their flat', () => {
    expect(
      postAuthor({
        isAnonymous: false,
        resident: { user: { name: 'Asha Rao' }, flat: { block: 'B', number: '204' } },
      }),
    ).toEqual({ name: 'Asha Rao', flat: 'B-204' });
  });

  it('names nobody for an anonymous post', () => {
    expect(postAuthor({ isAnonymous: true, resident: null })).toEqual({
      name: 'Anonymous',
      flat: null,
    });
  });

  it('falls back when the name is missing', () => {
    expect(postAuthor({ isAnonymous: false, resident: { user: null, flat: null } })).toEqual({
      name: 'A resident',
      flat: null,
    });
  });
});

describe('postPhotos', () => {
  it('keeps only non-empty strings from the JSON list', () => {
    expect(postPhotos(['https://x/a.jpg', '', 3, null, 'https://x/b.jpg'])).toEqual([
      'https://x/a.jpg',
      'https://x/b.jpg',
    ]);
  });

  it('is empty for anything that is not a list', () => {
    expect(postPhotos(null)).toEqual([]);
    expect(postPhotos('https://x/a.jpg')).toEqual([]);
    expect(postPhotos({})).toEqual([]);
  });
});

describe('pageCount', () => {
  it('rounds up, with at least one page', () => {
    expect(pageCount(0, 20)).toBe(1);
    expect(pageCount(20, 20)).toBe(1);
    expect(pageCount(21, 20)).toBe(2);
    expect(pageCount(59, 20)).toBe(3);
  });
});
