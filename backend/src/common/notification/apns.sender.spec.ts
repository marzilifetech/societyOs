/**
 * Environment and topic selection for APNs, and what counts as a dead token.
 *
 * Installed iOS builds may hold sandbox OR production tokens (the production
 * EAS profile never set APP_VARIANT), and staff and resident tokens need
 * different topics. Getting either wrong must cost a retry, never a deleted
 * device row: the FCM path once deleted a whole society's devices because a
 * MESSAGE error was read as a TOKEN error.
 */

import type { ApnsRequest, ApnsResponse, ApnsEnvironment } from './apns.client';
import { ApnsSender, classifyToken, MemoryTokenEnvStore } from './apns.sender';

const IOS_TOKEN = 'ab'.repeat(32);
const TOPICS = { resident: 'com.societyos.resident', staff: 'com.marzi.staff' };

type Script = (env: ApnsEnvironment, req: ApnsRequest) => ApnsResponse;

function fakeClient(script: Script) {
  const calls: { env: ApnsEnvironment; topic: string }[] = [];
  return {
    calls,
    send: jest.fn(async (env: ApnsEnvironment, req: ApnsRequest) => {
      calls.push({ env, topic: req.topic });
      return script(env, req);
    }),
  };
}

function sender(script: Script, store = new MemoryTokenEnvStore()) {
  const client = fakeClient(script);
  const s = new ApnsSender(client, {
    envOrder: ['production', 'sandbox'],
    topics: TOPICS,
    envStore: store,
  });
  return { s, client, store };
}

const payload = { aps: { alert: { title: 't', body: 'b' } } };

describe('classifyToken', () => {
  it('sends 64+ hex characters to APNs and anything else to FCM', () => {
    expect(classifyToken(IOS_TOKEN)).toBe('apns');
    expect(classifyToken('AB'.repeat(32))).toBe('apns');
    expect(classifyToken('cXyz:APA91bHk-fcm_token_with_colon')).toBe('fcm');
    expect(classifyToken('abc')).toBe('fcm');
  });
});

describe('ApnsSender', () => {
  it('delivers a production token on the first try with the staff topic for a staff device', async () => {
    const { s, client } = sender(() => ({ status: 200 }));
    const r = await s.send(IOS_TOKEN, 'staff', payload, {});
    expect(r).toEqual({ ok: true, env: 'production' });
    expect(client.calls).toEqual([{ env: 'production', topic: TOPICS.staff }]);
  });

  it('retries a sandbox token in sandbox and remembers it for next time', async () => {
    const { s, client } = sender((env) =>
      env === 'production' ? { status: 400, reason: 'BadDeviceToken' } : { status: 200 },
    );
    await expect(s.send(IOS_TOKEN, 'resident', payload, {})).resolves.toEqual({
      ok: true,
      env: 'sandbox',
    });
    client.calls.length = 0;
    await s.send(IOS_TOKEN, 'resident', payload, {});
    expect(client.calls).toEqual([{ env: 'sandbox', topic: TOPICS.resident }]);
  });

  it('calls a token dead only when Apple says Unregistered or both environments reject it', async () => {
    await expect(
      sender(() => ({ status: 410, reason: 'Unregistered' })).s.send(
        IOS_TOKEN,
        'resident',
        payload,
        {},
      ),
    ).resolves.toEqual(expect.objectContaining({ ok: false, dead: true }));

    await expect(
      sender(() => ({ status: 400, reason: 'BadDeviceToken' })).s.send(
        IOS_TOKEN,
        'resident',
        payload,
        {},
      ),
    ).resolves.toEqual(expect.objectContaining({ ok: false, dead: true }));
  });

  it('never deletes a token over a payload or configuration problem', async () => {
    for (const r of [
      { status: 413, reason: 'PayloadTooLarge' },
      { status: 400, reason: 'BadCollapseId' },
      { status: 403, reason: 'InvalidProviderToken' },
    ]) {
      const out = await sender(() => r).s.send(IOS_TOKEN, 'resident', payload, {});
      expect(out).toEqual(expect.objectContaining({ ok: false, dead: false, transient: false }));
    }
  });

  it('treats throttling, Apple outages and network errors as transient', async () => {
    for (const r of [
      { status: 429, reason: 'TooManyRequests' },
      { status: 503, reason: 'ServiceUnavailable' },
      { status: 0, reason: 'network:timeout' },
    ]) {
      const out = await sender(() => r).s.send(IOS_TOKEN, 'resident', payload, {});
      expect(out).toEqual(expect.objectContaining({ ok: false, dead: false, transient: true }));
    }
  });

  it('falls back to the other app topic when the token belongs to the other app', async () => {
    // A legacy User.fcmToken has no appType; a staff phone's token must still
    // reach the staff app.
    const { s, client } = sender((_env, req) =>
      req.topic === TOPICS.resident
        ? { status: 400, reason: 'DeviceTokenNotForTopic' }
        : { status: 200 },
    );
    await expect(s.send(IOS_TOKEN, null, payload, {})).resolves.toEqual({
      ok: true,
      env: 'production',
    });
    expect(client.calls.map((c) => c.topic)).toEqual([TOPICS.resident, TOPICS.staff]);
  });

  it('puts the topic in the apns-topic header it passes on', async () => {
    const { s, client } = sender(() => ({ status: 200 }));
    await s.send(IOS_TOKEN, 'staff', payload, { 'apns-priority': '10' });
    const req = (client.send.mock.calls[0] as [ApnsEnvironment, ApnsRequest])[1];
    expect(req.topic).toBe(TOPICS.staff);
    expect(req.headers['apns-priority']).toBe('10');
  });
});
