/**
 * Pure mappers used by screens to read the backend's real field names and
 * enums (attendance rows, concierge statuses, visitor decisions, bill
 * breakdowns).
 */
import { attendanceByDate, todayAttendance } from '../src/utils/attendance';
import { billBreakdownRows } from '../src/utils/bill';
import {
  conciergeStatus,
  conciergeStatusTone,
  conciergeStepIndex,
  conciergeTypeLabel,
  findHelpCategory,
  isConciergeActive,
} from '../src/utils/concierge';
import { domesticHelpRoleLabel, residentTypeLabel, vehicleTypeLabel } from '../src/utils/labels';
import {
  canDecideVisitor,
  decisionMessage,
  deliveryPartnerLabel,
  isGatePassUsable,
  visitorSettledMessage,
  visitorStatusDisplay,
} from '../src/utils/visitor';

describe('attendanceByDate', () => {
  it('maps @db.Date rows to a YYYY-MM-DD → status map', () => {
    expect(
      attendanceByDate([
        { date: '2026-10-11T00:00:00.000Z', status: 'PRESENT' },
        { date: '2026-10-10T00:00:00.000Z', status: 'HALF_DAY' },
        { date: '2026-10-09T00:00:00.000Z', status: 'bogus' },
      ]),
    ).toEqual({ '2026-10-11': 'PRESENT', '2026-10-10': 'HALF_DAY' });
  });

  it('is empty (not a crash) for missing data', () => {
    expect(attendanceByDate(undefined)).toEqual({});
    expect(attendanceByDate(null)).toEqual({});
  });

  it("finds today's status, or null", () => {
    const rows = [{ date: '2026-10-11T00:00:00.000Z', status: 'ABSENT' }];
    expect(todayAttendance(rows, '2026-10-11')).toBe('ABSENT');
    expect(todayAttendance(rows, '2026-10-12')).toBeNull();
    expect(todayAttendance(undefined, '2026-10-11')).toBeNull();
  });
});

describe('concierge status', () => {
  it.each(['PENDING', 'ASSIGNED', 'ACCEPTED', 'IN_PROGRESS'])('%s is active', (s) => {
    expect(isConciergeActive(s)).toBe(true);
  });

  it.each(['COMPLETED', 'CANCELLED'])('%s is not active', (s) => {
    expect(isConciergeActive(s)).toBe(false);
  });

  it('maps the stepper', () => {
    expect(conciergeStepIndex('PENDING')).toBe(0);
    expect(conciergeStepIndex('ASSIGNED')).toBe(1);
    expect(conciergeStepIndex('ACCEPTED')).toBe(1);
    expect(conciergeStepIndex('IN_PROGRESS')).toBe(2);
    expect(conciergeStepIndex('COMPLETED')).toBe(3);
  });

  it('labels statuses and types', () => {
    expect(conciergeStatus('PENDING')).toEqual({ tone: 'pending', label: 'Requested' });
    expect(conciergeStatus('ACCEPTED').tone).toBe('active');
    expect(conciergeStatus('CANCELLED').tone).toBe('cancelled');
    expect(conciergeTypeLabel('COURIER')).toBe('Package Pickup');
    expect(conciergeTypeLabel(undefined)).toBe('Request');
  });

  it('gives each status a design-system tone, so the chip is never a raw colour', () => {
    expect(conciergeStatusTone('PENDING')).toBe('info');
    expect(conciergeStatusTone('ASSIGNED')).toBe('progress');
    expect(conciergeStatusTone('IN_PROGRESS')).toBe('progress');
    expect(conciergeStatusTone('COMPLETED')).toBe('success');
    expect(conciergeStatusTone('CANCELLED')).toBe('neutral');
    expect(conciergeStatusTone('SOMETHING_NEW')).toBe('neutral');
  });

  it('finds a help category by its wire value, or by the label older links passed', () => {
    expect(findHelpCategory('COURIER')?.label).toBe('Package Pickup');
    expect(findHelpCategory('Package Pickup')?.value).toBe('COURIER');
    expect(findHelpCategory('heavy lifting')?.value).toBe('HEAVY_LIFTING');
    expect(findHelpCategory('NOT_A_THING')).toBeUndefined();
    expect(findHelpCategory(undefined)).toBeUndefined();
  });
});

