/**
 * "Test my notifications", shared by resident-app and staff-app.
 *
 * A local notification proves only that a phone can draw one. This asks the
 * server (`POST /v1/notifications/test`) to push to every phone the reader has
 * registered — through Firebase or Apple, exactly as a real alert travels —
 * and reports each phone's answer.
 *
 * The rules, each pinned by a test:
 *
 *  1. Permission first. With notifications off nothing can show, so the test
 *     is not sent; the screen says how to turn them on. The OS dialog is shown
 *     only while the OS still can (after a "no" it is system settings).
 *  2. Register, then send. The server pushes to the token it holds; a token
 *     that rotated since the last launch is the commonest silent failure. A
 *     registration error does not stop the test — the server may still hold a
 *     working token, and the result will say.
 *  3. Each phone is reported on its own, this phone first. The server returns
 *     only a token's last six characters (a token is a credential), so that
 *     is what identifies this phone.
 *  4. A provider's code becomes advice the reader can act on — expired,
 *     service busy, our side, unknown. The code is kept for support.
 *  5. Never throws. The server's limit (3 tests a minute → HTTP 429) is its
 *     own outcome, because "try again" would fail again.
 *
 * Platform calls come in through `SelfTestDeps`, so this file has no
 * dependency on expo-notifications or an app's API client.
 */

import { useCallback, useRef, useState } from 'react';

import type { PermissionState } from './notification-onboarding';

/** One phone's answer, as `POST /v1/notifications/test` returns it. */
export type SelfTestDevice = {
  tokenSuffix: string;
  provider: 'apns' | 'fcm';
  appType: string | null;
  /** Apple or Firebase accepted it. Not proof it was shown — the phone decides that. */
  ok: boolean;
  /** `provider:code`, e.g. `apns:BadDeviceToken(production,sandbox)`. */
  reason?: string;
};

/**
 * What a failure means for the reader:
 * - `expired` — the phone's registration is no longer valid (the server has
 *   already removed it); opening the app on that phone registers it again.
 * - `service_busy` — Apple or Google did not answer this time.
 * - `our_side` — a problem with Marzi's setup, not the phone.
 * - `unknown` — a code this app does not recognise. Never guessed.
 */
export type PushFailureKind = 'expired' | 'service_busy' | 'our_side' | 'unknown';

export type SelfTestPhone = {
  tokenSuffix: string;
  isThisPhone: boolean;
  /** From the provider: Apple's service serves iPhones, Firebase serves Android. */
  platform: 'ios' | 'android';
  appType: string | null;
  ok: boolean;
  failure?: PushFailureKind;
  /** The server's code, for support. Show it small, never as the message. */
  code?: string;
};

export type SelfTestResult =
  /** This phone accepted it — or, with no token of its own, some phone did. */
  | { kind: 'sent'; phones: SelfTestPhone[] }
  /** This phone failed — or, with no token of its own, every phone did. */
  | { kind: 'failed'; phones: SelfTestPhone[] }
  /** The server does not have this phone, though it has others. */
  | { kind: 'this_phone_missing'; phones: SelfTestPhone[] }
  /** The server has no phone for this reader at all. */
  | { kind: 'no_phone' }
  | { kind: 'permission_off'; canAskAgain: boolean }
  | { kind: 'too_many_tries' }
  | { kind: 'error'; cause: unknown };

export type SelfTestDeps = {
  getPermission: () => Promise<PermissionState>;
  /** Shows the OS dialog. Resolves true when permission is granted. */
  requestPermission: () => Promise<boolean>;
  /** Sends this phone's current push token to the server. */
  register: () => Promise<unknown>;
  /** This phone's push token, to find it in the answer. Null when it has none. */
  currentToken?: () => Promise<string | null>;
  /** `POST /v1/notifications/test`, unwrapped. */
  sendTest: () => Promise<{ devices: SelfTestDevice[] }>;
  log?: (message: string, err: unknown) => void;
};

/** The server shows only this much of a token. */
const SUFFIX_LENGTH = 6;

const APNS_EXPIRED = new Set([
  'Unregistered',
  'BadDeviceToken',
  'DeviceTokenNotForTopic',
  'ExpiredToken',
]);
const APNS_BUSY = new Set([
  'TooManyRequests',
  'InternalServerError',
  'ServiceUnavailable',
  'Shutdown',
  'TooManyProviderTokenUpdates',
]);
const APNS_OUR_SIDE = new Set([
  'ExpiredProviderToken',
  'InvalidProviderToken',
  'MissingProviderToken',
  'BadCertificate',
  'BadCertificateEnvironment',
  'Forbidden',
  'BadTopic',
  'MissingTopic',
  'TopicDisallowed',
  'PayloadTooLarge',
  'PayloadEmpty',
  'BadCollapseId',
  'BadExpirationDate',
  'BadMessageId',
  'BadPriority',
  'InvalidPushType',
]);
const FCM_EXPIRED = new Set(['registration-token-not-registered', 'invalid-registration-token']);
/** The server's own list of FCM codes that are about the service, not the token. */
const FCM_BUSY =
  /unavailable|internal-error|server-unavailable|quota-exceeded|message-rate-exceeded|timeout/i;
const FCM_OUR_SIDE = new Set([
  'third-party-auth-error',
  'mismatched-credential',
  'invalid-credential',
  'authentication-error',
  'sender-id-mismatch',
  'invalid-package-name',
  'invalid-apns-credentials',
  'payload-size-limit-exceeded',
  'invalid-payload',
]);

