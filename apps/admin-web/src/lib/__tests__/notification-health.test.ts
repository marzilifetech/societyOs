/**
 * The Notices page's delivery-health card, from GET /admin/notifications/health
 * (backend: NotificationsDiagnosticsService.forSociety).
 *
 * What would make these fail: the card printing raw provider codes
 * ("apns:BadDeviceToken(production,sandbox)") or enum names ("SENT") to a
 * society admin, staying quiet while iPhones get no push at all, or counting
 * one failing row twice because it named the same cause on two phones.
 */
import { describe, expect, it } from 'vitest';

import {
  deliveryFacts,
  summariseNotificationHealth,
  type NotificationHealth,
} from '@/lib/notification-health';

const healthy: NotificationHealth = {
  providers: { fcm: 'up', apns: 'up' },
  devices: [
    { platform: 'android', appType: 'resident', count: 40 },
    { platform: 'ios', appType: 'resident', count: 12 },
    { platform: 'android', appType: 'staff', count: 7 },
    { platform: 'android', appType: null, count: 3 },
  ],
  peopleWithoutPhone: [
    { role: 'RESIDENT', count: 25 },
    { role: 'STAFF', count: 1 },
  ],
  last24h: {
    byStatus: [
      { status: 'SENT', count: 120 },
      { status: 'FAILED', count: 4 },
      { status: 'DEFERRED', count: 2 },
    ],
    topErrors: [],
  },
};

describe('summariseNotificationHealth', () => {
  it('says nothing is wrong when both push services are up', () => {
    expect(summariseNotificationHealth(healthy).warnings).toEqual([]);
  });

  it('warns, in words, that iPhones get no push while the Apple key is missing', () => {
    const s = summariseNotificationHealth({
      ...healthy,
      providers: { fcm: 'up', apns: 'not_configured' },
    });
    expect(s.warnings).toEqual([
      "iPhones get no push notifications yet: the Apple push key isn't set up. iPhone users still see every message in the app's inbox.",
    ]);
  });

  it('warns when Apple rejects the key, and when Android push is down', () => {
    const s = summariseNotificationHealth({
      ...healthy,
      providers: { fcm: 'not_configured', apns: 'invalid_key' },
    });
    expect(s.warnings).toEqual([
      "Android phones get no push notifications: the Android push service isn't set up. Everyone still sees every message in the app's inbox.",
      'iPhones get no push notifications: Apple rejected the push key. iPhone users still see every message in the app.',
    ]);
  });

  it('groups phones by app and platform in plain words, folding an unknown app into residents', () => {
    expect(summariseNotificationHealth(healthy).phones).toEqual([
      { label: 'Resident app on Android', count: 43 },
      { label: 'Resident app on iPhone', count: 12 },
      { label: 'Staff app on Android', count: 7 },
    ]);
  });

  it('names who sees messages in the app only, with singular and plural nouns', () => {
    expect(summariseNotificationHealth(healthy).inAppOnly).toEqual([
      { label: 'Residents', count: 25 },
      { label: 'Staff', count: 1 },
    ]);
  });

  it('turns delivery statuses into outcomes an admin can read, in a fixed order', () => {
    expect(summariseNotificationHealth(healthy).outcomes).toEqual([
      { status: 'SENT', label: 'Sent', count: 120 },
      { status: 'DEFERRED', label: 'Held for quiet hours (10 pm – 7 am)', count: 2 },
      { status: 'FAILED', label: 'Failed on every phone (still in the inbox)', count: 4 },
    ]);
  });

  it('translates provider error codes and counts a row once per cause', () => {
    const s = summariseNotificationHealth({
      ...healthy,
      last24h: {
        byStatus: healthy.last24h.byStatus,
        topErrors: [
          { error: 'no_device', count: 30 },
          { error: 'apns:BadDeviceToken(production,sandbox)', count: 3 },
          { error: 'fcm:registration-token-not-registered ×2; apns:Unregistered', count: 2 },
          { error: 'fcm:unavailable ×3', count: 1 },
          { error: 'apns:not_configured', count: 5 },
          { error: 'apns:PayloadTooLarge', count: 1 },
        ],
      },
    });
    expect(s.problems).toEqual([
      { label: 'No phone registered — seen in the app only', count: 30 },
      { label: 'App removed or signed out on that phone', count: 5 },
      { label: 'iPhone push not set up yet — seen in the app only', count: 5 },
      { label: 'Push service busy — retried automatically', count: 1 },
      { label: 'Other: apns:PayloadTooLarge', count: 1 },
    ]);
  });

  it('copes with an empty society', () => {
    const s = summariseNotificationHealth({
      providers: { fcm: 'up', apns: 'up' },
      devices: [],
      peopleWithoutPhone: [],
      last24h: { byStatus: [], topErrors: [{ error: null, count: 2 }] },
    });
    expect(s).toEqual({ warnings: [], phones: [], inAppOnly: [], outcomes: [], problems: [] });
  });
});

describe('deliveryFacts', () => {
  it('says the card in one line: phones, app-only people, the last day, and problems', () => {
    expect(deliveryFacts(summariseNotificationHealth(healthy))).toEqual([
      '62 phones get push',
      '26 people see messages in the app only',
      '126 notifications in the last day',
      'No delivery problems',
    ]);
  });

  it('uses singular nouns for one, and says so plainly when there is nothing', () => {
    const one = summariseNotificationHealth({
      providers: { fcm: 'up', apns: 'up' },
      devices: [{ platform: 'ios', appType: 'resident', count: 1 }],
      peopleWithoutPhone: [{ role: 'STAFF', count: 1 }],
      last24h: { byStatus: [{ status: 'SENT', count: 1 }], topErrors: [] },
    });
    expect(deliveryFacts(one)).toEqual([
      '1 phone gets push',
      '1 person sees messages in the app only',
      '1 notification in the last day',
      'No delivery problems',
    ]);

    const none = summariseNotificationHealth({
      providers: { fcm: 'up', apns: 'up' },
      devices: [],
      peopleWithoutPhone: [],
      last24h: { byStatus: [], topErrors: [] },
    });
    expect(deliveryFacts(none)).toEqual([
      'No phones registered yet',
      'Everyone has a phone registered',
      'Nothing sent in the last day',
      'No delivery problems',
    ]);
  });

  it('points to the details when push missed a phone', () => {
    const s = summariseNotificationHealth({
      ...healthy,
      last24h: { ...healthy.last24h, topErrors: [{ error: 'no_device', count: 3 }] },
    });
    expect(deliveryFacts(s)[3]).toBe("Some didn't reach a phone — see the details");
  });
});
