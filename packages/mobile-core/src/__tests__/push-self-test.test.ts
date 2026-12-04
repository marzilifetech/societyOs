/**
 * "Test my notifications": a real push through the server to every phone the
 * reader has registered, reported phone by phone in words they can act on.
 *
 * What would make these fail:
 *  - sending the test while notifications are off (nothing can show, so the
 *    reader is told "sent" and sees nothing — exactly the confusion this
 *    screen exists to end);
 *  - sending before registering (the server pushes to the token it holds; a
 *    rotated token makes the test fail for no reason the reader can fix);
 *  - a headline about "a phone" when it is THIS phone that failed;
 *  - a provider code shown raw, or classified into the wrong advice (telling
 *    someone to reinstall when Apple was merely busy);
 *  - "try again" after the server's 3-a-minute limit, which would fail again;
 *  - a throw escaping into the screen, or a double tap sending twice.
 */

import { createElement } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import {
  classifyPushFailure,
  runPushSelfTest,
  usePushSelfTest,
  type SelfTestDeps,
  type SelfTestDevice,
  type SelfTestResult,
} from '../push-self-test';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const THIS_TOKEN = 'android-token-of-this-phone-abc123';
const device = (tokenSuffix: string, ok: boolean, extra: Partial<SelfTestDevice> = {}) =>
  ({ tokenSuffix, provider: 'fcm', appType: 'resident', ok, ...extra }) as SelfTestDevice;

function deps(overrides: Partial<SelfTestDeps> = {}) {
  const calls: string[] = [];
  const d: SelfTestDeps = {
    getPermission: jest.fn(async () => {
      calls.push('getPermission');
      return { status: 'granted' as const, canAskAgain: true };
    }),
    requestPermission: jest.fn(async () => {
      calls.push('request');
      return true;
    }),
    register: jest.fn(async () => {
      calls.push('register');
    }),
    currentToken: jest.fn(async () => THIS_TOKEN),
    sendTest: jest.fn(async () => {
      calls.push('sendTest');
      return { devices: [device('abc123', true)] };
    }),
    log: jest.fn(),
    ...overrides,
  };
  return { d, calls };
}

describe('classifyPushFailure', () => {
  it.each([
    // The phone's registration is gone — the server has already removed it.
    ['apns:Unregistered', 'expired'],
    ['apns:BadDeviceToken(production,sandbox)', 'expired'],
    ['apns:DeviceTokenNotForTopic', 'expired'],
    ['fcm:registration-token-not-registered', 'expired'],
    ['fcm:invalid-registration-token', 'expired'],
    // Apple or Google did not answer this time.
    ['apns:TooManyRequests', 'service_busy'],
    ['apns:ServiceUnavailable', 'service_busy'],
    ['apns:status_503', 'service_busy'],
    ['apns:network:timeout', 'service_busy'],
    ['fcm:unavailable', 'service_busy'],
    ['fcm:internal-error', 'service_busy'],
    ['fcm:quota-exceeded', 'service_busy'],
    // Ours to fix, not the reader's.
    ['apns:not_configured', 'our_side'],
    ['fcm:not_configured', 'our_side'],
    ['apns:InvalidProviderToken', 'our_side'],
    ['apns:ExpiredProviderToken', 'our_side'],
    ['apns:PayloadTooLarge', 'our_side'],
    ['fcm:third-party-auth-error', 'our_side'],
    ['fcm:mismatched-credential', 'our_side'],
    // Anything else is admitted to be unknown, never guessed.
    ['fcm:something-new', 'unknown'],
    ['nonsense', 'unknown'],
    ['', 'unknown'],
    [undefined, 'unknown'],
  ])('%s → %s', (reason, kind) => {
    expect(classifyPushFailure(reason)).toBe(kind);
  });
});

