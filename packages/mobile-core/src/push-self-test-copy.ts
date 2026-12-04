/**
 * The words of "Test my notifications", for @marzi/ui-native's
 * NotificationSelfTest. One place, so both apps say the same thing.
 *
 * UX-50PLUS.md applies: short plain sentences that say what to do next; the
 * result in words beside its tone; a provider's code only ever on its own
 * small line, for support to quote.
 */

import type { NotificationSelfTestProps, SelfTestPhoneView } from '@marzi/ui-core';

import type { PushFailureKind, SelfTestPhone, SelfTestResult } from './push-self-test';

export type SelfTestCopyOptions = {
  running: boolean;
  /** The app asking — a phone registered through the other app says so. */
  app: 'resident' | 'staff';
  /** Shows the OS dialog. Offered only while the OS still can show it. */
  onTurnOn: () => void;
  /** Opens this app's notification settings. */
  onOpenSettings: () => void;
};

type SelfTestView = Pick<NotificationSelfTestProps, 'runLabel' | 'outcome' | 'phones'>;
type Outcome = NonNullable<NotificationSelfTestProps['outcome']>;

const APP_LABEL = { resident: 'Resident app', staff: 'Staff app' } as const;

const NOT_SET_UP_TITLE = 'This phone is not set up for notifications yet';
const REOPEN = 'Close the app completely, open it again, and send another test.';

function phoneLabel(phone: SelfTestPhone, app: SelfTestCopyOptions['app']): string {
  if (phone.isThisPhone) return 'This phone';
  const name = phone.platform === 'ios' ? 'Your iPhone' : 'Your Android phone';
  const other =
    phone.appType && phone.appType !== app
      ? APP_LABEL[phone.appType as keyof typeof APP_LABEL]
      : undefined;
  return other ? `${name} · ${other}` : name;
}

function advice(phone: SelfTestPhone): string {
  const quote = phone.code ? ' Please report it and quote the code below.' : ' Please report it.';
  const kind: PushFailureKind = phone.failure ?? 'unknown';
  switch (kind) {
    case 'expired':
      return phone.isThisPhone
        ? `This phone's registration had expired. ${REOPEN}`
        : "That phone's registration had expired. Opening the app on it will set it up again.";
    case 'service_busy':
      return `${phone.platform === 'ios' ? "Apple's" : "Google's"} notification service did not answer this time. Try again in a minute.`;
    case 'our_side':
      return `This is a problem on our side, not with your phone.${quote}`;
    case 'unknown':
    default:
      return `It could not be delivered. If this keeps happening, please report it${
        phone.code ? ' and quote the code below' : ''
      }.`;
  }
}

function toView(phone: SelfTestPhone, app: SelfTestCopyOptions['app']): SelfTestPhoneView {
  const base = { key: phone.tokenSuffix, label: phoneLabel(phone, app) };
  if (phone.ok) return { ...base, status: 'Sent', tone: 'success' };
  const view: SelfTestPhoneView = {
    ...base,
    status: 'Not sent',
    tone: 'danger',
    advice: advice(phone),
  };
  if (phone.code) view.code = phone.code;
  return view;
}

const warning = (title: string, body: string, action?: Outcome['action']): Outcome => ({
  tone: 'warning',
  title,
  body,
  ...(action ? { action } : {}),
});

function outcomeFor(result: SelfTestResult, opts: SelfTestCopyOptions): Outcome {
  const openSettings = { label: 'Open notification settings', onPress: opts.onOpenSettings };
  switch (result.kind) {
    case 'sent':
      return {
        tone: 'success',
        title: result.phones.some((p) => p.isThisPhone) ? 'Sent to this phone' : 'Test sent',
        body: 'It should appear within a few seconds. If nothing arrives, check that Do Not Disturb is off and that notifications for this app are on.',
        action: openSettings,
      };
    case 'failed': {
      const first = result.phones[0];
      return {
        tone: 'danger',
        title: first?.isThisPhone ? 'Not sent to this phone' : 'The test did not reach your phones',
        body: first ? advice(first) : REOPEN,
      };
    }
    case 'this_phone_missing':
      return warning(NOT_SET_UP_TITLE, REOPEN);
    case 'no_phone':
      return warning(NOT_SET_UP_TITLE, `Check that you are connected to the internet. ${REOPEN}`);
    case 'permission_off':
      return result.canAskAgain
        ? warning(
            'Notifications are turned off',
            'Turn them on so alerts can reach you on this phone.',
            { label: 'Turn on notifications', onPress: opts.onTurnOn },
          )
        : warning(
            'Notifications are turned off',
            "Turn them on in your phone's settings so alerts can reach you.",
            openSettings,
          );
    case 'too_many_tries':
      return {
        tone: 'info',
        title: 'A test was just sent',
        body: 'Please wait a minute before sending another.',
      };
    case 'error':
    default:
      return {
        tone: 'danger',
        title: 'The test could not run',
        body: 'Check that you are connected to the internet, then try again.',
      };
  }
}

/** Everything NotificationSelfTest shows, apart from the button's handler and busy state. */
export function describeSelfTest(
  result: SelfTestResult | null,
  opts: SelfTestCopyOptions,
): SelfTestView {
  let runLabel = 'Send a test notification';
  if (opts.running) runLabel = 'Sending a test';
  else if (result) runLabel = 'Send another test';
  if (!result) return { runLabel, outcome: null, phones: [] };
  const phones = 'phones' in result ? result.phones.map((p) => toView(p, opts.app)) : [];
  return { runLabel, outcome: outcomeFor(result, opts), phones };
}
