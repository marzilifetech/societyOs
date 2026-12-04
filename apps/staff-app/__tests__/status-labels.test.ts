/**
 * What a guard reads after scanning a gate pass. GET /visitors/qr/:token
 * returns the raw row, and the screen printed its codes: "Visit status
 * EXPECTED", "Approval LEFT_AT_SECURITY".
 *
 * What would make these fail: a code shown as-is; an unknown status shown as
 * "Awaiting" or "Approved" (it would claim something the guard cannot rely
 * on) instead of in words.
 */
import { approvalLabel, visitStatusLabel } from '../src/lib/status-theme';

describe('visitStatusLabel', () => {
  it('reads the visit in words', () => {
    expect(visitStatusLabel('EXPECTED')).toBe('Expected');
    expect(visitStatusLabel('CHECKED_IN')).toBe('Inside');
    expect(visitStatusLabel('CHECKED_OUT')).toBe('Left');
    expect(visitStatusLabel('DENIED')).toBe('Denied');
    expect(visitStatusLabel('EXPIRED')).toBe('Expired');
  });

  it('a status it does not know is still words, never a code or a claim', () => {
    expect(visitStatusLabel('SOMETHING_NEW')).toBe('Something new');
  });
});

describe('approvalLabel', () => {
  it('reads the approval in words', () => {
    expect(approvalLabel('APPROVED')).toBe('Approved');
    expect(approvalLabel('PENDING')).toBe('Awaiting');
    expect(approvalLabel('LEFT_AT_SECURITY')).toBe('At security');
    expect(approvalLabel('REJECTED')).toBe('Rejected');
  });

  it('an unknown approval is words, not "Awaiting"', () => {
    expect(approvalLabel('AUTO_APPROVED')).toBe('Auto approved');
  });
});
