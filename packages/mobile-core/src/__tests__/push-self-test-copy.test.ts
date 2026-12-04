/**
 * The words of "Test my notifications" (UX-50PLUS.md: plain language, say what
 * to do next, never colour alone).
 *
 * What would make these fail:
 *  - an outcome with no words, or the wrong tone (a failure shown in green);
 *  - after a "no" the OS will not ask again, so a "Turn on" button that
 *    re-asks does nothing — it must open settings instead;
 *  - the headline of a failure being generic when this phone's own advice is
 *    known;
 *  - a provider code ("fcm:unavailable") leaking into the sentences — it
 *    belongs in the small code line for support;
 *  - telling someone Apple was busy when their phone is an Android.
 */

import { describeSelfTest, type SelfTestCopyOptions } from '../push-self-test-copy';
import type { SelfTestPhone, SelfTestResult } from '../push-self-test';

function options(overrides: Partial<SelfTestCopyOptions> = {}): SelfTestCopyOptions {
  return {
    running: false,
    app: 'resident',
    onTurnOn: jest.fn(),
    onOpenSettings: jest.fn(),
    ...overrides,
  };
}

const thisPhone = (over: Partial<SelfTestPhone> = {}): SelfTestPhone => ({
  tokenSuffix: 'abc123',
  isThisPhone: true,
  platform: 'android',
  appType: 'resident',
  ok: true,
  ...over,
});

const CODE_IN_PROSE = /\b(fcm|apns):/;

describe('describeSelfTest — the outcome', () => {
  const cases: Array<[string, SelfTestResult, string]> = [
    ['sent', { kind: 'sent', phones: [thisPhone()] }, 'success'],
    [
      'failed',
      {
        kind: 'failed',
        phones: [
          thisPhone({ ok: false, failure: 'expired', code: 'fcm:invalid-registration-token' }),
        ],
      },
      'danger',
    ],
    ['this_phone_missing', { kind: 'this_phone_missing', phones: [] }, 'warning'],
    ['no_phone', { kind: 'no_phone' }, 'warning'],
    ['permission_off', { kind: 'permission_off', canAskAgain: true }, 'warning'],
    ['too_many_tries', { kind: 'too_many_tries' }, 'info'],
    ['error', { kind: 'error', cause: new Error('x') }, 'danger'],
  ];

  it.each(cases)(
    '%s has words, the right tone, and no provider code in them',
    (_, result, tone) => {
      const { outcome } = describeSelfTest(result, options());
      expect(outcome).not.toBeNull();
      expect(outcome!.tone).toBe(tone);
      expect(outcome!.title.length).toBeGreaterThan(0);
      expect(`${outcome!.title} ${outcome!.body ?? ''}`).not.toMatch(CODE_IN_PROSE);
    },
  );

  it('nothing to report before the first run', () => {
    expect(describeSelfTest(null, options())).toEqual({
      runLabel: 'Send a test notification',
      outcome: null,
      phones: [],
    });
  });

  it('the button says what it will do next', () => {
    const sent: SelfTestResult = { kind: 'sent', phones: [thisPhone()] };
    expect(describeSelfTest(sent, options()).runLabel).toBe('Send another test');
    expect(describeSelfTest(sent, options({ running: true })).runLabel).toBe('Sending a test');
  });

  it('notifications off: "Turn on" while the OS can still ask, settings once it cannot', () => {
    const turnOn = options();
    const ask = describeSelfTest({ kind: 'permission_off', canAskAgain: true }, turnOn).outcome!;
    expect(ask.action!.label).toBe('Turn on notifications');
    ask.action!.onPress();
    expect(turnOn.onTurnOn).toHaveBeenCalledTimes(1);
    expect(turnOn.onOpenSettings).not.toHaveBeenCalled();

    const settings = options();
    const open = describeSelfTest(
      { kind: 'permission_off', canAskAgain: false },
      settings,
    ).outcome!;
    expect(open.action!.label).toBe('Open notification settings');
    open.action!.onPress();
    expect(settings.onOpenSettings).toHaveBeenCalledTimes(1);
    expect(settings.onTurnOn).not.toHaveBeenCalled();
  });

  it("a failure's headline carries this phone's own advice", () => {
    const { outcome } = describeSelfTest(
      {
        kind: 'failed',
        phones: [thisPhone({ ok: false, failure: 'service_busy', code: 'fcm:unavailable' })],
      },
      options(),
    );
    expect(outcome!.title).toBe('Not sent to this phone');
    expect(outcome!.body).toMatch(/Google/);
    expect(outcome!.body).toMatch(/try again in a minute/i);
  });

  it('a success on a phone that could not identify itself does not claim "this phone"', () => {
    const { outcome } = describeSelfTest(
      { kind: 'sent', phones: [thisPhone({ isThisPhone: false })] },
      options(),
    );
    expect(outcome!.title).not.toMatch(/this phone/i);
  });
});

