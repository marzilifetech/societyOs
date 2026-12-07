/**
 * src/lib/error-screen.ts — what the crash screen may show.
 *
 * What would make these fail: the raw error message shown in production,
 * where it can carry a query, an id or a stack line to whoever is looking at
 * the screen; or the Sentry digest dropped, leaving the admin nothing to quote
 * to support.
 */
import { describe, expect, it } from 'vitest';

import { errorDetails } from '@/lib/error-screen';

const error = Object.assign(new Error('Invalid `prisma.user.findMany()` invocation'), {
  digest: '2811449512',
});

describe('errorDetails', () => {
  it('shows only a reference in production', () => {
    expect(errorDetails(error, 'production')).toEqual({ reference: '2811449512' });
  });

  it('shows the message too while developing', () => {
    expect(errorDetails(error, 'development')).toEqual({
      reference: '2811449512',
      technical: 'Invalid `prisma.user.findMany()` invocation',
    });
  });

  it('has nothing to show for an error with neither', () => {
    expect(errorDetails(new Error(''), 'production')).toEqual({});
  });
});
