/**
 * Notification onboarding, shared by resident-app and staff-app.
 *
 * The OS's own dialog, asked right after sign-in — the moment the app has just
 * become useful and the request explains itself. No primer modal, no banner
 * pinned over every screen (both were tried and removed; residents read them
 * as breakage). Recovery lives in each app's notification settings screen.
 *
 * The rules, each pinned by a test:
 *
 *  1. Channels and action categories first. Android files a push that arrives
 *     before its channel exists under a fallback channel whose importance the
 *     app does not control.
 *  2. Granted → register, every time. Tokens rotate and a reinstall makes a
 *     new one, so this is never a no-op; registration is de-duplicated inside
 *     each app's own register function.
 *  3. Ask only while the OS still says "undetermined" and can ask. After a
 *     "no", Android 13+ shows nothing at all, so a second ask would look like
 *     the app did something and then did nothing. There is deliberately NO
 *     app-side "already asked" flag: one set before a dialog that never
 *     appeared (app killed mid-launch) used to stop the app from ever asking.
 *  4. A foreground check only registers; it never prompts.
 *  5. Never throws. Notification setup must not break app start; a failure is
 *     logged and the next foreground tries again.
 *
 * Platform calls come in through `OnboardingDeps`, so this file has no
 * dependency on expo-notifications and every branch is testable in Node.
 */

import { useEffect, useRef } from 'react';

export type PermissionStatus = 'granted' | 'denied' | 'undetermined';

export type PermissionState = {
  status: PermissionStatus;
  /** false when the OS will not show its dialog again. */
  canAskAgain?: boolean;
};

export type OnboardingDeps = {
  /** Android channels and action categories. */
  prepare: () => Promise<void>;
  getPermission: () => Promise<PermissionState>;
  /** Shows the OS dialog. Resolves true when permission is granted. */
  requestPermission: () => Promise<boolean>;
  /** Sends this device's push token to the server. */
  register: () => Promise<unknown>;
  /** After a sign-in run that ends granted (staff: battery-exemption offer). */
  afterGranted?: () => Promise<void>;
  /** Calls `onActive` each time the app returns to the foreground. */
  subscribeForeground?: (onActive: () => void) => () => void;
  log?: (message: string, err: unknown) => void;
};

export type OnboardingOutcome =
  | 'registered'
  | 'prompt_declined'
  | 'denied'
  | 'not_asked'
  | 'cancelled'
  | 'failed';

export type OnboardingOptions = {
  /** true for the run at sign-in; false for foreground re-checks. */
  mayPrompt: boolean;
  /** The session ended while this was running (sign-out mid-dialog). */
  isCancelled?: () => boolean;
};

export async function onboardNotifications(
  deps: OnboardingDeps,
  { mayPrompt, isCancelled = () => false }: OnboardingOptions,
): Promise<OnboardingOutcome> {
  const log = deps.log ?? (() => undefined);

  try {
    await deps.prepare();
  } catch (err) {
    // Channels also exist natively; categories only add action buttons.
    log('prepare failed', err);
  }

  try {
    const permission = await deps.getPermission();
    if (isCancelled()) return 'cancelled';

    if (permission.status !== 'granted') {
      if (!mayPrompt) return 'not_asked';
      if (permission.status === 'denied' || permission.canAskAgain === false) return 'denied';
      const granted = await deps.requestPermission();
      if (isCancelled()) return 'cancelled';
      if (!granted) return 'prompt_declined';
    }

    await deps.register();
    if (mayPrompt && deps.afterGranted && !isCancelled()) await deps.afterGranted();
    return 'registered';
  } catch (err) {
    log('onboarding failed', err);
    return 'failed';
  }
}

/**
 * Runs `onboardNotifications` once per signed-in session, and again (without
 * prompting) on every return to the foreground.
 *
 * Keyed on `sessionKey` — the signed-in user — not on the process: a shared
 * guard phone signs people in and out without restarting, and each of them
 * must get the device registered to THEM. `null` means signed out.
 *
 * `deps` is read through a ref, so passing a fresh object each render does not
 * re-run onboarding.
 */
export function useNotificationOnboarding(sessionKey: string | null, deps: OnboardingDeps): void {
  const depsRef = useRef(deps);
  depsRef.current = deps;

  useEffect(() => {
    if (!sessionKey) return undefined;
    let cancelled = false;
    const isCancelled = () => cancelled;

    void onboardNotifications(depsRef.current, { mayPrompt: true, isCancelled });
    const unsubscribe = depsRef.current.subscribeForeground?.(() => {
      void onboardNotifications(depsRef.current, { mayPrompt: false, isCancelled });
    });

    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, [sessionKey]);
}