describe('visitor decisions', () => {
  it('offers a decision only while pending and not yet at/through the gate', () => {
    expect(canDecideVisitor({ status: 'EXPECTED', approvalStatus: 'PENDING' })).toBe(true);
    expect(canDecideVisitor({ status: 'CHECKED_IN', approvalStatus: 'PENDING' })).toBe(false);
    expect(canDecideVisitor({ status: 'EXPECTED', approvalStatus: 'APPROVED' })).toBe(false);
    expect(canDecideVisitor({ status: 'EXPECTED', approvalStatus: 'REJECTED' })).toBe(false);
  });

  it('reports the applied decision, not the button pressed', () => {
    expect(decisionMessage('APPROVED', true).title).toBe('Entry approved');
    expect(decisionMessage('LEFT_AT_SECURITY', true).title).toBe('Left at security');
    expect(decisionMessage('REJECTED', true).title).toBe('Entry denied');
  });

  it('says when an earlier decision already won', () => {
    const m = decisionMessage('APPROVED', false);
    expect(m.title).toBe('Already decided');
    expect(m.body).toContain('approved');
  });

  it('describes a visitor that can no longer be decided on', () => {
    expect(visitorSettledMessage({ status: 'CHECKED_IN', approvalStatus: 'PENDING' }).title).toBe(
      'Already inside',
    );
    expect(visitorSettledMessage({ status: 'EXPECTED', approvalStatus: 'APPROVED' }).title).toBe(
      'Entry approved',
    );
  });

  it('shows a gate pass only while it can still be used', () => {
    const now = Date.UTC(2026, 9, 11, 12);
    expect(isGatePassUsable({ status: 'EXPECTED', approvalStatus: 'APPROVED' }, now)).toBe(true);
    expect(isGatePassUsable({ status: 'EXPECTED', approvalStatus: 'REJECTED' }, now)).toBe(false);
    expect(isGatePassUsable({ status: 'EXPIRED' }, now)).toBe(false);
    expect(
      isGatePassUsable({ status: 'EXPECTED', validUntil: '2026-10-11T11:00:00.000Z' }, now),
    ).toBe(false);
    expect(
      isGatePassUsable({ status: 'EXPECTED', validUntil: '2026-10-11T13:00:00.000Z' }, now),
    ).toBe(true);
  });
});

describe('billBreakdownRows', () => {
  it('renders only known numeric fields, each formatted for what it is', () => {
    const rows = billBreakdownRows({
      base: '2500.5',
      rateMode: 'PER_SQFT',
      areaSqft: 1200,
      ratePerSqft: 2.08,
      travelPauseCredit: 300,
      pausedDays: 4,
      somethingElse: 99,
    });
    expect(rows.map((r) => r.key)).toEqual([
      'base',
      'areaSqft',
      'ratePerSqft',
      'travelPauseCredit',
      'pausedDays',
    ]);
    expect(rows.find((r) => r.key === 'base')!.value).toBe('₹2,500.5');
    expect(rows.find((r) => r.key === 'areaSqft')!.value).toBe('1,200 sq ft');
    expect(rows.every((r) => !r.value.includes('NaN'))).toBe(true);
  });

  it('is empty for missing or malformed breakdowns', () => {
    expect(billBreakdownRows(undefined)).toEqual([]);
    expect(billBreakdownRows('x')).toEqual([]);
    expect(billBreakdownRows([1, 2])).toEqual([]);
    expect(billBreakdownRows({ base: 'abc' })).toEqual([]);
  });
});

describe('complaintCategoryLabel', () => {
  const { complaintCategoryLabel } = require('../src/utils/complaint');
  it('turns enum values into readable labels', () => {
    expect(complaintCategoryLabel('NOISE')).toBe('Noise');
    expect(complaintCategoryLabel('NEIGHBOR')).toBe('Neighbour');
    expect(complaintCategoryLabel('COMMON_AREA')).toBe('Common Area');
    expect(complaintCategoryLabel(undefined)).toBeNull();
  });
});

