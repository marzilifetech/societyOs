/**
 * The invite form's rules, kept out of the screen so they can be pinned here.
 *
 * What would make these fail: the request carrying stray spaces or empty
 * strings, a repeating pass sent with no days or its days out of week order,
 * a typo'd phone number reaching the guard's call list, or the preset chips
 * lighting up for a set of days they do not describe.
 */
import { inviteError, invitePayload, phoneError, presetFor } from '../src/utils/visitor';

const blank = { name: '', phone: '', purpose: '', vehicleNo: '' };
const once = { isRecurring: false, days: [], until: '' };

describe('invitePayload', () => {
  it('trims every field and leaves out the ones not filled in', () => {
    expect(
      invitePayload({ ...blank, name: '  Rajan Mehta ', phone: ' 98765 43210 ' }, once),
    ).toEqual({ name: 'Rajan Mehta', phone: '98765 43210' });
  });

  it('sends a repeating pass with its days in week order and its end date', () => {
    expect(
      invitePayload(
        { ...blank, name: 'Sunita', purpose: 'Cook' },
        { isRecurring: true, days: ['Sat', 'Mon', 'Wed'], until: '2027-01-31' },
      ),
    ).toEqual({
      name: 'Sunita',
      purpose: 'Cook',
      isRecurring: true,
      recurringDays: ['Mon', 'Wed', 'Sat'],
      recurringUntil: '2027-01-31',
    });
  });

  it('leaves the end date out when none was picked, so the server default applies', () => {
    const body = invitePayload(
      { ...blank, name: 'Sunita' },
      { isRecurring: true, days: ['Mon'], until: '' },
    );
    expect(body).not.toHaveProperty('recurringUntil');
  });

  it('ignores chosen days once the pass is switched back to one visit', () => {
    const body = invitePayload(
      { ...blank, name: 'Sunita' },
      { isRecurring: false, days: ['Mon'], until: '2027-01-31' },
    );
    expect(body).toEqual({ name: 'Sunita' });
  });
});

describe('phoneError', () => {
  it.each(['', '9876543210', '+91 98765 43210', '098765 43210', '022 2345 6789'])(
    'accepts %p',
    (phone) => expect(phoneError(phone)).toBeNull(),
  );

  it.each(['98765', '12345678901234', 'call me'])('refuses %p', (phone) =>
    expect(phoneError(phone)).toBe('Enter a 10-digit mobile number.'),
  );
});

describe('inviteError', () => {
  it('asks for a name first', () => {
    expect(inviteError({ ...blank, name: '   ' }, once)).toBe('Add your visitor’s name.');
  });

  it('asks for at least one day on a repeating pass', () => {
    expect(
      inviteError({ ...blank, name: 'Sunita' }, { isRecurring: true, days: [], until: '' }),
    ).toBe('Choose the days they come.');
  });

  it('refuses a mistyped phone number', () => {
    expect(inviteError({ ...blank, name: 'Sunita', phone: '98765' }, once)).toBe(
      'Enter a 10-digit mobile number.',
    );
  });

  it('is null when the pass can be made', () => {
    expect(inviteError({ ...blank, name: 'Sunita' }, once)).toBeNull();
  });
});

describe('presetFor', () => {
  it('names the preset that matches the chosen days, in any order', () => {
    expect(presetFor(['Sun', 'Sat'])).toBe('Weekends');
    expect(presetFor(['Fri', 'Thu', 'Wed', 'Tue', 'Mon'])).toBe('Mon–Fri');
  });

  it('names none for a custom set', () => {
    expect(presetFor(['Mon', 'Sat'])).toBeNull();
    expect(presetFor([])).toBeNull();
  });
});
