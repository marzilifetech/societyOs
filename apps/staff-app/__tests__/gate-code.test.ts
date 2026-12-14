/**
 * The code printed under a resident's gate pass, as a guard types it.
 *
 * What would make these fail: a space, dash or lower-case letter from the
 * guard's keyboard reaching the server and missing an exact-match lookup;
 * a half-typed or mistyped code being sent at all.
 */
import { GATE_CODE_LENGTH, isGateCode, normaliseGateCode } from '../src/lib/gate-code';

describe('normaliseGateCode', () => {
  it.each([
    ['ab12 cd34', 'AB12CD34'],
    ['AB12-CD34', 'AB12CD34'],
    [' ab12cd34 ', 'AB12CD34'],
    ['ab 12 cd 34', 'AB12CD34'],
  ])('%p → %p', (typed, sent) => {
    expect(normaliseGateCode(typed)).toBe(sent);
  });

  it('never grows past the code length, so a stray extra key cannot hide the code', () => {
    expect(normaliseGateCode('AB12CD345')).toBe('AB12CD34');
  });
});

describe('isGateCode', () => {
  it('is eight characters long', () => {
    expect(GATE_CODE_LENGTH).toBe(8);
  });

  it.each(['AB12CD34', '00000000', 'FFFFFFFF'])('accepts %p', (code) => {
    expect(isGateCode(code)).toBe(true);
  });

  it.each(['', 'AB12CD3', 'AB12CD345', 'ZZ12CD34', 'ab12cd34', 'AB12 CD3'])(
    'rejects %p',
    (code) => {
      expect(isGateCode(code)).toBe(false);
    },
  );
});
