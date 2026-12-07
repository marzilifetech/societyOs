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
  durationLabel,
  actorLabel,
  dateRange,
  dayLabel,
  feedbackState,
  flatLabel,
  humanizeEnum,
  laundryNextStep,
  laundryStatus,
  leaveDays,
  onIstDay,
  orderItemCount,
  personName,
  plural,
  serviceRequestStatus,
  topDishSummary,
  walletTxnStatus,
  walletTxnType,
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
    ['WASH_AND_FOLD', 'Wash & fold'],
    ['WASH_AND_IRON', 'Wash & iron'],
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

  // The StatusChip tone. In progress is amber everywhere (plan §0 default);
  // a rejected request reads as a problem; closed and cancelled are finished
  // with nothing owed, so neutral.
  it('gives every status a tone, and an unknown one neutral', () => {
    expect(SERVICE_REQUEST_STATUSES.map((s) => [s, serviceRequestStatus(s).tone])).toEqual([
      ['PENDING', 'info'],
      ['ASSIGNED', 'info'],
      ['IN_PROGRESS', 'progress'],
      ['COMPLETED', 'success'],
      ['REJECTED', 'danger'],
      ['CLOSED', 'neutral'],
      ['CANCELLED', 'neutral'],
    ]);
    expect(serviceRequestStatus('ON_HOLD').tone).toBe('neutral');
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

  it('tones each status: waiting, under way, ready, done', () => {
    expect(LAUNDRY_STATUSES.map((s) => laundryStatus(s).tone)).toEqual([
      'info',
      'progress',
      'progress',
      'success',
      'neutral',
      'neutral',
    ]);
    expect(laundryStatus('LOST')).toEqual({ label: 'Lost', tone: 'neutral' });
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

describe('humanizeEnum — codes whose words are not the code', () => {
  it('says what the resident asked for, not the code', () => {
    expect(humanizeEnum('FORM_HELP')).toBe('Document help');
    expect(humanizeEnum('NO_SHOW')).toBe('No-show');
    expect(humanizeEnum('PAYMENT_CERT')).toBe('Payment certificate');
    expect(humanizeEnum('WASH_AND_FOLD')).toBe('Wash & fold');
  });

  it('still reads any other code in words', () => {
    expect(humanizeEnum('FALSE_ALARM')).toBe('False alarm');
    expect(humanizeEnum('DEEP_CLEAN')).toBe('Deep clean');
  });
});

describe('plural', () => {
  it('one is singular — never "1 complaints"', () => {
    expect(plural(1, 'complaint')).toBe('1 complaint');
  });

  it('none and many are plural', () => {
    expect(plural(0, 'request')).toBe('0 requests');
    expect(plural(3, 'request')).toBe('3 requests');
  });

  it('takes an irregular plural', () => {
    expect(plural(1, 'amenity', 'amenities')).toBe('1 amenity');
    expect(plural(4, 'amenity', 'amenities')).toBe('4 amenities');
  });
});

describe('leaveDays', () => {
  it('counts both ends: a one-day leave is one day, not "0 days"', () => {
    expect(leaveDays('2026-12-05T00:00:00.000Z', '2026-12-05T00:00:00.000Z')).toBe(1);
  });

  it('the 5th to the 7th is three days', () => {
    expect(leaveDays('2026-12-05', '2026-12-07')).toBe(3);
    expect(leaveDays('2026-12-05T00:00:00.000Z', '2026-12-07T00:00:00.000Z')).toBe(3);
  });

  it('is null when a date is missing or unreadable', () => {
    expect(leaveDays(null, '2026-12-07')).toBeNull();
    expect(leaveDays('2026-12-05', 'soon')).toBeNull();
  });
});

describe('dateRange', () => {
  it('is "—" for a visit with no window (guest-parking requests), never "1 Jan – 1 Jan"', () => {
    expect(dateRange(null, null)).toBe('—');
    expect(dateRange(undefined, '2026-12-05T05:00:00.000Z')).toBe('—');
  });

  it('reads day and month, in India time, for both ends', () => {
    expect(dateRange('2026-12-04T05:00:00.000Z', '2026-12-05T05:00:00.000Z')).toBe('4 Dec – 5 Dec');
  });

  it('shows a one-day window once', () => {
    expect(dateRange('2026-12-04T05:00:00.000Z', '2026-12-04T15:00:00.000Z')).toBe('4 Dec');
  });
});

describe('actorLabel', () => {
  it("is the admin's name and role in words, never a raw user id", () => {
    expect(actorLabel({ actorName: 'Priya Sharma', actorId: 'u-1', actorRole: 'ADMIN' })).toBe(
      'Priya Sharma · Admin',
    );
  });

  it('is "System" when nobody acted, and an unnamed account by its role', () => {
    expect(actorLabel({ actorId: null })).toBe('System');
    expect(actorLabel({ actorId: 'u-2', actorName: null, actorRole: 'SUPER_ADMIN' })).toBe(
      'Unnamed account · Super admin',
    );
  });
});

describe('dayLabel', () => {
  it('reads a date with its year, in India time', () => {
    expect(dayLabel('2026-12-04T05:00:00.000Z')).toBe('4 Dec 2026');
  });

  it('is "—" for no date or an unreadable one, never "Invalid Date"', () => {
    expect(dayLabel(null)).toBe('—');
    expect(dayLabel(undefined)).toBe('—');
    expect(dayLabel('not a date')).toBe('—');
  });
});

describe('walletTxnStatus', () => {
  // The page keyed SUCCESS, which the enum does not have (PENDING | COMPLETED
  // | FAILED), so every completed transaction read the raw "COMPLETED".
  it('names each wallet transaction state', () => {
    expect(walletTxnStatus('COMPLETED').label).toBe('Completed');
    expect(walletTxnStatus('PENDING').label).toBe('Pending');
    expect(walletTxnStatus('FAILED').label).toBe('Failed');
  });

  it('an unknown state in words', () => {
    expect(walletTxnStatus('ON_HOLD').label).toBe('On hold');
  });

  it('carries a status tone, not colour classes', () => {
    expect(walletTxnStatus('COMPLETED').tone).toBe('success');
    expect(walletTxnStatus('PENDING').tone).toBe('warning');
    expect(walletTxnStatus('FAILED').tone).toBe('danger');
    expect(walletTxnStatus('ON_HOLD').tone).toBe('neutral');
  });
});

describe('walletTxnType', () => {
  it('names money in, money out and refunds, each with a tone', () => {
    expect(walletTxnType('CREDIT')).toEqual({ label: 'Credit', tone: 'success' });
    expect(walletTxnType('DEBIT')).toEqual({ label: 'Debit', tone: 'warning' });
    expect(walletTxnType('REFUND')).toEqual({ label: 'Refund', tone: 'info' });
  });

  it('an unknown type in words', () => {
    expect(walletTxnType('ADJUSTMENT')).toEqual({ label: 'Adjustment', tone: 'neutral' });
  });
});

describe('topDishSummary', () => {
  // The analytics send ratings per dish, not orders: the card read
  // "undefined orders".
  it('reads the average and the number of ratings', () => {
    expect(topDishSummary({ averageRating: 4.5, totalRatings: 1 })).toBe('4.5 avg · 1 rating');
    expect(topDishSummary({ averageRating: 3, totalRatings: 3 })).toBe('3.0 avg · 3 ratings');
  });

  it('never says "undefined"', () => {
    expect(topDishSummary({})).toBe('No ratings yet');
  });
});

describe('onIstDay', () => {
  // The Laundry date picker filtered nothing: the API ignores ?date.
  it('matches a booking to the India calendar day it falls on', () => {
    // 19:00 UTC on 4 Dec is 00:30 on 5 Dec in India.
    expect(onIstDay('2026-12-04T19:00:00.000Z', '2026-12-05')).toBe(true);
    expect(onIstDay('2026-12-04T19:00:00.000Z', '2026-12-04')).toBe(false);
  });

  it('an unreadable date matches no day', () => {
    expect(onIstDay('soon', '2026-12-05')).toBe(false);
  });
});

describe('durationLabel', () => {
  // A patrol round or a parked guest: minutes past 60 read as hours.
  it('reads minutes, then hours and minutes', () => {
    expect(durationLabel(null)).toBe('—');
    expect(durationLabel(45)).toBe('45 min');
    expect(durationLabel(60)).toBe('1 h');
    expect(durationLabel(125)).toBe('2 h 5 min');
  });
});
