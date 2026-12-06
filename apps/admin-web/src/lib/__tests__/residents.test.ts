import { describe, expect, it } from 'vitest';

import {
  REJECT_REASON_MIN,
  aadhaarCaption,
  ageLabel,
  bulkMessageSummary,
  canAddResident,
  documentsView,
  filterResidents,
  flatOptionLabel,
  importOutcome,
  importPreviewSummary,
  initials,
  kycPips,
  rejectReasonError,
  residentFlat,
  residentEditPayload,
  residentStatusView,
  residentTower,
  type AdminResident,
} from '@/lib/residents';

const r = (over: Partial<AdminResident>): AdminResident => ({
  id: 'r',
  userId: 'u',
  name: 'Asha Rao',
  phone: '+919876543210',
  status: 'ACTIVE',
  ...over,
});

describe('residentStatusView', () => {
  it('each status has words and a tone', () => {
    expect(residentStatusView('ACTIVE')).toEqual({ label: 'Active', tone: 'success' });
    expect(residentStatusView('PENDING')).toEqual({
      label: 'Waiting for approval',
      tone: 'warning',
    });
    expect(residentStatusView('INACTIVE')).toEqual({ label: 'Inactive', tone: 'neutral' });
    expect(residentStatusView('REJECTED')).toEqual({ label: 'Rejected', tone: 'danger' });
  });
  it('an unknown status is itself, not "Pending"', () => {
    expect(residentStatusView('MOVED_OUT')).toEqual({ label: 'Moved out', tone: 'neutral' });
  });
});

describe('documentsView', () => {
  it('none, uploaded, verified', () => {
    expect(documentsView('PENDING')).toEqual({ label: 'No documents yet', tone: 'neutral' });
    expect(documentsView('UPLOADED')).toEqual({ label: 'Documents to review', tone: 'info' });
    expect(documentsView('VERIFIED')).toEqual({ label: 'Documents verified', tone: 'success' });
    expect(documentsView(undefined)).toEqual({ label: 'No documents yet', tone: 'neutral' });
  });
  it('rejected documents are shown as rejected, not as missing', () => {
    expect(documentsView('REJECTED')).toEqual({ label: 'Documents rejected', tone: 'danger' });
  });
});

describe('kycPips', () => {
  it('which of the three documents are uploaded', () => {
    expect(kycPips(r({ aadhaarUrl: 'a', panUrl: null, addressProof: 'x' }))).toEqual([
      { label: 'Aadhaar', present: true },
      { label: 'PAN', present: false },
      { label: 'Address proof', present: true },
    ]);
  });
});

describe('residentFlat / residentTower', () => {
  it('a flat with a block reads "B-204", never "B204"', () => {
    expect(residentFlat(r({ flat: { block: 'B', number: '204' } }))).toBe('B-204');
    expect(residentTower(r({ flat: { block: 'B', number: '204' } }))).toBe('B');
  });
  it('falls back to the legacy unit', () => {
    const legacy = r({ flat: null, unit: { flatNumber: '12', tower: 'North' } });
    expect(residentFlat(legacy)).toBe('12');
    expect(residentTower(legacy)).toBe('North');
  });
  it('a dash when there is none', () => {
    expect(residentFlat(r({}))).toBe('—');
    expect(residentTower(r({}))).toBe('—');
  });
});

describe('filterResidents', () => {
  const list = [
    r({ id: '1', name: 'Asha Rao', phone: '+919811111111', flat: { block: 'B', number: '204' } }),
    r({ id: '2', name: 'Ravi Kumar', phone: '+919822222222', status: 'PENDING' }),
    r({ id: '3', name: 'Meena', phone: '+919833333333', status: 'INACTIVE' }),
  ];
  const ids = (xs: AdminResident[]) => xs.map((x) => x.id);

  it('everyone for no search and All', () => {
    expect(ids(filterResidents(list, { status: 'All', search: '' }))).toEqual(['1', '2', '3']);
  });
  it('by status', () => {
    expect(ids(filterResidents(list, { status: 'PENDING', search: '' }))).toEqual(['2']);
  });
  it('by name, any case, and by phone', () => {
    expect(ids(filterResidents(list, { status: 'All', search: 'RAVI' }))).toEqual(['2']);
    expect(ids(filterResidents(list, { status: 'All', search: '98333' }))).toEqual(['3']);
  });
  it('by flat, as the table shows it', () => {
    expect(ids(filterResidents(list, { status: 'All', search: 'b-204' }))).toEqual(['1']);
    expect(ids(filterResidents(list, { status: 'All', search: '204' }))).toEqual(['1']);
  });
  it('ignores surrounding spaces', () => {
    expect(ids(filterResidents(list, { status: 'All', search: '  meena ' }))).toEqual(['3']);
  });
});

describe('initials', () => {
  it('two letters from the first two words', () => {
    expect(initials('asha devi rao')).toBe('AD');
    expect(initials('Meena')).toBe('M');
  });
  it('a placeholder for no name', () => {
    expect(initials('  ')).toBe('?');
    expect(initials(undefined)).toBe('?');
  });
});

