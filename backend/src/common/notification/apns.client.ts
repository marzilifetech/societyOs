import { sign } from 'jsonwebtoken';
import { createPrivateKey } from 'node:crypto';
import * as http2 from 'node:http2';

/**
 * A lean HTTP/2 client for Apple Push Notification service, token-based auth.
 *
 * Why it exists: both apps register the NATIVE push token, which on iOS is an
 * APNs device token. The backend only spoke FCM, and FCM rejects raw APNs
 * tokens — so no iPhone has ever received a push, and each failure deleted the
 * device row as "dead". Sending to Apple directly fixes every installed build
 * without an app update.
 *
 * Deliberately dependency-free (node:http2 + jsonwebtoken, already a
 * dependency): PushModule is loaded through an optional loader, and a missing
 * package would silently disable all push.
 *
 * This class speaks one request to one environment. Choosing the environment
 * and the topic, and deciding whether a token is dead, is ApnsSender's job.
 */

export type ApnsEnvironment = 'production' | 'sandbox';

export const APNS_HOSTS: Record<ApnsEnvironment, string> = {
  production: 'https://api.push.apple.com',
  sandbox: 'https://api.sandbox.push.apple.com',
};

export interface ApnsRequest {
  token: string;
  topic: string;
  payload: object;
  /** apns-* headers (push type, priority, collapse id, expiration). */
  headers: Record<string, string>;
}

/**
 * Apple's answer. `status` 0 means the request never got one (connection
 * refused, timeout, reset) and `reason` starts with `network:`.
 */
export interface ApnsResponse {
  status: number;
  reason?: string;
  apnsId?: string;
}

export interface ApnsClientOptions {
  /** The .p8 auth key, PEM text. */
  keyP8: string;
  keyId: string;
  teamId: string;
  hosts?: Partial<Record<ApnsEnvironment, string>>;
  timeoutMs?: number;
  /** Apple allows ~1000 concurrent streams per connection; stay well below. */
  maxConcurrent?: number;
  now?: () => number;
}

/**
 * Apple rejects provider tokens older than an hour, and refreshing more often
 * than every 20 minutes earns TooManyProviderTokenUpdates. 40 minutes sits
 * between the two.
 */
const PROVIDER_TOKEN_TTL_MS = 40 * 60 * 1000;

export class ApnsClient {
  private readonly hosts: Record<ApnsEnvironment, string>;
  private readonly timeoutMs: number;
  private readonly maxConcurrent: number;
  private readonly now: () => number;
  private readonly sessions = new Map<ApnsEnvironment, http2.ClientHttp2Session>();
  private providerToken: { value: string; issuedAt: number } | null = null;
  private active = 0;
  private readonly waiting: (() => void)[] = [];

  constructor(private readonly options: ApnsClientOptions) {
    try {
      createPrivateKey(options.keyP8);
    } catch (e) {
      throw new Error(`APNs key is not a valid PEM private key: ${(e as Error).message}`);
    }
    this.hosts = { ...APNS_HOSTS, ...(options.hosts ?? {}) };
    this.timeoutMs = options.timeoutMs ?? 10_000;
    this.maxConcurrent = options.maxConcurrent ?? 50;
    this.now = options.now ?? Date.now;
  }

  /** One push to one environment. Never throws. */
  async send(env: ApnsEnvironment, request: ApnsRequest): Promise<ApnsResponse> {
    await this.acquire();
    try {
      const first = await this.request(env, request);
      if (first.status === 403 && first.reason === 'ExpiredProviderToken') {
        this.providerToken = null;
        return await this.request(env, request);
      }
      return first;
    } finally {
      this.release();
    }
  }

  close(): void {
    for (const session of this.sessions.values()) session.close();
    this.sessions.clear();
  }

  private bearer(): string {
    const now = this.now();
    if (!this.providerToken || now - this.providerToken.issuedAt >= PROVIDER_TOKEN_TTL_MS) {
      const value = sign(
        { iss: this.options.teamId, iat: Math.floor(now / 1000) },
        this.options.keyP8,
        {
          algorithm: 'ES256',
          header: { alg: 'ES256', kid: this.options.keyId },
          noTimestamp: true, // iat is set explicitly so it follows `now`
        },
      );
      this.providerToken = { value, issuedAt: now };
    }
    return this.providerToken.value;
  }

  private session(env: ApnsEnvironment): http2.ClientHttp2Session {
    const existing = this.sessions.get(env);
    if (existing && !existing.closed && !existing.destroyed) return existing;
    const session = http2.connect(this.hosts[env]);
    // Apple closes idle connections and sends GOAWAY on config changes; any of
    // these means "open a new one next time", never "push is broken".
    const forget = () => {
      if (this.sessions.get(env) === session) this.sessions.delete(env);
    };
    session.on('error', forget);
    session.on('goaway', forget);
    session.on('close', forget);
    session.unref();
    this.sessions.set(env, session);
    return session;
  }

  private request(env: ApnsEnvironment, req: ApnsRequest): Promise<ApnsResponse> {
    return new Promise((resolve) => {
      let settled = false;
      const done = (r: ApnsResponse) => {
        if (settled) return;
        settled = true;
        resolve(r);
      };
      let stream: http2.ClientHttp2Stream;
      try {
        stream = this.session(env).request({
          ':method': 'POST',
          ':path': `/3/device/${req.token}`,
          authorization: `bearer ${this.bearer()}`,
          'apns-topic': req.topic,
          'content-type': 'application/json',
          ...req.headers,
        });
      } catch (e) {
        done({ status: 0, reason: `network:${(e as Error).message}` });
        return;
      }
      stream.setTimeout(this.timeoutMs, () => {
        stream.close(http2.constants.NGHTTP2_CANCEL);
        done({ status: 0, reason: 'network:timeout' });
      });
      let status = 0;
      let apnsId: string | undefined;
      let body = '';
      stream.on('response', (headers) => {
        status = Number(headers[':status'] ?? 0);
        const id = headers['apns-id'];
        apnsId = typeof id === 'string' ? id : undefined;
      });
      stream.setEncoding('utf8');
      stream.on('data', (chunk: string) => {
        body += chunk;
      });
      stream.on('end', () => {
        let reason: string | undefined;
        if (body) {
          try {
            reason = (JSON.parse(body) as { reason?: string }).reason;
          } catch {
            reason = body.slice(0, 200);
          }
        }
        done({ status, reason, apnsId });
      });
      stream.on('error', (e) => done({ status: 0, reason: `network:${e.message}` }));
      stream.end(JSON.stringify(req.payload));
    });
  }

  private acquire(): Promise<void> {
    if (this.active < this.maxConcurrent) {
      this.active += 1;
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      this.waiting.push(() => {
        this.active += 1;
        resolve();
      });
    });
  }

  private release(): void {
    this.active -= 1;
    this.waiting.shift()?.();
  }
}
