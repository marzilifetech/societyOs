/**
 * src/lib/phone-input.ts — the mobile number an admin types or pastes on the
 * sign-in page, reduced to the 10 digits the OTP is sent to.
 *
 * What would make these fail: a pasted "+91 98765 43210" kept as its first
 * ten digits ("9198765432" — an OTP sent to a stranger's number, or to none);
 * a trunk "0" left on the front; spaces or dashes kept.
 */
import { describe, expect, it } from 'vitest';

import { nationalNumber, spacedNumber } from '@/lib/phone-input';

describe('nationalNumber', () => {
  it.each([
    ['9876543210', '9876543210'],
    ['98765 43210', '9876543210'],
    ['98765-43210', '9876543210'],
    ['+91 98765 43210', '9876543210'],
    ['+919876543210', '9876543210'],
    ['919876543210', '9876543210'],
    ['09876543210', '9876543210'],
    ['98765', '98765'],
    ['', ''],
  ])('reads %j as %j', (typed, expected) => {
    expect(nationalNumber(typed)).toBe(expected);
  });

  it('never returns more than ten digits', () => {
    expect(nationalNumber('98765432109999')).toHaveLength(10);
  });

  it('keeps a number being typed that merely starts with 91', () => {
    expect(nationalNumber('91234')).toBe('91234');
    expect(nationalNumber('9123456789')).toBe('9123456789');
  });
});

describe('spacedNumber', () => {
  it('groups a full number as it is read aloud', () => {
    expect(spacedNumber('9876543210')).toBe('+91 98765 43210');
  });
});