describe('complaint status', () => {
  const {
    complaintStatus,
    complaintStepIndex,
    findComplaintCategory,
    isComplaintActive,
  } = require('../src/utils/complaint');

  it('says each status the backend can send in words, with a tone', () => {
    // The backend's ComplaintStatus is OPEN, UNDER_REVIEW, RESOLVED, CLOSED,
    // REJECTED. The old screens also drew "Assigned" and "In Progress",
    // steps no complaint could ever reach.
    expect(complaintStatus('OPEN')).toEqual({ label: 'Raised', tone: 'info' });
    expect(complaintStatus('UNDER_REVIEW')).toEqual({ label: 'Being reviewed', tone: 'progress' });
    expect(complaintStatus('RESOLVED')).toEqual({ label: 'Resolved', tone: 'success' });
    expect(complaintStatus('CLOSED')).toEqual({ label: 'Resolved', tone: 'success' });
    // The society turned it down; the resident cancelled nothing.
    expect(complaintStatus('REJECTED')).toEqual({ label: 'Rejected', tone: 'neutral' });
    expect(complaintStatus('SOMETHING_NEW')).toEqual({ label: 'Something new', tone: 'neutral' });
  });

  it('only open complaints are active', () => {
    expect(isComplaintActive('OPEN')).toBe(true);
    expect(isComplaintActive('under_review')).toBe(true);
    expect(isComplaintActive('RESOLVED')).toBe(false);
    expect(isComplaintActive('CLOSED')).toBe(false);
    expect(isComplaintActive('REJECTED')).toBe(false);
  });

  it('places a complaint on the three steps it can be on', () => {
    expect(complaintStepIndex('OPEN')).toBe(0);
    expect(complaintStepIndex('UNDER_REVIEW')).toBe(1);
    expect(complaintStepIndex('RESOLVED')).toBe(2);
    expect(complaintStepIndex('CLOSED')).toBe(2);
  });

  it('finds a category by its wire value or by the label older links carried', () => {
    expect(findComplaintCategory('NEIGHBOR')?.label).toBe('Neighbour');
    expect(findComplaintCategory('Neighbour')?.value).toBe('NEIGHBOR');
    expect(findComplaintCategory('noise')?.value).toBe('NOISE');
    expect(findComplaintCategory('NOPE')).toBeUndefined();
    expect(findComplaintCategory(undefined)).toBeUndefined();
  });
});

describe('visitorStatusDisplay', () => {
  // The list read "Expected" for every pass still EXPECTED — including ones the
  // household rejected, deliveries left at security, and passes that ran out.
  const NOW = Date.parse('2026-12-04T10:00:00.000Z');
  const label = (v: Record<string, unknown>) => visitorStatusDisplay(v, NOW).label;

  it('a pass the household rejected, or a delivery left at security, says so', () => {
    expect(label({ status: 'EXPECTED', approvalStatus: 'REJECTED' })).toBe('Rejected');
    expect(label({ status: 'EXPECTED', approvalStatus: 'LEFT_AT_SECURITY' })).toBe(
      'Left at security',
    );
  });

  it('a pass whose time has run out is expired; a live one is expected', () => {
    const past = '2026-12-04T09:00:00.000Z';
    const future = '2026-12-04T12:00:00.000Z';
    expect(label({ status: 'EXPECTED', approvalStatus: 'APPROVED', validUntil: past })).toBe(
      'Expired',
    );
    expect(label({ status: 'EXPECTED', approvalStatus: 'APPROVED', validUntil: future })).toBe(
      'Expected',
    );
  });

  it('once the visitor is in or out, that is what it says', () => {
    expect(label({ status: 'CHECKED_IN', approvalStatus: 'LEFT_AT_SECURITY' })).toBe('Checked in');
    expect(label({ status: 'CHECKED_OUT', approvalStatus: 'REJECTED' })).toBe('Checked out');
  });

  it('carries a tone, and an unknown status in words', () => {
    expect(visitorStatusDisplay({ status: 'EXPECTED', approvalStatus: 'REJECTED' }, NOW).tone).toBe(
      'cancelled',
    );
    expect(label({ status: 'SOMETHING_NEW' })).toBe('Something new');
  });
});

