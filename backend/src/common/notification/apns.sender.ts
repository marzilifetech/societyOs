import { createHash } from 'node:crypto';

import type { ApnsClient, ApnsEnvironment, ApnsResponse } from './apns.client';

/**
 * Which provider a stored push token belongs to.
 *
 * Both apps register the native token: an FCM registration token on Android
 * (contains `:`, usually `APA91b…`) and a 32-byte APNs device token on iOS,
 * which the apps send as 64 hex characters. `Device.platform` is not trusted
 * for this — the legacy `User.fcmToken` column has no platform at all.
 */
export function classifyToken(token: string): 'apns' | 'fcm' {
  return /^[0-9a-f]{64,200}$/i.test(token) ? 'apns' : 'fcm';
}

/** Remembers which APNs environment accepted a token, so the next send is one request. */
export interface TokenEnvStore {
  get(token: string): Promise<ApnsEnvironment | undefined>;
  set(token: string, env: ApnsEnvironment): Promise<void>;
}

/** In-process store, bounded. Losing it costs one extra request per token. */
export class MemoryTokenEnvStore implements TokenEnvStore {
  private readonly map = new Map<string, ApnsEnvironment>();

  constructor(private readonly max = 50_000) {}

  async get(token: string): Promise<ApnsEnvironment | undefined> {
    return this.map.get(token);
  }

  async set(token: string, env: ApnsEnvironment): Promise<void> {
    if (this.map.size >= this.max) {
      const oldest = this.map.keys().next().value;
      if (oldest !== undefined) this.map.delete(oldest);
    }
    this.map.set(token, env);
  }
}

/** Minimal Redis surface used here (ioredis-compatible). */
export interface RedisLike {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, mode: 'EX', seconds: number): Promise<unknown>;
}

const ENV_TTL_SECONDS = 30 * 24 * 60 * 60;

/**
 * Redis-backed store shared by every backend process, falling back to memory
 * when Redis errors. Keys are hashed: a push token is a credential.
 */
export class RedisTokenEnvStore implements TokenEnvStore {
  private readonly memory = new MemoryTokenEnvStore();

  constructor(private readonly redis: RedisLike) {}

  private key(token: string): string {
    return `apns:env:${createHash('sha256').update(token).digest('hex')}`;
  }

  async get(token: string): Promise<ApnsEnvironment | undefined> {
    try {
      const v = await this.redis.get(this.key(token));
      if (v === 'production' || v === 'sandbox') return v;
    } catch {
      return this.memory.get(token);
    }
    return this.memory.get(token);
  }

  async set(token: string, env: ApnsEnvironment): Promise<void> {
    await this.memory.set(token, env);
    await this.redis.set(this.key(token), env, 'EX', ENV_TTL_SECONDS).catch(() => undefined);
  }
}

export type ApnsOutcome =
  | { ok: true; env: ApnsEnvironment }
  | {
      ok: false;
      /** The token will never work again: delete the device row. */
      dead: boolean;
      /** Worth retrying later (throttling, Apple outage, network). */
      transient: boolean;
      /** `apns:<reason>`, with the environments tried when relevant. */
      reason: string;
    };

export interface ApnsSenderOptions {
  envOrder: ApnsEnvironment[];
  topics: { resident: string; staff: string };
  envStore?: TokenEnvStore;
}

const TRANSIENT = (r: ApnsResponse) => r.status === 0 || r.status === 429 || r.status >= 500;

/**
 * Sends one notification to one APNs token, choosing environment and topic.
 *
 * - Environment: the remembered one first, then the configured order. A
 *   `BadDeviceToken` from one environment means "try the other", because
 *   installed builds may hold either kind of token. Only when every
 *   environment rejects it is the token dead.
 * - Topic: from the device's appType (staff → staff bundle id), falling back to
 *   the other app's topic on `DeviceTokenNotForTopic` — legacy tokens have no
 *   appType.
 * - Payload and configuration errors (`PayloadTooLarge`, `BadCollapseId`,
 *   `InvalidProviderToken`, …) are never treated as a dead token.
 */
export class ApnsSender {
  private envStore: TokenEnvStore;

  constructor(
    private readonly client: Pick<ApnsClient, 'send'>,
    private readonly options: ApnsSenderOptions,
  ) {
    this.envStore = options.envStore ?? new MemoryTokenEnvStore();
  }

  /** Swap in a shared store once Redis is connected (PushService.onModuleInit). */
  useEnvStore(store: TokenEnvStore): void {
    this.envStore = store;
  }

  async send(
    token: string,
    appType: string | null | undefined,
    payload: object,
    headers: Record<string, string>,
  ): Promise<ApnsOutcome> {
    const { resident, staff } = this.options.topics;
    const topics = appType === 'staff' ? [staff, resident] : [resident, staff];

    const remembered = await this.envStore.get(token);
    const envs = remembered
      ? [remembered, ...this.options.envOrder.filter((e) => e !== remembered)]
      : [...this.options.envOrder];

    const rejectedEnvs: ApnsEnvironment[] = [];
    for (const topic of topics) {
      let wrongTopic = false;
      for (const env of envs) {
        // In order, on purpose: the first environment that accepts the token wins.
        // eslint-disable-next-line no-await-in-loop
        const res = await this.client.send(env, { token, topic, payload, headers });
        if (res.status === 200) {
          // eslint-disable-next-line no-await-in-loop -- one write, then we return
          if (env !== remembered) await this.envStore.set(token, env);
          return { ok: true, env };
        }
        if (res.status === 410) {
          return {
            ok: false,
            dead: true,
            transient: false,
            reason: `apns:${res.reason ?? 'Unregistered'}`,
          };
        }
        if (res.reason === 'BadDeviceToken') {
          rejectedEnvs.push(env);
          continue;
        }
        if (res.reason === 'DeviceTokenNotForTopic') {
          wrongTopic = true;
          break;
        }
        return {
          ok: false,
          dead: false,
          transient: TRANSIENT(res),
          reason: `apns:${res.reason ?? `status_${res.status}`}`,
        };
      }
      // Every environment said BadDeviceToken: the topic was right, the token
      // is not valid anywhere.
      if (!wrongTopic) {
        return {
          ok: false,
          dead: true,
          transient: false,
          reason: `apns:BadDeviceToken(${[...new Set(rejectedEnvs)].join(',')})`,
        };
      }
    }
    // Neither app's topic accepts this token.
    return { ok: false, dead: true, transient: false, reason: 'apns:DeviceTokenNotForTopic' };
  }
}
