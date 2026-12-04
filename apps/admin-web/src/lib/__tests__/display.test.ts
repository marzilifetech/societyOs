/**
 * What the console shows for a person and a flat, from the shapes the API
 * actually returns. Admin tables read keys the backend never sends
 * (`resident.name`, `resident.unit.flatNumber`), so names and flats were blank
 * on Complaints, Feedback, Medical, Service Requests and more.
 *
 * What would make these fail: a name read from a key the API does not send;
 * "undefined-101" or "-" where a flat should be; a blank cell instead of "—".
 */
import { describe, expect, it } from 'vitest';

import {
  feedbackState,
  flatLabel,
  humanizeEnum,
  laundryNextStep,
  laundryStatus,
  orderItemCount,
  personName,
  serviceRequestStatus,
} from '@/lib/display';

describe('flatLabel', () => {
  it('is block-number, as residents say it', () => {
    expect(flatLabel({ block: 'A', number: '101' })).toBe('A-101');
  });

  it('is the number alone when there is no block', () => {
    expect(flatLabel({ block: '', number: '101' })).toBe('101');
    expect(flatLabel({ number: '101' })).toBe('101');
  });

  it('is a dash, never "undefined", when the flat is missing', () => {
    expect(flatLabel(null)).toBe('—');
    expect(flatLabel(undefined)).toBe('—');
    expect(flatLabel({ block: 'A' })).toBe('—');
  });
});

describe('personName', () => {
  it('reads the user name the API includes (resident.user.name)', () => {
    expect(personName({ user: { name: 'Asha Rao' } })).toBe('Asha Rao');
  });

  it('accepts a direct name too', () => {
    expect(personName({ name: 'Ravi Kumar' })).toBe('Ravi Kumar');
  });

  it('falls back when there is no name', () => {
    expect(personName({ user: { name: null } })).toBe('—');
    expect(personName(null, 'Resident')).toBe('Resident');
    expect(personName({ user: { name: '  ' } }, 'Resident')).toBe('Resident');
  });
});

// Feedback has a status (SUBMITTED / ACKNOWLEDGED / RESOLVED), not an
// `isReviewed` flag — reading that kept every item "Pending" after review.
describe('feedbackState', () => {
  it.each([
    ['SUBMITTED', false, 'Pending'],
    ['ACKNOWLEDGED', true, 'Reviewed'],
    ['RESOLVED', true, 'Resolved'],
  ] as const)('%s → reviewed %s, "%s"', (status, reviewed, label) => {
    expect(feedbackState(status)).toEqual({ reviewed, label });
  });
});

describe('humanizeEnum', () => {
  it.each([
    ['IN_PROGRESS', 'In progress'],
    ['FALSE_ALARM', 'False alarm'],
    ['WASH_AND_FOLD', 'Wash and fold'],
    ['OTHER', 'Other'],
  ])('%s → "%s"', (code, words) => {
    expect(humanizeEnum(code)).toBe(words);
  });

  it('is empty for nothing, never "undefined"', () => {
    expect(humanizeEnum(undefined)).toBe('');
    expect(humanizeEnum(null)).toBe('');
  });
});

// The backend's ServiceRequestStatus, every value. The list and the dashboard
// each had a map without CANCELLED, so a resident-cancelled request fell back
// to "Pending".
const SERVICE_REQUEST_STATUSES = [
  'PENDING',
  'ASSIGNED',
  'IN_PROGRESS',
  'COMPLETED',
  'REJECTED',
  'CLOSED',
  'CANCELLED',
];

describe('serviceRequestStatus', () => {
  it('names every status the backend has — none falls back to Pending', () => {
    for (const status of SERVICE_REQUEST_STATUSES.filter((s) => s !== 'PENDING')) {
      expect([status, serviceRequestStatus(status).label]).not.toEqual([status, 'Pending']);
    }
    expect(serviceRequestStatus('CANCELLED').label).toBe('Cancelled');
    expect(serviceRequestStatus('IN_PROGRESS').label).toBe('In progress');
  });

  it('humanizes a status it does not know rather than calling it Pending', () => {
    expect(serviceRequestStatus('ON_HOLD').label).toBe('On hold');
  });
});

// The backend's LaundryBookingStatus. The page used PENDING / CONFIRMED /
// COMPLETED — none of which exist — so every booking showed "Pending", the
// status tabs sent values the API rejects, and no action ever appeared.
const LAUNDRY_STATUSES = [
  'SCHEDULED',
  'PICKED_UP',
  'IN_PROGRESS',
  'READY',
  'DELIVERED',
  'CANCELLED',
];

describe('laundryStatus / laundryNextStep', () => {
  it('names every status the backend has', () => {
    expect(LAUNDRY_STATUSES.map((s) => laundryStatus(s).label)).toEqual([
      'Scheduled',
      'Picked up',
      'Washing',
      'Ready',
      'Delivered',
      'Cancelled',
    ]);
  });

  it('offers the next step of the lifecycle, and none at the end', () => {
    expect(laundryNextStep('SCHEDULED')).toEqual({ status: 'PICKED_UP', label: 'Mark picked up' });
    expect(laundryNextStep('PICKED_UP')).toEqual({ status: 'IN_PROGRESS', label: 'Start washing' });
    expect(laundryNextStep('IN_PROGRESS')).toEqual({ status: 'READY', label: 'Mark ready' });
    expect(laundryNextStep('READY')).toEqual({ status: 'DELIVERED', label: 'Mark delivered' });
    expect(laundryNextStep('DELIVERED')).toBeNull();
    expect(laundryNextStep('CANCELLED')).toBeNull();
  });
});

// Vendor orders store their items as JSON ([{ name, quantity, unitPrice }]);
// the page read an `itemsCount` the API never sends.
describe('orderItemCount', () => {
  it('adds up the quantities', () => {
    expect(orderItemCount([{ quantity: 2 }, { quantity: 1 }])).toBe(3);
  });
  it('counts a line without a quantity as one', () => {
    expect(orderItemCount([{ name: 'Milk' }, { quantity: 3 }])).toBe(4);
  });
  it('is null when items are not a list', () => {
    expect(orderItemCount(null)).toBeNull();
    expect(orderItemCount({})).toBeNull();
  });
});
