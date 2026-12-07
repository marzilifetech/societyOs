import { describe, expect, it } from 'vitest';

import {
  SOS_FALLBACK_POLL_SECONDS,
  SOS_PAGE_DESCRIPTION,
  broadcastPreview,
  broadcastSeverityView,
  canAddRecipient,
  contactError,
  mapsUrl,
  parseEmergencyContacts,
  recentBroadcastView,
  responseTimeLabel,
  sosLocation,
  sosRaisedBy,
  sosStatusView,
  type SosAlert,
} from '@/lib/sos';

const alert = (over: Partial<SosAlert> = {}): SosAlert => ({
  id: 'a1',
  status: 'ACTIVE',
  createdAt: '2026-12-06T10:00:00.000Z',
  resident: {
    id: 'u1',
    name: 'Asha Rao',
    phone: '+919876543210',
    role: 'RESIDENT',
    resident: { flat: { block: 'B', number: '204' } },
    staffMember: null,
  },
  ...over,
});

describe('SOS_FALLBACK_POLL_SECONDS', () => {
  // New alerts arrive on the realtime connection (`sos:new`); the poll only
  // covers a dropped connection. It once ran every 10 s and hit the sos
  // throttler's 429 in under a minute; a minute leaves the bucket (5/min)
  // nearly free for acknowledging and resolving.
  it('is a minute, well inside the sos throttler bucket', () => {
    expect(SOS_FALLBACK_POLL_SECONDS).toBe(60);
    expect(60 / SOS_FALLBACK_POLL_SECONDS).toBeLessThan(5);
  });

  // The page told admins "every 10 seconds" while polling every 15; the copy
  // reads the same constant, so it cannot promise a refresh it does not do.
  it('is what the page says', () => {
    expect(SOS_PAGE_DESCRIPTION).toContain('appears here as soon as it is raised');
    expect(SOS_PAGE_DESCRIPTION).toContain('every minute');
  });
});

describe('sosStatusView', () => {
  it('an unanswered alert is danger and says no one has responded', () => {
    expect(sosStatusView('ACTIVE')).toEqual({ label: 'No one has responded', tone: 'danger' });
  });
  it('an acknowledged alert is warning, not resolved', () => {
    expect(sosStatusView('ACKNOWLEDGED')).toEqual({
      label: 'Someone is responding',
      tone: 'warning',
    });
  });
  it('an unknown status is humanised and neutral', () => {
    expect(sosStatusView('ESCALATED')).toEqual({ label: 'Escalated', tone: 'neutral' });
  });
});

describe('sosRaisedBy', () => {
  it('a resident with their flat and phone', () => {
    expect(sosRaisedBy(alert())).toEqual({
      name: 'Asha Rao',
      kind: 'Resident',
      flat: 'B-204',
      phone: '+919876543210',
    });
  });
  it('a staff member is "Staff", with the designation when there is one', () => {
    const raised = sosRaisedBy(
      alert({
        resident: {
          id: 'u2',
          name: 'Ravi',
          phone: null,
          role: 'STAFF',
          resident: null,
          staffMember: { designation: 'Guard' },
        },
      }),
    );
    expect(raised).toEqual({ name: 'Ravi', kind: 'Staff · Guard', flat: '—', phone: '—' });
  });
  it('a staff profile on a non-STAFF role still reads as staff', () => {
    const raised = sosRaisedBy(
      alert({
        resident: { id: 'u3', name: 'Meena', role: 'HOUSEKEEPING', staffMember: {} },
      }),
    );
    expect(raised.kind).toBe('Staff');
  });
  it('a missing person never renders "undefined"', () => {
    expect(sosRaisedBy(alert({ resident: null }))).toEqual({
      name: 'Unknown',
      kind: 'Resident',
      flat: '—',
      phone: '—',
    });
  });
});

describe('sosLocation', () => {
  it('both coordinates, six decimals', () => {
    expect(sosLocation(alert({ lat: 12.9716, lng: 77.5946 }))).toBe('12.971600, 77.594600');
  });
  it('a coordinate of 0 is still a location', () => {
    expect(sosLocation(alert({ lat: 0, lng: 77.5 }))).toBe('0.000000, 77.500000');
  });
  it('no location when either is missing', () => {
    expect(sosLocation(alert({ lat: 12.9, lng: null }))).toBeNull();
    expect(sosLocation(alert())).toBeNull();
  });
  it('a maps link only with a location', () => {
    expect(mapsUrl(alert({ lat: 12.5, lng: 77.25 }))).toBe(
      'https://www.google.com/maps/search/?api=1&query=12.5%2C77.25',
    );
    expect(mapsUrl(alert())).toBeNull();
  });
});

