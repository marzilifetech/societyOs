import { describe, expect, it } from 'vitest';

import { cn } from '@/lib/cn';

describe('cn', () => {
  // Plain tailwind-merge read `text-title-1` (a size) and `text-tone-*-ink`
  // (a colour) as two colours and kept only the last: the dashboard's money
  // figures came out body-sized.
  it('keeps a token text role beside a text colour', () => {
    expect(cn('text-title-1', 'text-tone-success-ink')).toBe('text-title-1 text-tone-success-ink');
  });

  it('still lets a later text role replace an earlier one', () => {
    expect(cn('text-body', 'text-caption')).toBe('text-caption');
  });

  it('still merges plain Tailwind as before', () => {
    expect(cn('px-2 py-1', 'px-4', false && 'hidden')).toBe('py-1 px-4');
  });
});
