/**
 * The APNs HTTP/2 client, against a real local HTTP/2 server.
 *
 * iOS push could not work at all: the apps register raw APNs tokens and the
 * backend only spoke FCM, which rejects them. This client talks to Apple
 * directly. The server here is cleartext HTTP/2 (h2c) so the test needs no
 * certificate; production uses https://api.push.apple.com.
 */

import { generateKeyPairSync, KeyObject } from 'node:crypto';
import * as http2 from 'node:http2';
import { AddressInfo } from 'node:net';

import { verify } from 'jsonwebtoken';

import { ApnsClient } from './apns.client';

interface Seen {
  path: string;
  headers: http2.IncomingHttpHeaders;
  body: string;
}

function keyPair(): { privatePem: string; publicKey: KeyObject } {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  return { privatePem: privateKey.export({ type: 'pkcs8', format: 'pem' }) as string, publicKey };
}

/** A tiny APNs stand-in. `reply` decides each response. */
async function startServer(
  reply: (seen: Seen, n: number) => { status: number; reason?: string },
): Promise<{ url: string; seen: Seen[]; server: http2.Http2Server }> {
  const seen: Seen[] = [];
  const server = http2.createServer();
  server.on('stream', (stream, headers) => {
    let body = '';
    stream.on('data', (c) => {
      body += c;
    });
    stream.on('end', () => {
      const entry = { path: String(headers[':path']), headers, body };
      seen.push(entry);
      const r = reply(entry, seen.length);
      stream.respond({ ':status': r.status, 'apns-id': 'id-1' });
      stream.end(r.reason ? JSON.stringify({ reason: r.reason }) : '');
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  return { url: `http://127.0.0.1:${port}`, seen, server };
}

const TOKEN = 'a'.repeat(64);

describe('ApnsClient', () => {
  const { privatePem, publicKey } = keyPair();
  let server: http2.Http2Server | undefined;
  let client: ApnsClient | undefined;

  afterEach(async () => {
    client?.close();
    await new Promise<void>((resolve) => (server ? server.close(() => resolve()) : resolve()));
    server = undefined;
    client = undefined;
  });

  function makeClient(
    url: string,
    extra: Partial<ConstructorParameters<typeof ApnsClient>[0]> = {},
  ) {
    client = new ApnsClient({
      keyP8: privatePem,
      keyId: 'KEY123ABCD',
      teamId: 'U5LQVFM7WJ',
      hosts: { production: url, sandbox: url },
      ...extra,
    });
    return client;
  }

  it('POSTs to /3/device/<token> with the topic, a signed ES256 provider token and the JSON payload', async () => {
    const s = await startServer(() => ({ status: 200 }));
    server = s.server;
    const res = await makeClient(s.url).send('production', {
      token: TOKEN,
      topic: 'com.marzi.staff',
      payload: { aps: { alert: { title: 'Hi', body: 'There' } } },
      headers: { 'apns-push-type': 'alert', 'apns-priority': '10' },
    });

    expect(res.status).toBe(200);
    const [req] = s.seen;
    expect(req.path).toBe(`/3/device/${TOKEN}`);
    expect(req.headers['apns-topic']).toBe('com.marzi.staff');
    expect(req.headers['apns-push-type']).toBe('alert');
    expect(JSON.parse(req.body)).toEqual({ aps: { alert: { title: 'Hi', body: 'There' } } });

    const auth = String(req.headers.authorization);
    expect(auth.startsWith('bearer ')).toBe(true);
    const decoded = verify(auth.slice('bearer '.length), publicKey, {
      algorithms: ['ES256'],
      complete: true,
    });
    expect(decoded.header.kid).toBe('KEY123ABCD');
    expect((decoded.payload as { iss: string }).iss).toBe('U5LQVFM7WJ');
  });

  it("returns Apple's status and reason without throwing", async () => {
    const s = await startServer(() => ({ status: 410, reason: 'Unregistered' }));
    server = s.server;
    const res = await makeClient(s.url).send('production', {
      token: TOKEN,
      topic: 'com.societyos.resident',
      payload: { aps: {} },
      headers: {},
    });
    expect(res).toEqual(expect.objectContaining({ status: 410, reason: 'Unregistered' }));
  });

  it('reuses one provider token, and signs a fresh one once when Apple says it expired', async () => {
    const s = await startServer((_seen, n) =>
      n === 2 ? { status: 403, reason: 'ExpiredProviderToken' } : { status: 200 },
    );
    server = s.server;
    let now = 1_000_000;
    const c = makeClient(s.url, { now: () => now });
    const req = { token: TOKEN, topic: 't', payload: { aps: {} }, headers: {} };

    await c.send('production', req);
    now += 60_000; // well inside the cache window
    const second = await c.send('production', req);

    expect(second.status).toBe(200);
    expect(s.seen).toHaveLength(3); // ok, expired, retried
    expect(s.seen[0].headers.authorization).toBe(s.seen[1].headers.authorization);
    expect(s.seen[2].headers.authorization).not.toBe(s.seen[1].headers.authorization);
  });

  it('reconnects after the server closes the session', async () => {
    const s = await startServer(() => ({ status: 200 }));
    server = s.server;
    const c = makeClient(s.url);
    const req = { token: TOKEN, topic: 't', payload: { aps: {} }, headers: {} };
    await c.send('production', req);

    // Apple sends GOAWAY on idle or after config changes; drop every session.
    for (const session of (
      c as unknown as { sessions: Map<string, http2.ClientHttp2Session> }
    ).sessions.values()) {
      session.destroy();
    }
    const res = await c.send('production', req);
    expect(res.status).toBe(200);
    expect(s.seen).toHaveLength(2);
  });

  it('reports a network failure as status 0 instead of throwing', async () => {
    const c = makeClient('http://127.0.0.1:1', { timeoutMs: 500 });
    const res = await c.send('production', {
      token: TOKEN,
      topic: 't',
      payload: { aps: {} },
      headers: {},
    });
    expect(res.status).toBe(0);
    expect(res.reason).toMatch(/^network:/);
  });

  it('rejects a key that is not a PEM private key at construction', () => {
    expect(() => new ApnsClient({ keyP8: 'not a key', keyId: 'K', teamId: 'T' })).toThrow(
      /APNs key/,
    );
  });
});