describe('responseTimeLabel', () => {
  it('seconds under a minute', () => {
    expect(responseTimeLabel(45)).toBe('45 sec');
  });
  it('minutes and seconds', () => {
    expect(responseTimeLabel(125)).toBe('2 min 5 sec');
  });
  it('whole minutes drop the seconds', () => {
    expect(responseTimeLabel(120)).toBe('2 min');
  });
  it('nothing for a missing time', () => {
    expect(responseTimeLabel(null)).toBeNull();
    expect(responseTimeLabel(undefined)).toBeNull();
  });
});

describe('broadcastSeverityView', () => {
  it('each severity has a tone and says who it reaches and how', () => {
    expect(broadcastSeverityView('INFO')).toMatchObject({ label: 'Information', tone: 'info' });
    expect(broadcastSeverityView('WARNING')).toMatchObject({ label: 'Warning', tone: 'warning' });
    expect(broadcastSeverityView('EMERGENCY')).toMatchObject({
      label: 'Emergency',
      tone: 'danger',
    });
  });
  it('only an emergency is described as ringing like an SOS alarm', () => {
    expect(broadcastSeverityView('EMERGENCY').reach).toMatch(/alarm/i);
    expect(broadcastSeverityView('WARNING').reach).not.toMatch(/alarm/i);
    expect(broadcastSeverityView('INFO').reach).not.toMatch(/alarm/i);
  });
});

describe('recentBroadcastView', () => {
  // The backend stores severity only as isPinned (EMERGENCY ⇒ pinned).
  it('a pinned broadcast was an emergency', () => {
    expect(recentBroadcastView({ isPinned: true })).toEqual({ label: 'Emergency', tone: 'danger' });
  });
  it('an unpinned one was information or a warning', () => {
    expect(recentBroadcastView({ isPinned: false })).toEqual({
      label: 'Information or warning',
      tone: 'info',
    });
  });
});

describe('parseEmergencyContacts', () => {
  it('reads valid contacts from society config', () => {
    expect(
      parseEmergencyContacts({
        emergencyContacts: [{ id: 'x', label: 'Medical', phone: '108' }],
      }),
    ).toEqual([{ id: 'x', label: 'Medical', phone: '108' }]);
  });
  it('gives a stable id to a contact saved without one', () => {
    expect(
      parseEmergencyContacts({ emergencyContacts: [{ label: 'Police', phone: '100' }] }),
    ).toEqual([{ id: 'c-0-100', label: 'Police', phone: '100' }]);
  });
  it('drops malformed entries and survives missing config', () => {
    expect(
      parseEmergencyContacts({
        emergencyContacts: [null, { label: 'Fire' }, { label: 1, phone: '101' }, 'x'],
      }),
    ).toEqual([]);
    expect(parseEmergencyContacts(null)).toEqual([]);
    expect(parseEmergencyContacts({ emergencyContacts: 'nope' })).toEqual([]);
  });
});

describe('contactError', () => {
  it('asks for a number when it is empty', () => {
    expect(contactError('   ')).toBe('Enter a phone number.');
  });
  it('rejects text that is not a phone number', () => {
    expect(contactError('call me')).toBe('Enter a phone number using digits only, like 108.');
  });
  it('accepts short service numbers and full numbers', () => {
    expect(contactError('108')).toBeNull();
    expect(contactError('+91 98765-43210')).toBeNull();
  });
  it('rejects a number that is too long', () => {
    expect(contactError('1'.repeat(21))).not.toBeNull();
  });
});

describe('canAddRecipient', () => {
  it('needs a name and a phone, ignoring whitespace', () => {
    expect(canAddRecipient({ name: 'Ravi', phone: '98765' })).toBe(true);
    expect(canAddRecipient({ name: ' ', phone: '98765' })).toBe(false);
    expect(canAddRecipient({ name: 'Ravi', phone: '' })).toBe(false);
  });
});

describe('broadcastPreview', () => {
  it('joins the title and message as one sentence pair', () => {
    expect(broadcastPreview(' Gas leak ', ' Leave now. ')).toBe('Gas leak. Leave now.');
  });
  it('does not add a full stop after a title that already ends a sentence', () => {
    expect(broadcastPreview('Fire!', 'Use the stairs.')).toBe('Fire! Use the stairs.');
    expect(broadcastPreview('Water off?', 'Yes, till 6.')).toBe('Water off? Yes, till 6.');
  });
  it('shortens a long message so the dialog stays readable', () => {
    const out = broadcastPreview('T', 'x'.repeat(500));
    expect(out).toBe(`T. ${'x'.repeat(160)}…`);
  });
});
