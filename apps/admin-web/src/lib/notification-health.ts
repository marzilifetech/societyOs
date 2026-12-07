/**
 * The Notices page's delivery-health card, read from
 * GET /admin/notifications/health (NotificationsDiagnosticsService.forSociety).
 *
 * The API speaks in provider codes and enum names; a society admin needs to
 * know three things in words: can phones get push at all, who only sees
 * messages in the app, and what went wrong in the last day.
 */
import { plural } from '@/lib/display';

export type NotificationHealth = {
  providers: {
    fcm: 'up' | 'not_configured';
    apns: 'up' | 'not_configured' | 'disabled' | 'invalid_key';
  };
  devices: { platform: 'ios' | 'android' | 'web'; appType: string | null; count: number }[];
  peopleWithoutPhone: { role: string; count: number }[];
  last24h: {
    byStatus: { status: string; count: number }[];
    topErrors: { error: string | null; count: number }[];
  };
};

type Count = { label: string; count: number };

export type NotificationHealthSummary = {
  /** Push that cannot reach a whole platform. Empty when all is well. */
  warnings: string[];
  /** Registered phones, by app and platform. */
  phones: Count[];
  /** Active people with no phone registered, by role. */
  inAppOnly: Count[];
  /** Last 24 hours, by delivery status. */
  outcomes: (Count & { status: string })[];
  /** Last 24 hours, the commonest reasons push did not reach a phone. */
  problems: Count[];
};

const INBOX_STILL = "still see every message in the app's inbox.";

const APNS_WARNING: Record<Exclude<NotificationHealth['providers']['apns'], 'up'>, string> = {
  not_configured: `iPhones get no push notifications yet: the Apple push key isn't set up. iPhone users ${INBOX_STILL}`,
  disabled: `iPhones get no push notifications: iPhone push is switched off on the server. iPhone users ${INBOX_STILL}`,
  invalid_key:
    'iPhones get no push notifications: Apple rejected the push key. iPhone users still see every message in the app.',
};

const APP_LABEL: Record<string, string> = { staff: 'Staff app', admin: 'Admin app' };
const PLATFORM_LABEL: Record<string, string> = {
  android: 'Android',
  ios: 'iPhone',
  web: 'the web',
};
const ROLE_LABEL: Record<string, string> = {
  RESIDENT: 'Residents',
  STAFF: 'Staff',
  ADMIN: 'Admins',
  BUILDING_ADMIN: 'Building admins',
  SUPER_ADMIN: 'Platform admins',
};

/** Statuses in the order an admin reads them; anything else is left out. */
const OUTCOMES: { status: string; label: string }[] = [
  { status: 'SENT', label: 'Sent' },
  { status: 'QUEUED', label: 'Sending' },
  { status: 'DEFERRED', label: 'Held for quiet hours (10 pm – 7 am)' },
  { status: 'FAILED', label: 'Failed on every phone (still in the inbox)' },
  { status: 'SKIPPED', label: 'Not sent (turned off by the person)' },
];

const NO_PHONE = 'No phone registered — seen in the app only';
const GONE = 'App removed or signed out on that phone';
const BUSY = 'Push service busy — retried automatically';

/** One provider code (`apns:BadDeviceToken(production,sandbox)`) as a cause in words. */
function causeOf(code: string): string {
  if (code === 'no_device') return NO_PHONE;
  if (code === 'provider_not_configured' || code === 'apns:not_configured') {
    return 'iPhone push not set up yet — seen in the app only';
  }
  if (code === 'fcm:not_configured') return 'Android push not set up — seen in the app only';
  if (
    /^fcm:(registration-token-not-registered|invalid-registration-token|invalid-argument)$/.test(
      code,
    ) ||
    /^apns:(Unregistered|BadDeviceToken|DeviceTokenNotForTopic)\b/.test(code)
  ) {
    return GONE;
  }
  if (
    /^fcm:(unavailable|internal-error|server-unavailable|quota-exceeded|timeout)$/.test(code) ||
    /^apns:(TooManyRequests|status_5\d\d|InternalServerError|ServiceUnavailable)\b/.test(code)
  ) {
    return BUSY;
  }
  return `Other: ${code}`;
}

function sumBy(items: { key: string; count: number }[]): Count[] {
  const totals = new Map<string, number>();
  for (const { key, count } of items) totals.set(key, (totals.get(key) ?? 0) + count);
  return [...totals].map(([label, count]) => ({ label, count }));
}

export function summariseNotificationHealth(h: NotificationHealth): NotificationHealthSummary {
  const warnings: string[] = [];
  if (h.providers.fcm !== 'up') {
    warnings.push(
      "Android phones get no push notifications: the Android push service isn't set up. Everyone still sees every message in the app's inbox.",
    );
  }
  if (h.providers.apns !== 'up') warnings.push(APNS_WARNING[h.providers.apns]);

  const phones = sumBy(
    h.devices.map((d) => ({
      // A device registered before apps reported their type is a resident's:
      // the staff app has always sent `appType`.
      key: `${APP_LABEL[d.appType ?? ''] ?? 'Resident app'} on ${PLATFORM_LABEL[d.platform] ?? d.platform}`,
      count: d.count,
    })),
  );

  const inAppOnly = h.peopleWithoutPhone
    .filter((p) => p.count > 0)
    .map((p) => ({ label: ROLE_LABEL[p.role] ?? p.role, count: p.count }));

  const byStatus = new Map(h.last24h.byStatus.map((s) => [s.status, s.count]));
  const outcomes = OUTCOMES.filter(({ status }) => (byStatus.get(status) ?? 0) > 0).map(
    ({ status, label }) => ({ status, label, count: byStatus.get(status) ?? 0 }),
  );

  // A row's error lists every phone's failure (`a ×2; b`): count the row once
  // per distinct cause, never once per phone.
  const problems = sumBy(
    h.last24h.topErrors.flatMap(({ error, count }) => {
      if (!error) return [];
      const causes = new Set(
        error
          .split(';')
          .map((part) => part.trim().replace(/\s×\d+$/, ''))
          .filter(Boolean)
          .map(causeOf),
      );
      return [...causes].map((key) => ({ key, count }));
    }),
  ).sort((a, b) => b.count - a.count);

  return { warnings, phones, inAppOnly, outcomes, problems };
}

const total = (rows: Count[]) => rows.reduce((sum, r) => sum + r.count, 0);

/**
 * The card's one line, so the details can stay folded: how many phones get
 * push, who sees messages in the app only, the last day's volume, and whether
 * anything went wrong.
 */
export function deliveryFacts(s: NotificationHealthSummary): string[] {
  const phones = total(s.phones);
  const appOnly = total(s.inAppOnly);
  const sent = total(s.outcomes);
  return [
    phones === 0
      ? 'No phones registered yet'
      : `${plural(phones, 'phone')} ${phones === 1 ? 'gets' : 'get'} push`,
    appOnly === 0
      ? 'Everyone has a phone registered'
      : `${plural(appOnly, 'person', 'people')} ${appOnly === 1 ? 'sees' : 'see'} messages in the app only`,
    sent === 0 ? 'Nothing sent in the last day' : `${plural(sent, 'notification')} in the last day`,
    s.problems.length === 0
      ? 'No delivery problems'
      : "Some didn't reach a phone — see the details",
  ];
}
