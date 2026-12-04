/**
 * Notification onboarding: ask the OS once it makes sense, register the device
 * whenever permission is there, and never break app start.
 *
 * What would make these fail:
 *  - asking again after the reader said no (Android 13+ shows nothing — the
 *    app looks like it did something and did not);
 *  - NOT asking when the OS still says "undetermined" because an app-side
 *    "already asked" flag was set by a dialog that never appeared;
 *  - registering before channels exist (Android files the first push under a
 *    fallback channel);
 *  - a throw escaping into the app.
 */

import { createElement } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import {
  onboardNotifications,
  useNotificationOnboarding,
  type OnboardingDeps,
  type PermissionState,
} from '../notification-onboarding';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function deps(permission: PermissionState, overrides: Partial<OnboardingDeps> = {}) {
  const calls: string[] = [];
  const d: OnboardingDeps = {
    prepare: jest.fn(async () => {
      calls.push('prepare');
    }),
    getPermission: jest.fn(async () => {
      calls.push('getPermission');
      return permission;
    }),
    requestPermission: jest.fn(async () => {
      calls.push('request');
      return true;
    }),
    register: jest.fn(async () => {
      calls.push('register');
    }),
    log: jest.fn(),
    ...overrides,
  };
  return { d, calls };
}

describe('onboardNotifications', () => {
  it('creates channels and categories before anything else', async () => {
    const { d, calls } = deps({ status: 'granted' });
    await onboardNotifications(d, { mayPrompt: true });
    expect(calls[0]).toBe('prepare');
  });

  it('registers straight away when permission is already granted — tokens rotate', async () => {
    const { d } = deps({ status: 'granted' });
    await expect(onboardNotifications(d, { mayPrompt: true })).resolves.toBe('registered');
    expect(d.register).toHaveBeenCalledTimes(1);
    expect(d.requestPermission).not.toHaveBeenCalled();
  });

  it('asks when the OS has never asked, then registers', async () => {
    const { d, calls } = deps({ status: 'undetermined', canAskAgain: true });
    await expect(onboardNotifications(d, { mayPrompt: true })).resolves.toBe('registered');
    expect(calls).toEqual(['prepare', 'getPermission', 'request', 'register']);
  });

  it('asks again while the OS still says undetermined — a dialog that never showed is not a "no"', async () => {
    const { d } = deps({ status: 'undetermined' });
    await onboardNotifications(d, { mayPrompt: true });
    await onboardNotifications(d, { mayPrompt: true });
    expect(d.requestPermission).toHaveBeenCalledTimes(2);
  });

  it('never asks after the reader said no', async () => {
    const { d } = deps({ status: 'denied', canAskAgain: true });
    await expect(onboardNotifications(d, { mayPrompt: true })).resolves.toBe('denied');
    expect(d.requestPermission).not.toHaveBeenCalled();
    expect(d.register).not.toHaveBeenCalled();
  });

  it('never asks when the OS will not show its dialog', async () => {
    const { d } = deps({ status: 'undetermined', canAskAgain: false });
    await expect(onboardNotifications(d, { mayPrompt: true })).resolves.toBe('denied');
    expect(d.requestPermission).not.toHaveBeenCalled();
  });

  it('does not register when the reader declines the dialog', async () => {
    const { d } = deps(
      { status: 'undetermined' },
      { requestPermission: jest.fn(async () => false) },
    );
    await expect(onboardNotifications(d, { mayPrompt: true })).resolves.toBe('prompt_declined');
    expect(d.register).not.toHaveBeenCalled();
  });

  it('only registers, never prompts, on a foreground check', async () => {
    const undetermined = deps({ status: 'undetermined' });
    await expect(onboardNotifications(undetermined.d, { mayPrompt: false })).resolves.toBe(
      'not_asked',
    );
    expect(undetermined.d.requestPermission).not.toHaveBeenCalled();

    // Allowed later from the OS settings: picked up on the next foreground.
    const granted = deps({ status: 'granted' });
    await expect(onboardNotifications(granted.d, { mayPrompt: false })).resolves.toBe('registered');
  });

  it('runs the follow-up (staff: battery exemption) only after a sign-in run that ends granted', async () => {
    const afterGranted = jest.fn(async () => undefined);
    const { d } = deps({ status: 'granted' }, { afterGranted });
    await onboardNotifications(d, { mayPrompt: false });
    expect(afterGranted).not.toHaveBeenCalled();
    await onboardNotifications(d, { mayPrompt: true });
    expect(afterGranted).toHaveBeenCalledTimes(1);
  });

  it('carries on when channel setup fails — they also exist natively', async () => {
    const { d } = deps(
      { status: 'granted' },
      {
        prepare: jest.fn(async () => {
          throw new Error('no channels');
        }),
      },
    );
    await expect(onboardNotifications(d, { mayPrompt: true })).resolves.toBe('registered');
    expect(d.log).toHaveBeenCalledWith('prepare failed', expect.any(Error));
  });

  it('never throws: a failure is reported and logged', async () => {
    const { d } = deps(
      { status: 'granted' },
      {
        register: jest.fn(async () => {
          throw new Error('offline');
        }),
      },
    );
    await expect(onboardNotifications(d, { mayPrompt: true })).resolves.toBe('failed');
    expect(d.log).toHaveBeenCalledWith('onboarding failed', expect.any(Error));
  });

  it('stops when the session ends mid-way (sign-out during the dialog)', async () => {
    let live = true;
    const { d } = deps(
      { status: 'undetermined' },
      {
        requestPermission: jest.fn(async () => {
          live = false;
          return true;
        }),
      },
    );
    await expect(
      onboardNotifications(d, { mayPrompt: true, isCancelled: () => !live }),
    ).resolves.toBe('cancelled');
    expect(d.register).not.toHaveBeenCalled();
  });
});

