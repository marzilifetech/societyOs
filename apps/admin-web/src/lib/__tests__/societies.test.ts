/**
 * src/lib/societies.ts — the platform Societies list.
 *
 * What would make these fail: a ?status= in the URL trusted as it came, so a
 * typo asked the API for a status that does not exist; archived societies
 * asked for without includeArchived, so the Archived tab was always empty;
 * an action offered that the society's state does not allow (resuming an
 * active society, archiving a suspended one); the first admin's number sent
 * as typed, so sign-in (which looks up +91 and ten digits) never found them;
 * blank optional fields sent as "" to a DTO that rejects them.
 */
import { describe, expect, it } from 'vitest';

import {
  EMPTY_SOCIETY,
  createSocietyPayload,
  csvRowCount,
  firstAdminErrors,
  restoreOutcome,
  societiesPath,
  societyActions,
  societyErrors,
  societyFilterFrom,
  societyFormFrom,
  societyStatusView,
  updateSocietyPayload,
} from '@/lib/societies';

describe('societyStatusView', () => {
  it('names each status in words, with a tone', () => {
    expect(societyStatusView('ACTIVE')).toEqual({ label: 'Active', tone: 'success' });
    expect(societyStatusView('SUSPENDED')).toEqual({ label: 'Suspended', tone: 'warning' });
    expect(societyStatusView('ARCHIVED')).toEqual({ label: 'Archived', tone: 'neutral' });
  });
});

describe('societyFilterFrom', () => {
  it('takes a known status from the URL, and All for anything else', () => {
    expect(societyFilterFrom('SUSPENDED')).toBe('SUSPENDED');
    expect(societyFilterFrom('suspended')).toBe('ALL');
    expect(societyFilterFrom(null)).toBe('ALL');
  });
});

describe('societiesPath', () => {
  it('asks for one status, and for archived ones explicitly', () => {
    expect(societiesPath('ALL', '')).toBe('/admin/societies');
    expect(societiesPath('ACTIVE', ' Primus ')).toBe(
      '/admin/societies?search=Primus&status=ACTIVE',
    );
    expect(societiesPath('ARCHIVED', '')).toBe(
      '/admin/societies?status=ARCHIVED&includeArchived=true',
    );
  });
});

describe('societyActions', () => {
  it('offers only what the society’s state allows', () => {
    expect(societyActions('ACTIVE')).toEqual(['suspend', 'archive']);
    expect(societyActions('SUSPENDED')).toEqual(['resume']);
    expect(societyActions('ARCHIVED')).toEqual(['restore']);
    expect(societyActions('SOMETHING')).toEqual([]);
  });
});

describe('societyErrors', () => {
  const ok = {
    ...EMPTY_SOCIETY,
    name: 'Sunrise Enclave',
    address: '12 Lake Road',
    city: 'Bengaluru',
    pincode: '560103',
  };

  it('passes a complete society, with the optional fields blank', () => {
    expect(societyErrors(ok)).toEqual({});
  });

  it('asks for what the API requires, in its own limits', () => {
    expect(societyErrors({ ...ok, name: 'S', address: ' ', city: '', pincode: '5601' })).toEqual({
      name: expect.any(String),
      address: expect.any(String),
      city: expect.any(String),
    });
    expect(societyErrors({ ...ok, pincode: '56 0103' }).pincode).toBeDefined();
    expect(societyErrors({ ...ok, pincode: '123' }).pincode).toBeDefined();
  });

  it('checks the optional fields only when filled', () => {
    expect(
      societyErrors({ ...ok, shortCode: 'MZ PLH', contactEmail: 'office@', contactPhone: '12' }),
    ).toEqual({
      shortCode: expect.any(String),
      contactEmail: expect.any(String),
      contactPhone: expect.any(String),
    });
    expect(
      societyErrors({
        ...ok,
        shortCode: 'mz-plh1',
        contactEmail: 'a@b.in',
        contactPhone: '080 2345 6789',
      }),
    ).toEqual({});
  });
});

