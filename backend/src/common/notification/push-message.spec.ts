/**
 * The APNs request built for a notification.
 *
 * The payload shape is a contract with expo-notifications on the phone: for a
 * remote notification it reads `content.data` from `userInfo["body"]`
 * (EXNotificationSerializer.m), not from top-level keys. Data placed only at
 * the top level arrives as `{}`, so tap routing and Approve/Reject on every
 * installed iOS build would silently do nothing.
 */

import { renderPush, toApns } from './push-message';

const NOW = Date.UTC(2026, 11, 4, 10, 0, 0);

function apnsFor(
  notification: Parameters<typeof renderPush>[0],
  data?: Record<string, string>,
  opts: Partial<Parameters<typeof toApns>[1]> = {},
) {
  return toApns(renderPush(notification, data, NOW), { now: NOW, criticalAlerts: false, ...opts });
}

describe('toApns', () => {
  it('puts the data dictionary under `body`, where the app reads it', () => {
    const { payload } = apnsFor(
      { title: 'Visitor', body: 'Ravi is at the gate', category: 'complaints' },
      { type: 'VISITOR_ARRIVAL', entityId: 'v1' },
    );
    expect(payload.body).toEqual(
      expect.objectContaining({ type: 'VISITOR_ARRIVAL', entityId: 'v1' }),
    );
  });

  it('keeps `body` an object even when the data carries its own `body` text', () => {
    // Data-only pushes copy title/body into the data dictionary.
    const { payload } = apnsFor(
      {
        title: 'Approve visitor?',
        body: 'Ravi is at the gate',
        category: 'visitors_gate',
        actions: [{ id: 'APPROVE', title: 'Approve' }],
      },
      { type: 'VISITOR_APPROVAL', entityId: 'v1', actionGroup: 'visitor_approval' },
    );
    expect(typeof payload.body).toBe('object');
    expect(payload.body).toEqual(
      expect.objectContaining({
        entityId: 'v1',
        body: 'Ravi is at the gate',
        title: 'Approve visitor?',
      }),
    );
    expect(payload.aps).toEqual(
      expect.objectContaining({
        alert: { title: 'Approve visitor?', body: 'Ravi is at the gate' },
        category: 'visitor_approval',
      }),
    );
  });

  it('marks an emergency time-sensitive, and critical only once Apple has granted the entitlement', () => {
    const sos = { title: 'SOS', body: 'Flat 4B needs help', critical: true };
    expect(apnsFor(sos).payload.aps['interruption-level']).toBe('time-sensitive');
    expect(
      apnsFor(sos, undefined, { criticalAlerts: true }).payload.aps['interruption-level'],
    ).toBe('critical');
  });

  it('sends routine pushes at normal priority and urgent ones at high priority', () => {
    expect(
      apnsFor({ title: 'Event', body: 'Yoga at 7', category: 'community' }).headers[
        'apns-priority'
      ],
    ).toBe('5');
    expect(apnsFor({ title: 'SOS', body: 'Help', critical: true }).headers['apns-priority']).toBe(
      '10',
    );
  });

  it('expires a gate prompt after 30 minutes and anything else after a day', () => {
    const gate = apnsFor(
      {
        title: 'Approve?',
        body: 'At the gate',
        category: 'visitors_gate',
        actions: [{ id: 'APPROVE', title: 'Approve' }],
      },
      { type: 'VISITOR_APPROVAL' },
    );
    expect(Number(gate.headers['apns-expiration'])).toBe(Math.floor((NOW + 30 * 60_000) / 1000));

    const notice = apnsFor({ title: 'Notice', body: 'Water cut', category: 'notices' });
    expect(Number(notice.headers['apns-expiration'])).toBe(
      Math.floor((NOW + 24 * 3_600_000) / 1000),
    );
    expect(notice.headers['apns-push-type']).toBe('alert');
  });

  it('keeps a long collapse key within the 64-byte apns-collapse-id limit', () => {
    const { headers } = apnsFor({
      title: 't',
      body: 'b',
      collapseKey: `visitor:${'x'.repeat(100)}`,
    });
    expect(Buffer.byteLength(headers['apns-collapse-id'])).toBeLessThanOrEqual(64);
  });

  it('carries the unread badge and keeps the payload within the 4 KB APNs limit', () => {
    const big = 'é'.repeat(2000);
    const { payload } = apnsFor(
      { title: big, body: big, category: 'notices' },
      { note: big },
      { badge: 7 },
    );
    expect(payload.aps.badge).toBe(7);
    expect(Buffer.byteLength(JSON.stringify(payload))).toBeLessThanOrEqual(4096);
    expect(typeof payload.body).toBe('object');
  });
});