/** A server failure code (`provider:code`, as NOTIFICATIONS.md documents) → what it means for the reader. */
export function classifyPushFailure(reason: string | undefined): PushFailureKind {
  if (!reason) return 'unknown';
  const colon = reason.indexOf(':');
  if (colon < 0) return 'unknown';
  const provider = reason.slice(0, colon);
  // `BadDeviceToken(production,sandbox)` → `BadDeviceToken`
  const code = reason.slice(colon + 1).replace(/\(.*$/, '');
  if (code === 'not_configured') return 'our_side';
  if (provider === 'apns') {
    if (APNS_EXPIRED.has(code)) return 'expired';
    if (APNS_BUSY.has(code) || code.startsWith('network:') || /^status_(429|5\d\d)$/.test(code)) {
      return 'service_busy';
    }
    if (APNS_OUR_SIDE.has(code)) return 'our_side';
  }
  if (provider === 'fcm') {
    if (FCM_EXPIRED.has(code)) return 'expired';
    if (FCM_BUSY.test(code)) return 'service_busy';
    if (FCM_OUR_SIDE.has(code)) return 'our_side';
  }
  return 'unknown';
}

function toPhone(device: SelfTestDevice, thisSuffix: string | null): SelfTestPhone {
  const phone: SelfTestPhone = {
    tokenSuffix: device.tokenSuffix,
    isThisPhone: thisSuffix !== null && device.tokenSuffix === thisSuffix,
    platform: device.provider === 'apns' ? 'ios' : 'android',
    appType: device.appType,
    ok: device.ok,
  };
  if (!device.ok) {
    phone.failure = classifyPushFailure(device.reason);
    if (device.reason) phone.code = device.reason;
  }
  return phone;
}

/** This phone first, then the phones that got it, then the rest — stable otherwise. */
function order(phones: SelfTestPhone[]): SelfTestPhone[] {
  const rank = (p: SelfTestPhone) => {
    if (p.isThisPhone) return 0;
    return p.ok ? 1 : 2;
  };
  return phones
    .map((p, i) => ({ p, i }))
    .sort((a, b) => rank(a.p) - rank(b.p) || a.i - b.i)
    .map(({ p }) => p);
}

function summarize(devices: SelfTestDevice[], thisSuffix: string | null): SelfTestResult {
  if (devices.length === 0) return { kind: 'no_phone' };
  const phones = order(devices.map((d) => toPhone(d, thisSuffix)));
  if (thisSuffix !== null) {
    const mine = phones.find((p) => p.isThisPhone);
    if (!mine) return { kind: 'this_phone_missing', phones };
    return { kind: mine.ok ? 'sent' : 'failed', phones };
  }
  return { kind: phones.some((p) => p.ok) ? 'sent' : 'failed', phones };
}

function httpStatus(err: unknown): number | undefined {
  const status = (err as { status?: unknown } | null)?.status;
  return typeof status === 'number' ? status : undefined;
}

async function permissionGranted(deps: SelfTestDeps): Promise<SelfTestResult | null> {
  const permission = await deps.getPermission();
  if (permission.status === 'granted') return null;
  const canAsk = permission.status === 'undetermined' && permission.canAskAgain !== false;
  if (canAsk && (await deps.requestPermission())) return null;
  const after = canAsk ? await deps.getPermission() : permission;
  return { kind: 'permission_off', canAskAgain: after.canAskAgain !== false && canAsk };
}

/** Run the whole test once. Never throws; see the rules above. */
export async function runPushSelfTest(deps: SelfTestDeps): Promise<SelfTestResult> {
  try {
    const blocked = await permissionGranted(deps);
    if (blocked) return blocked;

    try {
      await deps.register();
    } catch (err) {
      deps.log?.('[push-self-test] registration failed; testing the token the server has', err);
    }

    let thisSuffix: string | null = null;
    try {
      const token = (await deps.currentToken?.()) ?? null;
      thisSuffix = token ? token.slice(-SUFFIX_LENGTH) : null;
    } catch (err) {
      deps.log?.('[push-self-test] no push token on this phone', err);
    }

    const answer = await deps.sendTest();
    return summarize(answer.devices ?? [], thisSuffix);
  } catch (err) {
    if (httpStatus(err) === 429) return { kind: 'too_many_tries' };
    deps.log?.('[push-self-test] the test did not run', err);
    return { kind: 'error', cause: err };
  }
}

/**
 * The test as screen state. `run()` while a test is in flight returns that
 * same test — a double tap sends once.
 */
export function usePushSelfTest(deps: SelfTestDeps): {
  running: boolean;
  result: SelfTestResult | null;
  run: () => Promise<SelfTestResult>;
} {
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<SelfTestResult | null>(null);
  const depsRef = useRef(deps);
  depsRef.current = deps;
  const inFlight = useRef<Promise<SelfTestResult> | null>(null);

  const run = useCallback(() => {
    if (inFlight.current) return inFlight.current;
    setRunning(true);
    const test = runPushSelfTest(depsRef.current).then((outcome) => {
      inFlight.current = null;
      setResult(outcome);
      setRunning(false);
      return outcome;
    });
    inFlight.current = test;
    return test;
  }, []);

  return { running, result, run };
}