describe('deliveryPartnerLabel', () => {
  // A free-text partner is stored "Other: <text>"; residents read "Porter".
  it('drops the internal "Other: " prefix, and leaves known partners alone', () => {
    expect(deliveryPartnerLabel('Other: Porter')).toBe('Porter');
    expect(deliveryPartnerLabel('Amazon')).toBe('Amazon');
    expect(deliveryPartnerLabel(null)).toBeUndefined();
    expect(deliveryPartnerLabel('Other: ')).toBeUndefined();
  });
});

describe('labels for codes the screens printed', () => {
  it('resident type', () => {
    expect(residentTypeLabel('OWNER')).toBe('Owner');
    expect(residentTypeLabel('TENANT')).toBe('Tenant');
    expect(residentTypeLabel(undefined)).toBe('');
  });

  it('domestic help role', () => {
    expect(domesticHelpRoleLabel('COOK')).toBe('Cook');
    expect(domesticHelpRoleLabel('OTHER')).toBe('Other');
  });

  it('vehicle type — "SUV", not "Suv"', () => {
    expect(vehicleTypeLabel('TWO_WHEELER')).toBe('Two Wheeler');
    expect(vehicleTypeLabel('SUV')).toBe('SUV');
    expect(vehicleTypeLabel('CAR')).toBe('Car');
  });
});

describe('service request status', () => {
  const {
    findServiceCategory,
    isServiceActive,
    serviceProviderName,
    serviceStatus,
    serviceStepIndex,
  } = require('../src/utils/service-request');

  it('says each status in words, with a tone', () => {
    expect(serviceStatus('PENDING')).toEqual({ label: 'Requested', tone: 'info' });
    expect(serviceStatus('ASSIGNED')).toEqual({ label: 'Assigned', tone: 'progress' });
    expect(serviceStatus('IN_PROGRESS')).toEqual({ label: 'In progress', tone: 'progress' });
    expect(serviceStatus('COMPLETED')).toEqual({ label: 'Completed', tone: 'success' });
    // CLOSED is the resident having confirmed the work.
    expect(serviceStatus('CLOSED')).toEqual({ label: 'Completed', tone: 'success' });
    expect(serviceStatus('REJECTED')).toEqual({ label: 'Rejected', tone: 'neutral' });
    expect(serviceStatus('CANCELLED')).toEqual({ label: 'Cancelled', tone: 'neutral' });
    expect(serviceStatus('ON_HOLD')).toEqual({ label: 'On hold', tone: 'neutral' });
  });

  it('only requests not yet finished are active', () => {
    expect(['PENDING', 'ASSIGNED', 'IN_PROGRESS'].every(isServiceActive)).toBe(true);
    expect(['COMPLETED', 'CLOSED', 'REJECTED', 'CANCELLED'].some(isServiceActive)).toBe(false);
  });

  it('places a request on its four steps', () => {
    expect(serviceStepIndex('PENDING')).toBe(0);
    expect(serviceStepIndex('ASSIGNED')).toBe(1);
    expect(serviceStepIndex('IN_PROGRESS')).toBe(2);
    expect(serviceStepIndex('COMPLETED')).toBe(3);
    expect(serviceStepIndex('CLOSED')).toBe(3);
  });

  it('finds a category whichever case a link carries it in', () => {
    expect(findServiceCategory('Plumber')?.value).toBe('Plumber');
    expect(findServiceCategory('appliance repair')?.value).toBe('Appliance Repair');
    expect(findServiceCategory('Gardener')).toBeUndefined();
  });

  it('names the provider from whichever shape the backend sent', () => {
    expect(serviceProviderName({ assignedTo: { user: { name: 'Ravi' } } })).toBe('Ravi');
    expect(serviceProviderName({ assignedTo: { name: 'Anil' } })).toBe('Anil');
    expect(serviceProviderName({ assignedTo: null })).toBeNull();
  });
});