describe('describeSelfTest — each phone', () => {
  it('names phones the way a reader would, and says which app when it is the other one', () => {
    const { phones } = describeSelfTest(
      {
        kind: 'sent',
        phones: [
          thisPhone(),
          thisPhone({ tokenSuffix: 'ios001', isThisPhone: false, platform: 'ios' }),
          thisPhone({ tokenSuffix: 'and002', isThisPhone: false, appType: 'staff' }),
          thisPhone({ tokenSuffix: 'old003', isThisPhone: false, appType: null }),
        ],
      },
      options(),
    );
    expect(phones.map((p) => p.label)).toEqual([
      'This phone',
      'Your iPhone',
      'Your Android phone · Staff app',
      'Your Android phone',
    ]);
    expect(phones.map((p) => p.key)).toEqual(['abc123', 'ios001', 'and002', 'old003']);
  });

  it('a phone that got it: "Sent", success, no advice, no code', () => {
    const [phone] = describeSelfTest({ kind: 'sent', phones: [thisPhone()] }, options()).phones;
    expect(phone).toEqual({
      key: 'abc123',
      label: 'This phone',
      status: 'Sent',
      tone: 'success',
    });
  });

  it.each([
    ['expired', 'android', /registration had expired/],
    ['service_busy', 'ios', /Apple/],
    ['service_busy', 'android', /Google/],
    ['our_side', 'android', /our side, not with your phone/],
    ['unknown', 'android', /could not be delivered/],
  ] as const)('%s on %s: says what to do, keeps the code apart', (failure, platform, advice) => {
    const [phone] = describeSelfTest(
      {
        kind: 'failed',
        phones: [thisPhone({ ok: false, platform, failure, code: `${platform}:SomeCode` })],
      },
      options(),
    ).phones;
    expect(phone.status).toBe('Not sent');
    expect(phone.tone).toBe('danger');
    expect(phone.advice).toMatch(advice);
    expect(phone.advice).not.toMatch(CODE_IN_PROSE);
    expect(phone.code).toBe(`${platform}:SomeCode`);
  });

  it('asks to quote a code only when there is one', () => {
    const withCode = describeSelfTest(
      {
        kind: 'failed',
        phones: [thisPhone({ ok: false, failure: 'unknown', code: 'fcm:something-new' })],
      },
      options(),
    ).phones[0];
    expect(withCode.advice).toMatch(/code below/);

    const without = describeSelfTest(
      { kind: 'failed', phones: [thisPhone({ ok: false, failure: 'unknown' })] },
      options(),
    ).phones[0];
    expect(without.advice).not.toMatch(/code/);
    expect(without.code).toBeUndefined();
  });

  it('another phone with an expired registration: open the app on THAT phone', () => {
    const [, other] = describeSelfTest(
      {
        kind: 'sent',
        phones: [
          thisPhone(),
          thisPhone({ tokenSuffix: 'zzz999', isThisPhone: false, ok: false, failure: 'expired' }),
        ],
      },
      options(),
    ).phones;
    expect(other.advice).toMatch(/^That phone/);
  });
});