describe('useNotificationOnboarding', () => {
  function Probe(props: { sessionKey: string | null; deps: OnboardingDeps }) {
    useNotificationOnboarding(props.sessionKey, props.deps);
    return null;
  }

  async function mount(sessionKey: string | null, d: OnboardingDeps) {
    let root!: ReactTestRenderer;
    await act(async () => {
      root = create(createElement(Probe, { sessionKey, deps: d }));
    });
    return root;
  }

  it('does nothing while signed out', async () => {
    const { d } = deps({ status: 'granted' });
    await mount(null, d);
    expect(d.prepare).not.toHaveBeenCalled();
  });

  it('runs once per signed-in session — a shared guard phone changes hands without a restart', async () => {
    const { d } = deps({ status: 'granted' });
    const root = await mount('guard-1', d);
    expect(d.register).toHaveBeenCalledTimes(1);

    await act(async () => {
      root.update(createElement(Probe, { sessionKey: 'guard-1', deps: { ...d } }));
    });
    expect(d.register).toHaveBeenCalledTimes(1); // new deps object, same session

    await act(async () => {
      root.update(createElement(Probe, { sessionKey: 'guard-2', deps: d }));
    });
    expect(d.register).toHaveBeenCalledTimes(2);
  });

  it('re-registers on every return to the foreground, without prompting', async () => {
    let onActive: () => void = () => undefined;
    const unsubscribe = jest.fn();
    const { d } = deps(
      { status: 'undetermined' },
      {
        subscribeForeground: (cb) => {
          onActive = cb;
          return unsubscribe;
        },
      },
    );
    const root = await mount('resident-1', d);
    expect(d.requestPermission).toHaveBeenCalledTimes(1);

    await act(async () => {
      onActive();
    });
    expect(d.getPermission).toHaveBeenCalledTimes(2);
    expect(d.requestPermission).toHaveBeenCalledTimes(1);

    await act(async () => {
      root.unmount();
    });
    expect(unsubscribe).toHaveBeenCalled();
  });
});