describe('bulkMessageSummary', () => {
  it('phones reached, then who will see it in the app', () => {
    expect(
      bulkMessageSummary({ recipients: 52, pushed: 40, inAppOnly: 12, failed: 0, notFound: 0 }),
    ).toBe('Delivered to 40 phones; 12 will see it in the app.');
  });
  it('one phone, failures and people no longer active', () => {
    expect(
      bulkMessageSummary({ recipients: 4, pushed: 1, inAppOnly: 0, failed: 2, notFound: 1 }),
    ).toBe('Delivered to 1 phone; 2 could not be reached yet; 1 no longer active.');
  });
  it('never a bare "sent to 0"', () => {
    expect(
      bulkMessageSummary({ recipients: 0, pushed: 0, inAppOnly: 0, failed: 0, notFound: 0 }),
    ).toBe('No active residents to message.');
  });
});

describe('rejectReasonError', () => {
  it('nothing to say while it is empty: the button is simply off', () => {
    expect(rejectReasonError('')).toBeNull();
  });
  it(`at least ${REJECT_REASON_MIN} characters, not counting spaces at the ends`, () => {
    expect(rejectReasonError('   short    ')).toBe(
      `Write at least ${REJECT_REASON_MIN} characters so they know what to fix.`,
    );
    expect(rejectReasonError('Flat number does not match')).toBeNull();
  });
});

describe('canAddResident', () => {
  it('needs a name, a phone and a flat', () => {
    expect(canAddResident({ name: 'A', phone: '9', flatId: 'f' })).toBe(true);
    expect(canAddResident({ name: ' ', phone: '9', flatId: 'f' })).toBe(false);
    expect(canAddResident({ name: 'A', phone: '', flatId: 'f' })).toBe(false);
    expect(canAddResident({ name: 'A', phone: '9', flatId: '' })).toBe(false);
  });
});

describe('flatOptionLabel', () => {
  it('"B-204 · Floor 2", the floor only when known', () => {
    expect(flatOptionLabel({ id: 'f', block: 'B', number: '204', floor: 2 })).toBe(
      'B-204 · Floor 2',
    );
    expect(flatOptionLabel({ id: 'f', block: null, number: '12', floor: null })).toBe('12');
  });
  it('floor 0 is the ground floor, not missing', () => {
    expect(flatOptionLabel({ id: 'f', block: 'A', number: '1', floor: 0 })).toBe(
      'A-1 · Ground floor',
    );
  });
});

describe('importPreviewSummary', () => {
  it('what will happen, in words', () => {
    expect(
      importPreviewSummary({ valid: [1, 2, 3], errors: [{ row: 4, reason: 'x' }], skipped: 2 }),
    ).toBe(
      '3 residents ready to add. 1 row has a problem. 2 already registered will be left as they are.',
    );
  });
  it('one of each reads in the singular, and zero parts are left out', () => {
    expect(importPreviewSummary({ valid: [1], errors: [], skipped: 0 })).toBe(
      '1 resident ready to add.',
    );
  });
  it('nothing to add says so', () => {
    expect(importPreviewSummary({ valid: [], errors: [], skipped: 0 })).toBe(
      'No residents to add in this file.',
    );
  });
});

describe('importOutcome', () => {
  it('created, then what was left out', () => {
    expect(importOutcome({ created: 5, skipped: 1, errors: [{ row: 3, reason: 'x' }] })).toBe(
      'Added 5 residents. 1 already registered. 1 row could not be added.',
    );
    expect(importOutcome({ created: 1, skipped: 0, errors: [] })).toBe('Added 1 resident.');
  });
});

describe('ageLabel', () => {
  const today = new Date('2026-12-07T06:00:00.000Z');
  it('whole years, counting the birthday only once it has come', () => {
    expect(ageLabel('1950-12-07', today)).toBe('76 years');
    expect(ageLabel('1950-12-08', today)).toBe('75 years');
    expect(ageLabel('1950-01-01T00:00:00.000Z', today)).toBe('76 years');
  });
  it('nothing for no date or a date that does not parse', () => {
    expect(ageLabel(null, today)).toBeNull();
    expect(ageLabel('not a date', today)).toBeNull();
  });
});

describe('aadhaarCaption', () => {
  it('only the last four digits ever reach the console', () => {
    expect(aadhaarCaption('1234')).toBe('XXXX XXXX 1234');
    expect(aadhaarCaption(null)).toBe('Number not given');
  });
});

describe('residentEditPayload', () => {
  const form = {
    dateOfBirth: '1950-12-07',
    roleNote: '  Treasurer ',
    emergencyName: '',
    emergencyPhone: '',
  };
  it('trims, and clears what was emptied instead of leaving it as it was', () => {
    expect(residentEditPayload(form)).toEqual({
      dateOfBirth: '1950-12-07',
      roleNote: 'Treasurer',
      emergencyContact: null,
    });
    expect(residentEditPayload({ ...form, dateOfBirth: '', roleNote: ' ' })).toEqual({
      dateOfBirth: null,
      roleNote: null,
      emergencyContact: null,
    });
  });
  it('an emergency contact with either part', () => {
    expect(
      residentEditPayload({ ...form, emergencyName: ' Arun ', emergencyPhone: '' })
        .emergencyContact,
    ).toEqual({ name: 'Arun' });
    expect(
      residentEditPayload({ ...form, emergencyName: 'Arun', emergencyPhone: '+91 98450 00000' })
        .emergencyContact,
    ).toEqual({ name: 'Arun', phone: '+91 98450 00000' });
  });
});