describe('createSocietyPayload', () => {
  const society = {
    ...EMPTY_SOCIETY,
    name: ' Sunrise Enclave ',
    shortCode: ' mz-sun ',
    address: '12 Lake Road',
    city: 'Bengaluru',
    pincode: '560103',
  };

  it('saves the admin’s number the way sign-in looks it up', () => {
    const body = createSocietyPayload(
      society,
      { name: 'Anita Rao', phone: '+91 98765 43210', email: '' },
      { flats: '', residents: '' },
    );
    expect(body.adminPhone).toBe('+919876543210');
  });

  it('leaves out blank optional fields and upper-cases the join code', () => {
    expect(
      createSocietyPayload(
        society,
        { name: 'Anita Rao', phone: '9876543210', email: ' ' },
        { flats: ' ', residents: 'name,phone\nA,1' },
      ),
    ).toEqual({
      name: 'Sunrise Enclave',
      address: '12 Lake Road',
      city: 'Bengaluru',
      pincode: '560103',
      showInDirectory: true,
      shortCode: 'MZ-SUN',
      adminName: 'Anita Rao',
      adminPhone: '+919876543210',
      residentsCsv: 'name,phone\nA,1',
    });
  });
});

describe('updateSocietyPayload', () => {
  it('sends what can be edited, and clears a contact left blank', () => {
    expect(
      updateSocietyPayload({
        ...EMPTY_SOCIETY,
        name: ' Sunrise ',
        address: 'Road',
        city: 'Pune',
        pincode: '411001',
        shortCode: 'IGNORED',
        contactEmail: ' ',
        contactPhone: '080 1234 5678',
        showInDirectory: false,
      }),
    ).toEqual({
      name: 'Sunrise',
      address: 'Road',
      city: 'Pune',
      pincode: '411001',
      showInDirectory: false,
      contactEmail: null,
      contactPhone: '080 1234 5678',
    });
  });
});

describe('societyFormFrom', () => {
  it('fills the form from the API, blanks for missing contacts', () => {
    expect(
      societyFormFrom({
        name: 'Sunrise',
        shortCode: null,
        address: 'Road',
        city: 'Pune',
        pincode: '411001',
        contactEmail: null,
        contactPhone: '080',
        showInDirectory: true,
      }),
    ).toEqual({
      name: 'Sunrise',
      shortCode: '',
      address: 'Road',
      city: 'Pune',
      pincode: '411001',
      contactEmail: '',
      contactPhone: '080',
      showInDirectory: true,
    });
  });
});

describe('csvRowCount', () => {
  it('counts data rows: not the header, not blank lines', () => {
    expect(csvRowCount('')).toBe(0);
    expect(csvRowCount('block,floor,number\n')).toBe(0);
    expect(csvRowCount('block,floor,number\r\nA,1,101\r\n\r\nA,1,102\n\n')).toBe(2);
  });
});

describe('firstAdminErrors', () => {
  it('asks for a name and a 10-digit mobile; the email only if given', () => {
    expect(firstAdminErrors({ name: 'Anita Rao', phone: '+91 98765 43210', email: '' })).toEqual(
      {},
    );
    expect(firstAdminErrors({ name: 'A', phone: '98765', email: 'anita@' })).toEqual({
      name: expect.any(String),
      phone: expect.any(String),
      email: expect.any(String),
    });
  });
});

describe('restoreOutcome', () => {
  it('says how many people can sign in again', () => {
    expect(
      restoreOutcome('Sunrise', { restored: true, reactivated: 2, accountsRestored: true }),
    ).toEqual({
      tone: 'success',
      message: 'Sunrise is restored. 2 people can sign in again.',
    });
    expect(
      restoreOutcome('Sunrise', { restored: true, reactivated: 1, accountsRestored: true }).message,
    ).toBe('Sunrise is restored. 1 person can sign in again.');
  });

  it('warns when nobody could be switched back on', () => {
    expect(
      restoreOutcome('Sunrise', { restored: true, reactivated: 0, accountsRestored: false }),
    ).toEqual({ tone: 'warning', message: expect.stringContaining('still switched off') });
    // An API from before the change, with no counts: no claim either way.
    expect(restoreOutcome('Sunrise', { restored: true })).toEqual({
      tone: 'success',
      message: 'Sunrise is restored.',
    });
  });
});