describe('runPushSelfTest', () => {
  it('does not send while notifications are off and the OS will not ask again', async () => {
    const { d } = deps({
      getPermission: jest.fn(async () => ({ status: 'denied' as const, canAskAgain: false })),
    });
    await expect(runPushSelfTest(d)).resolves.toEqual({
      kind: 'permission_off',
      canAskAgain: false,
    });
    expect(d.requestPermission).not.toHaveBeenCalled();
    expect(d.register).not.toHaveBeenCalled();
    expect(d.sendTest).not.toHaveBeenCalled();
  });

  it('asks while the OS still can, and stops if the reader says no', async () => {
    const { d } = deps({
      getPermission: jest.fn(async () => ({ status: 'undetermined' as const, canAskAgain: true })),
      requestPermission: jest.fn(async () => false),
    });
    const result = await runPushSelfTest(d);
    expect(d.requestPermission).toHaveBeenCalledTimes(1);
    expect(result.kind).toBe('permission_off');
    expect(d.sendTest).not.toHaveBeenCalled();
  });

  it('asks, then registers, then sends — in that order', async () => {
    const calls: string[] = [];
    const { d } = deps({
      getPermission: jest.fn(async () => {
        calls.push('getPermission');
        return { status: 'undetermined' as const, canAskAgain: true };
      }),
      requestPermission: jest.fn(async () => {
        calls.push('request');
        return true;
      }),
      register: jest.fn(async () => {
        calls.push('register');
      }),
      sendTest: jest.fn(async () => {
        calls.push('sendTest');
        return { devices: [device('abc123', true)] };
      }),
    });
    const result = await runPushSelfTest(d);
    expect(calls).toEqual(['getPermission', 'request', 'register', 'sendTest']);
    expect(result.kind).toBe('sent');
  });

  it('registers before every test when permission is already on', async () => {
    const { d, calls } = deps();
    await runPushSelfTest(d);
    expect(calls).toEqual(['getPermission', 'register', 'sendTest']);
  });

  it('still sends the test when registration fails — the server may hold a working token', async () => {
    const { d } = deps({
      register: jest.fn(async () => {
        throw new Error('offline for a moment');
      }),
    });
    const result = await runPushSelfTest(d);
    expect(d.sendTest).toHaveBeenCalledTimes(1);
    expect(d.log).toHaveBeenCalled();
    expect(result.kind).toBe('sent');
  });

  it("reports this phone first and calls it this phone, matched on the token's last six", async () => {
    const { d } = deps({
      sendTest: jest.fn(async () => ({
        devices: [
          device('zzz999', true, { provider: 'apns', appType: 'resident' }),
          device('abc123', true),
        ],
      })),
    });
    const result = (await runPushSelfTest(d)) as Extract<SelfTestResult, { kind: 'sent' }>;
    expect(result.kind).toBe('sent');
    expect(result.phones.map((p) => [p.tokenSuffix, p.isThisPhone, p.platform])).toEqual([
      ['abc123', true, 'android'],
      ['zzz999', false, 'ios'],
    ]);
  });

  it('headlines a failure on this phone even when another phone got it', async () => {
    const { d } = deps({
      sendTest: jest.fn(async () => ({
        devices: [
          device('zzz999', true),
          device('abc123', false, { reason: 'fcm:registration-token-not-registered' }),
        ],
      })),
    });
    const result = (await runPushSelfTest(d)) as Extract<SelfTestResult, { kind: 'failed' }>;
    expect(result.kind).toBe('failed');
    expect(result.phones[0]).toMatchObject({
      isThisPhone: true,
      ok: false,
      failure: 'expired',
      code: 'fcm:registration-token-not-registered',
    });
  });

  it('says so when the server does not have this phone, though it has others', async () => {
    const { d } = deps({
      sendTest: jest.fn(async () => ({ devices: [device('zzz999', true)] })),
    });
    const result = await runPushSelfTest(d);
    expect(result.kind).toBe('this_phone_missing');
  });

  it('without a token of its own (a simulator), any phone that got it counts', async () => {
    const sent = deps({ currentToken: jest.fn(async () => null) });
    expect((await runPushSelfTest(sent.d)).kind).toBe('sent');

    const failed = deps({
      currentToken: jest.fn(async () => {
        throw new Error('no token on a simulator');
      }),
      sendTest: jest.fn(async () => ({
        devices: [device('zzz999', false, { reason: 'fcm:unavailable' })],
      })),
    });
    const result = (await runPushSelfTest(failed.d)) as Extract<SelfTestResult, { kind: 'failed' }>;
    expect(result.kind).toBe('failed');
    expect(result.phones[0]).toMatchObject({ isThisPhone: false, failure: 'service_busy' });
  });

  it('no phone on the server at all is its own answer', async () => {
    const { d } = deps({ sendTest: jest.fn(async () => ({ devices: [] })) });
    await expect(runPushSelfTest(d)).resolves.toEqual({ kind: 'no_phone' });
  });

  it("turns the server's 3-a-minute limit into 'wait', not 'try again'", async () => {
    const tooMany = Object.assign(new Error('Too Many Requests'), { status: 429 });
    const { d } = deps({
      sendTest: jest.fn(async () => {
        throw tooMany;
      }),
    });
    await expect(runPushSelfTest(d)).resolves.toEqual({ kind: 'too_many_tries' });
  });

  it('never throws: any other failure comes back as an outcome with its cause', async () => {
    const boom = new Error('Could not reach the server.');
    const sending = deps({
      sendTest: jest.fn(async () => {
        throw boom;
      }),
    });
    await expect(runPushSelfTest(sending.d)).resolves.toEqual({ kind: 'error', cause: boom });

    const permission = deps({
      getPermission: jest.fn(async () => {
        throw boom;
      }),
    });
    await expect(runPushSelfTest(permission.d)).resolves.toEqual({ kind: 'error', cause: boom });
  });
});

describe('usePushSelfTest', () => {
  type Hook = ReturnType<typeof usePushSelfTest>;

  function mount(d: SelfTestDeps) {
    const seen: { current: Hook | null } = { current: null };
    function Probe() {
      seen.current = usePushSelfTest(d);
      return null;
    }
    let root: ReactTestRenderer | undefined;
    act(() => {
      root = create(createElement(Probe));
    });
    return { seen, root: root! };
  }

  it('a double tap sends once, and the result lands in state', async () => {
    let release: (v: { devices: SelfTestDevice[] }) => void = () => undefined;
    const { d } = deps({
      sendTest: jest.fn(
        () =>
          new Promise<{ devices: SelfTestDevice[] }>((resolve) => {
            release = resolve;
          }),
      ),
    });
    const { seen } = mount(d);
    expect(seen.current!.running).toBe(false);

    let first: Promise<SelfTestResult> | undefined;
    let second: Promise<SelfTestResult> | undefined;
    await act(async () => {
      first = seen.current!.run();
      second = seen.current!.run();
      await Promise.resolve();
    });
    expect(seen.current!.running).toBe(true);

    await act(async () => {
      // Let the queued permission/register steps reach sendTest, then answer it.
      for (let i = 0; i < 5 && (d.sendTest as jest.Mock).mock.calls.length === 0; i += 1) {
        await Promise.resolve();
      }
      release({ devices: [device('abc123', true)] });
      await first;
      await second;
    });

    expect(d.sendTest).toHaveBeenCalledTimes(1);
    expect(seen.current!.running).toBe(false);
    expect(seen.current!.result?.kind).toBe('sent');
  });
});
