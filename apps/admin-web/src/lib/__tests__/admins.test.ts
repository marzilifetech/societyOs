/**
 * src/lib/admins.ts — adding an admin from the console.
 *
 * What would make these fail: a number saved as typed ("98765 43210"), when
 * sign-in looks the person up as +919876543210 — they could never log in; a
 * number that is not an Indian mobile reaching the API; blocks typed as
 * "A, b , A" granting the same block twice or an empty one; a role named "IT"
 * or "1st floor lead" sent with a key the API refuses (it must start with a
 * letter and be 3 to 32 characters).
 */
import { describe, expect, it } from 'vitest';

import {
  adminErrors,
  adminPhone,
  adminPhoneError,
  parseBlocks,
  roleErrors,
  roleKeyFor,
} from '@/lib/admins';

describe('adminPhoneError', () => {
  it('accepts a 10-digit Indian mobile, however it was typed', () => {
    expect(adminPhoneError('98765 43210')).toBeUndefined();
    expect(adminPhoneError('+91 98765 43210')).toBeUndefined();
    expect(adminPhoneError('09876543210')).toBeUndefined();
  });

  it('asks for all 10 digits, and a mobile prefix', () => {
    expect(adminPhoneError('98765')).toBe('Enter all 10 digits of their mobile number.');
    expect(adminPhoneError('')).toBe('Enter all 10 digits of their mobile number.');
    expect(adminPhoneError('1234567890')).toBe('An Indian mobile number starts with 6, 7, 8 or 9.');
  });
});

describe('adminPhone', () => {
  it('is the number as sign-in looks it up', () => {
    expect(adminPhone('98765 43210')).toBe('+919876543210');
    expect(adminPhone('+91-98765-43210')).toBe('+919876543210');
  });
});

describe('parseBlocks', () => {
  it('splits on commas, trims, and drops blanks and repeats', () => {
    expect(parseBlocks('A, b , ,A, Tower 2')).toEqual(['A', 'b', 'Tower 2']);
    expect(parseBlocks('  ')).toEqual([]);
  });
});

describe('roleKeyFor', () => {
  const KEY = /^[a-z][a-z0-9_]{2,31}$/; // UpsertAdminRoleDto's rule

  it('makes a key from the name the admin typed', () => {
    expect(roleKeyFor('Facility Manager')).toBe('facility_manager');
    expect(roleKeyFor('  Gate & Security  ')).toBe('gate_security');
  });

  it('always makes a key the API accepts', () => {
    for (const name of ['IT', '1st floor lead', 'प्रबंधक', 'A'.repeat(60), '__x__']) {
      expect(roleKeyFor(name)).toMatch(KEY);
    }
    expect(roleKeyFor('IT')).toBe('role_it');
    expect(roleKeyFor('1st floor lead')).toBe('role_1st_floor_lead');
  });
});

describe('roleErrors', () => {
  it('needs a name of two letters or more, and at least one permission', () => {
    expect(roleErrors({ name: 'Facility manager', permissions: ['notices:write'] })).toEqual({});
    expect(roleErrors({ name: ' A ', permissions: [] })).toEqual({
      name: 'Give the role a name of at least 2 letters.',
      permissions: 'Pick at least one thing this role can do.',
    });
  });
});

describe('adminErrors', () => {
  it('needs a mobile number and a role; a name is optional but not one letter', () => {
    expect(adminErrors({ phone: '98765 43210', name: '', roleKey: 'manager' })).toEqual({});
    expect(adminErrors({ phone: '98765', name: 'A', roleKey: '' })).toEqual({
      phone: 'Enter all 10 digits of their mobile number.',
      name: 'Enter at least 2 letters, or leave the name blank.',
      roleKey: 'Choose a role.',
    });
  });
});
