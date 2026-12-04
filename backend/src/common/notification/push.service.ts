import {
  Inject,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue, Worker, ConnectionOptions } from 'bullmq';
import * as admin from 'firebase-admin';
import IORedis from 'ioredis';

import { ApnsClient, type ApnsEnvironment } from './apns.client';
import { ApnsSender, classifyToken, RedisTokenEnvStore } from './apns.sender';
import { getCategory, isForceOn, type NotificationType } from './notification-categories';
import {
  GATE_PROMPT_TTL_MS,
  INBOX_VISIBLE_STATUSES,
  renderPush,
  requiresResponse,
  toApns,
  type PushNotification,
} from './push-message';
import { PrismaService } from '../../prisma/prisma.service';

export { clampForPush, type PushNotification, type PushNotificationAction } from './push-message';

/** Nest token for injecting a ready ApnsSender (tests, load tests). */
export const APNS_SENDER = Symbol('APNS_SENDER');

/** A device token and the app it came from (staff vs resident decides the APNs topic). */
interface PushTarget {
  token: string;
  appType?: string | null;
}

/** What one delivery attempt across FCM and APNs produced. */
interface DeliveryResult {
  successCount: number;
  failureCount: number;
  /** Tokens a provider says will never work again. */
  deadTokens: string[];
  /** `provider:code` per failure, for NotificationLog.error and the logs. */
  errors: string[];
  /** Failures worth another attempt (provider outage, throttling, network). */
  transientFailures: number;
}

/**
 * Outcome of a single-recipient send.
 *
 * `ok:false` no longer implies the recipient got nothing: when there is no
 * device token (or FCM is unconfigured) the message is still written to the
 * in-app inbox and `deliveredInApp` is set, so callers can report
 * "delivered in-app" instead of a bare failure.
 */
export interface PushSendResult {
  ok: boolean;
  reason?: string;
  /** True when the message reached the in-app inbox despite no push delivery. */
  deliveredInApp?: boolean;
}

const QUIET_START_HOUR = 22; // 22:00 IST
const QUIET_END_HOUR = 7; //  07:00 IST

const DEFER_QUEUE = 'push-deferred';

/** Upper bound on queueing a deferred push, so a Redis outage can't stall callers. */
const DEFER_ENQUEUE_TIMEOUT_MS = 2000;

/**
 * Retries after a temporary failure. Emergencies retry within seconds
 * (1, 2, 4, 8, 16 s); everything else backs off 5 s, 15 s, 45 s, 2¼ min,
 * 6¾ min — about 10 minutes in all, which the orphan sweep relies on.
 */
const MAX_RETRIES = 5;

function retryDelayMs(notification: PushNotification, attempt: number): number {
  return notification.critical ? 1000 * 2 ** attempt : 5000 * 3 ** attempt;
}

/** The `error` an inbox row carries: no phone at all, or what the providers said. */
function deliveryError(deviceCount: number, failures: string[]): string | null {
  if (deviceCount === 0) return 'no_device';
  return failures.length ? summarizeErrors(failures) : null;
}

/**
 * The iOS interruption level on the FCM path (Android tokens never use it; it
 * matters for iPhones only when Firebase sends to them).
 */
const FCM_APNS_LEVEL: Record<NotificationType, 'critical' | 'time-sensitive' | 'active'> = {
  EMERGENCY: 'critical',
  DELIVERY: 'time-sensitive',
  MARKETING: 'active',
};

/** One process at a time runs the orphan sweep (Redis lock, renewed each minute). */
const SWEEP_LOCK_KEY = 'push:sweep:lock';
const SWEEP_INTERVAL_MS = 60_000;
const SWEEP_BATCH = 100;
/** A QUEUED row is written just before its job is added; give that a moment. */
const SWEEP_QUEUED_MIN_AGE_MS = 2 * 60_000;

/** FCM error codes that are about the service or the network, not the token or message. */
const FCM_TRANSIENT = /unavailable|internal-error|server-unavailable|quota-exceeded|timeout/i;

/**
 * Users who must not receive society pushes: deactivated/suspended staff and
 * residents, and rejected sign-ups. (Exact role match used to be the only
 * filter, so a deactivated guard kept receiving every SOS and task broadcast.)
 */
const NON_RECIPIENT_STATUSES = ['INACTIVE', 'SUSPENDED', 'REJECTED'] as const;

/**
 * FCM error codes that mean THIS TOKEN is dead and should be forgotten.
 *
 * `messaging/invalid-argument` used to be treated the same way, but FCM also
 * returns it for problems with the MESSAGE (e.g. a payload over 4 KB). One
 * oversized broadcast then deleted every recipient's device row — a whole
 * society silently stopped receiving pushes, and the apps' "already
 * registered" cache stopped them re-registering. It now counts only when the
 * error is explicitly about the registration token.
 */
export function isDeadTokenError(code: string | undefined, message: string | undefined): boolean {
  const c = String(code ?? '');
  if (/registration-token-not-registered|invalid-registration-token|Unregistered/i.test(c)) {
    return true;
  }
  return /invalid-argument/i.test(c) && /registration token/i.test(String(message ?? ''));
}

/**
 * Society fan-outs up to this many recipients get one message per recipient so
 * each device carries its own unread badge; bigger broadcasts fall back to flat
 * 500-token multicast chunks with no badge (perf).
 */
const SOCIETY_BADGE_MAX_RECIPIENTS = 200;

/** One role, several roles, or everyone (null). */
export type SocietyRoleFilter = string | string[] | null;

type DeferredJob =
  | {
      kind: 'user';
      userId: string;
      notification: PushNotification;
      data?: Record<string, string>;
      /** DEFERRED NotificationLog row written at defer time; reconciled on delivery. */
      logId?: string | null;
    }
  | {
      kind: 'society';
      societyId: string;
      role: SocietyRoleFilter;
      notification: PushNotification;
      data?: Record<string, string>;
      /** DEFERRED NotificationLog row written at defer time; reconciled on delivery. */
      logId?: string | null;
    }
  | {
      /** Another attempt after a temporary failure; see `scheduleRetry`. */
      kind: 'retry';
      userId: string;
      notification: PushNotification;
      data?: Record<string, string>;
      /** The QUEUED inbox row this attempt resolves. */
      logId: string;
      attempt: number;
    }
  | {
      /** An admin push booked for a later time; see `scheduleAt`. */
      kind: 'scheduled';
      target: ScheduledTarget;
      notification: PushNotification;
      data?: Record<string, string>;
      logId?: null;
    };

/** Who a scheduled push goes to: a society role filter, or named users. */
export type ScheduledTarget =
  | { societyId: string; role: SocietyRoleFilter }
  | { userIds: string[] };

/** How far ahead an admin may book a push. Redis is not long-term storage. */
export const MAX_SCHEDULE_AHEAD_MS = 30 * 24 * 60 * 60 * 1000;

/** Parallel sends while delivering a scheduled push to named users. */
const SCHEDULED_SEND_CONCURRENCY = 20;

function istWallClock(now: Date): { y: string; mo: string; d: string; h: number } {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      hour12: false,
    })
      .formatToParts(now)
      .filter((p) => p.type !== 'literal')
      .map((p) => [p.type, p.value]),
  ) as Record<string, string>;
  return {
    y: parts.year,
    mo: parts.month,
    d: parts.day,
    h: parseInt(parts.hour, 10),
  };
}

function isInQuietHoursIST(now: Date = new Date()): boolean {
  const { h } = istWallClock(now);
  return h >= QUIET_START_HOUR || h < QUIET_END_HOUR;
}

/** Milliseconds until next 07:00 Asia/Kolkata (only valid when `isInQuietHoursIST`). */
/** The most recent 07:00 IST at or before `now`. */
function lastQuietEndIST(now: Date): Date {
  const { y, mo, d } = istWallClock(now);
  const today = new Date(`${y}-${mo}-${d}T07:00:00+05:30`);
  return today.getTime() <= now.getTime() ? today : new Date(today.getTime() - 24 * 3_600_000);
}

function msUntilNextQuietEndIST(now: Date): number {
  if (!isInQuietHoursIST(now)) return 0;
  const wc = istWallClock(now);
  const dateStr = `${wc.y}-${wc.mo}-${wc.d}`;
  if (wc.h >= QUIET_START_HOUR) {
    const mid = new Date(`${dateStr}T12:00:00+05:30`);
    mid.setDate(mid.getDate() + 1);
    const y2 = mid.getFullYear();
    const m2 = String(mid.getMonth() + 1).padStart(2, '0');
    const d2 = String(mid.getDate()).padStart(2, '0');
    const target = new Date(`${y2}-${m2}-${d2}T07:00:00+05:30`);
    return Math.max(0, target.getTime() - now.getTime());
  }
  const target = new Date(`${dateStr}T07:00:00+05:30`);
  return Math.max(0, target.getTime() - now.getTime());
}

/**
 * FCM-backed push service. Resolves device tokens from Prisma, applies opt-out
 * + quiet-hours rules, cleans up Unregistered tokens, and falls back to SMS for
 * critical messages when push fails (corner case S4 / PN1).
 */
@Injectable()
export class PushService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PushService.name);
  private initialized = false;
  private redisConn: IORedis | null = null;
  private producerConn: IORedis | null = null;
  private deferQueue: Queue | null = null;
  private deferWorker: Worker | null = null;
  private sweepTimer: NodeJS.Timeout | null = null;
  /** Direct APNs sender for iOS tokens; null until a .p8 key is configured. */
  private readonly apns: Pick<ApnsSender, 'send'> | null;
  private apnsClient: ApnsClient | null = null;
  /** Why APNs is off, for readiness ("not configured" vs "key does not parse"). */
  private apnsStatus: 'up' | 'not_configured' | 'disabled' | 'invalid_key' = 'not_configured';

  constructor(
    private config: ConfigService,
    private prisma: PrismaService,
    @Optional() @Inject(APNS_SENDER) apnsSender?: Pick<ApnsSender, 'send'> | null,
  ) {
    this.initFirebase();
    if (apnsSender !== undefined) {
      this.apns = apnsSender;
      this.apnsStatus = apnsSender ? 'up' : 'not_configured';
    } else {
      this.apns = this.createApnsSender();
    }
  }

  /**
   * Token-based APNs from APNS_KEY_P8_BASE64 + APNS_KEY_ID (team defaults to
   * Marzi's). PUSH_APNS_ENABLED=false is the rollback switch.
   */
  private createApnsSender(): ApnsSender | null {
    if (this.config.get<string>('PUSH_APNS_ENABLED') === 'false') {
      this.apnsStatus = 'disabled';
      this.logger.warn('APNs disabled by PUSH_APNS_ENABLED=false; iOS push goes in-app only');
      return null;
    }
    const b64 = this.config.get<string>('APNS_KEY_P8_BASE64');
    const keyId = this.config.get<string>('APNS_KEY_ID');
    if (!b64 || !keyId) {
      this.apnsStatus = 'not_configured';
      this.logger.warn(
        'APNs not configured (APNS_KEY_P8_BASE64 / APNS_KEY_ID); iOS push goes in-app only',
      );
      return null;
    }
    try {
      this.apnsClient = new ApnsClient({
        keyP8: Buffer.from(b64, 'base64').toString('utf-8'),
        keyId,
        teamId: this.config.get<string>('APNS_TEAM_ID') || 'U5LQVFM7WJ',
      });
      const envOrder = (this.config.get<string>('APNS_ENV_ORDER') || 'production,sandbox')
        .split(',')
        .map((e) => e.trim())
        .filter((e): e is ApnsEnvironment => e === 'production' || e === 'sandbox');
      this.apnsStatus = 'up';
      return new ApnsSender(this.apnsClient, {
        envOrder: envOrder.length ? envOrder : ['production', 'sandbox'],
        topics: {
          resident: this.config.get<string>('APNS_TOPIC_RESIDENT') || 'com.societyos.resident',
          staff: this.config.get<string>('APNS_TOPIC_STAFF') || 'com.marzi.staff',
        },
      });
    } catch (e) {
      this.apnsStatus = 'invalid_key';
      this.logger.error(`APNs key rejected; iOS push goes in-app only: ${(e as Error).message}`);
      return null;
    }
  }

  async onModuleInit() {
    const url = this.config.get<string>('REDIS_URL');
    if (!url) return;
    try {
      // The WORKER needs `maxRetriesPerRequest: null` (BullMQ requirement for
      // blocking commands). The PRODUCER must fail fast instead: with retries
      // unlimited, `queue.add` simply hung while Redis was down, and every
      // request that sent a push during quiet hours hung with it.
      this.redisConn = new IORedis(url, { maxRetriesPerRequest: null });
      this.producerConn = new IORedis(url, { maxRetriesPerRequest: 1, enableOfflineQueue: false });
      this.producerConn.on('error', (e) =>
        this.logger.debug(`[push] producer redis: ${e.message}`),
      );
      // bullmq bundles its own ioredis types, so the app's IORedis instance is
      // structurally identical but nominally incompatible — cast is safe.
      const connection = this.producerConn as unknown as ConnectionOptions;
      this.deferQueue = new Queue(DEFER_QUEUE, { connection });
      this.deferWorker = new Worker(
        DEFER_QUEUE,
        async (job) => this.runJob(job.data as DeferredJob),
        { connection: this.redisConn.duplicate() as unknown as ConnectionOptions },
      );
      this.deferWorker.on('failed', (job, err) => {
        this.logger.warn(`deferred push failed job=${job?.id}: ${(err as Error).message}`);
      });
      this.logger.log('Deferred push queue (BullMQ) ready');
      // Share learned APNs environments across processes and restarts.
      if (this.apns instanceof ApnsSender) {
        this.apns.useEnvStore(new RedisTokenEnvStore(this.producerConn));
      }
      this.sweepTimer = setInterval(() => {
        this.sweepOrphans().catch((e) =>
          this.logger.warn(`[push] orphan sweep failed: ${(e as Error).message}`),
        );
      }, SWEEP_INTERVAL_MS);
      this.sweepTimer.unref();
    } catch (e) {
      this.logger.warn(`Deferred push queue disabled: ${(e as Error).message}`);
      this.deferQueue = null;
      this.deferWorker = null;
      try {
        await this.redisConn?.quit();
        await this.producerConn?.quit();
      } catch {
        /* noop */
      }
      this.redisConn = null;
      this.producerConn = null;
    }
  }

  /**
   * Give stranded notifications another attempt.
   *
   * Redis on the production box keeps no data across restarts, so a restart
   * drops every delayed job — quiet-hours deferrals and retries — while their
   * inbox rows wait forever as QUEUED or DEFERRED. Every minute one process
   * (Redis lock) looks for user rows from the last day with no pending job:
   * QUEUED rows older than a couple of minutes get one final attempt, and
   * DEFERRED rows from before the last 07:00 IST are delivered. Rows whose
   * job is still queued are skipped, so nothing in flight is sent twice.
   * Society summary rows (userId null) are not inbox rows and are skipped.
   */
  async sweepOrphans(now: Date = new Date()): Promise<number> {
    if (!this.deferQueue) return 0;
    if (this.producerConn) {
      const lock = await this.producerConn
        .set(SWEEP_LOCK_KEY, String(process.pid), 'PX', SWEEP_INTERVAL_MS - 5_000, 'NX')
        .catch(() => null);
      if (lock !== 'OK') return 0;
    }

    const pending = new Set<string>();
    const jobs = await this.deferQueue
      .getJobs(['delayed', 'waiting', 'active', 'prioritized'])
      .catch(() => []);
    for (const job of jobs) {
      const logId = (job?.data as { logId?: string | null } | undefined)?.logId;
      if (logId) pending.add(logId);
    }

    const rows = await this.prisma.notificationLog.findMany({
      where: {
        userId: { not: null },
        createdAt: { gte: new Date(now.getTime() - 24 * 3_600_000) },
        OR: [
          {
            status: 'QUEUED' as any,
            createdAt: { lte: new Date(now.getTime() - SWEEP_QUEUED_MIN_AGE_MS) },
          },
          { status: 'DEFERRED' as any, createdAt: { lt: lastQuietEndIST(now) } },
        ],
      },
      select: {
        id: true,
        userId: true,
        status: true,
        title: true,
        body: true,
        category: true,
        data: true,
      },
      orderBy: { createdAt: 'asc' },
      take: SWEEP_BATCH,
    });

    let swept = 0;
    for (const row of rows) {
      if (!row.userId || pending.has(row.id)) continue;
      const category = row.category ? getCategory(row.category)?.key : undefined;
      const notification: PushNotification = {
        title: row.title,
        body: row.body,
        ...(category ? { category } : {}),
      };
      await this.sendNow(
        row.userId,
        notification,
        (row.data ?? undefined) as Record<string, string> | undefined,
        row.id,
        // A lost retry chain gets one last try; a lost deferral starts fresh.
        String(row.status) === 'QUEUED' ? MAX_RETRIES : 0,
      );
      swept += 1;
    }
    if (swept) this.logger.warn(`[push] orphan sweep re-sent ${swept} notification(s)`);
    return swept;
  }

  /**
   * "Test my notifications": a real push to each of the user's phones, one at
   * a time, with what each provider answered. The apps' test screens only
   * fired local notifications, which prove nothing about FCM, APNs or the
   * server. Bypasses quiet hours and mutes (a deliberate test must not be
   * hidden by them) and writes one inbox row. Never echoes a whole token.
   */
  async testUserDevices(userId: string): Promise<{
    devices: Array<{
      tokenSuffix: string;
      provider: 'apns' | 'fcm';
      appType: string | null;
      ok: boolean;
      reason?: string;
    }>;
  }> {
    const notification: PushNotification = {
      title: 'Test notification',
      body: 'If you can see this on your phone, notifications are working.',
      category: 'account_auth',
    };
    const data = { type: 'NOTIFICATION_TEST' };
    const targets = await this.resolveTargets(userId);
    const devices: Array<{
      tokenSuffix: string;
      provider: 'apns' | 'fcm';
      appType: string | null;
      ok: boolean;
      reason?: string;
    }> = [];
    const dead: string[] = [];
    for (const target of targets) {
      const provider = classifyToken(target.token);
      const base = {
        tokenSuffix: target.token.slice(-6),
        provider,
        appType: target.appType ?? null,
      };
      if (!this.deliverable([target]).reachable.length) {
        devices.push({ ...base, ok: false, reason: `${provider}:not_configured` });
        continue;
      }
      const res = await this.deliver([target], notification, data);
      dead.push(...res.deadTokens);
      devices.push(
        res.successCount > 0
          ? { ...base, ok: true }
          : { ...base, ok: false, reason: res.errors[0] },
      );
    }
    await this.cleanupInvalidTokens(dead);

    const failures = devices.filter((d) => !d.ok).map((d) => d.reason ?? 'unknown');
    await this.writeLog({
      userId,
      notification,
      data,
      status: devices.some((d) => d.ok) || devices.length === 0 ? 'SENT' : 'FAILED',
      error: deliveryError(devices.length, failures),
    });
    return { devices };
  }

  /** One queued job: a quiet-hours deferral, a scheduled push, or a retry. */
  private async runJob(payload: DeferredJob): Promise<void> {
    if (payload.kind === 'scheduled') {
      await this.deliverScheduled(payload.target, payload.notification, payload.data);
    } else if (payload.kind === 'retry') {
      await this.sendNow(
        payload.userId,
        payload.notification,
        payload.data,
        payload.logId,
        payload.attempt,
      );
    } else if (payload.kind === 'user') {
      await this.sendNow(
        payload.userId,
        payload.notification,
        payload.data,
        payload.logId ?? undefined,
      );
    } else {
      await this.sendToSocietyNow(
        payload.societyId,
        payload.role,
        payload.notification,
        payload.data,
        payload.logId ?? undefined,
      );
    }
  }

  async onModuleDestroy() {
    if (this.sweepTimer) clearInterval(this.sweepTimer);
    this.apnsClient?.close();
    try {
      await this.deferWorker?.close();
      await this.deferQueue?.close();
      await this.redisConn?.quit();
      await this.producerConn?.quit();
    } catch {
      /* noop */
    }
  }

  private initFirebase() {
    if (admin.apps.length) {
      this.initialized = true;
      return;
    }
    try {
      const b64 = this.config.get<string>('FIREBASE_SA_BASE64');
      const inline = this.config.get<string>('FIREBASE_SERVICE_ACCOUNT');
      let raw: string | undefined;
      if (b64) raw = Buffer.from(b64, 'base64').toString('utf-8');
      else if (inline) raw = inline;
      if (!raw) {
        this.logger.warn('Firebase service account not configured; push disabled');
        return;
      }
      admin.initializeApp({ credential: admin.credential.cert(JSON.parse(raw)) });
      this.initialized = true;
    } catch (e) {
      this.logger.warn(`Firebase init failed: ${(e as Error).message}`);
    }
  }

  /**
   * Queue a quiet-hours push for delivery at 07:00 IST. Writes a DEFERRED
   * NotificationLog row first (inbox visibility while the push waits) and
   * threads its id through the job so the worker reconciles it on delivery.
   * Returns false when the queue is unavailable — callers then DROP the
   * non-critical push (quiet hours stay enforced even without Redis).
   */
  private async enqueueDeferred(job: DeferredJob): Promise<boolean> {
    const delay = msUntilNextQuietEndIST(new Date());
    if (!this.deferQueue || delay <= 0) {
      this.logger.debug('[push] cannot queue deferred push (no Redis queue or delay)');
      return false;
    }
    const logId = await this.writeLog({
      userId: job.kind === 'user' ? job.userId : null,
      societyId: job.kind === 'society' ? job.societyId : null,
      notification: job.notification,
      data: job.data,
      status: 'DEFERRED',
    });
    try {
      await rejectAfter(
        this.deferQueue.add(
          'deliver',
          { ...job, logId: logId ?? undefined },
          {
            delay,
            removeOnComplete: { count: 500 },
            removeOnFail: { count: 50 },
          },
        ),
        DEFER_ENQUEUE_TIMEOUT_MS,
      );
    } catch (e) {
      this.logger.warn(`[push] defer queue unavailable: ${(e as Error).message}`);
      if (logId) {
        // The push is dropped (quiet hours enforced) — remove the DEFERRED row
        // so it doesn't linger forever inflating badge counts / the inbox.
        await this.prisma.notificationLog.delete({ where: { id: logId } }).catch(() => undefined);
      }
      return false;
    }
    this.logger.debug(`[push] deferred job=${job.kind} delayMs=${delay}`);
    return true;
  }

  /**
   * All push targets for a user: every Device row UNION the legacy
   * `user.fcmToken` (kept as a migration fallback), de-duplicated. The app
   * type rides along: it picks the APNs topic for an iOS token.
   */
  private async resolveTargets(userId: string): Promise<PushTarget[]> {
    const [devices, user] = await Promise.all([
      this.prisma.device.findMany({ where: { userId }, select: { token: true, appType: true } }),
      this.prisma.user.findUnique({ where: { id: userId }, select: { fcmToken: true } }),
    ]);
    const byToken = new Map<string, PushTarget>();
    for (const d of devices)
      if (d.token) byToken.set(d.token, { token: d.token, appType: d.appType });
    if (user?.fcmToken && !byToken.has(user.fcmToken)) {
      byToken.set(user.fcmToken, { token: user.fcmToken, appType: null });
    }
    return [...byToken.values()];
  }

  /** Targets a configured provider can reach; the rest are in-app only for now. */
  private deliverable(targets: PushTarget[]): { reachable: PushTarget[]; unreachable: string[] } {
    const reachable: PushTarget[] = [];
    const reasons = new Set<string>();
    for (const t of targets) {
      const provider = classifyToken(t.token);
      if (provider === 'apns' && !this.apns) reasons.add('apns:not_configured');
      else if (provider === 'fcm' && !this.initialized) reasons.add('fcm:not_configured');
      else reachable.push(t);
    }
    return { reachable, unreachable: [...reasons] };
  }

  /**
   * Send one notification to a set of targets: Android tokens through one
   * FCM multicast, iOS tokens to Apple directly. Never throws.
   */
  private async deliver(
    targets: PushTarget[],
    notification: PushNotification,
    data: Record<string, string> | undefined,
    opts: { badge?: number } = {},
  ): Promise<DeliveryResult> {
    const result: DeliveryResult = {
      successCount: 0,
      failureCount: 0,
      deadTokens: [],
      errors: [],
      transientFailures: 0,
    };
    const fcmTokens = targets.filter((t) => classifyToken(t.token) === 'fcm').map((t) => t.token);
    const apnsTargets = targets.filter((t) => classifyToken(t.token) === 'apns');

    if (fcmTokens.length) {
      try {
        const message = this.buildMessage(fcmTokens, notification, data, opts);
        const res = await admin.messaging().sendEachForMulticast(message);
        result.successCount += res.successCount;
        result.failureCount += res.failureCount;
        res.responses.forEach((r, i) => {
          if (!r.error) return;
          const code = String((r.error as any)?.errorInfo?.code ?? r.error.code ?? 'unknown');
          result.errors.push(`fcm:${code.replace(/^messaging\//, '')}`);
          if (isDeadTokenError(code, r.error.message)) result.deadTokens.push(fcmTokens[i]);
          else if (FCM_TRANSIENT.test(code)) result.transientFailures += 1;
        });
      } catch (err) {
        const code = (err as any)?.errorInfo?.code || (err as Error).message;
        this.logger.warn(`FCM send failed: ${code}`);
        result.failureCount += fcmTokens.length;
        result.errors.push(`fcm:${String(code).replace(/^messaging\//, '')}`);
        // A thrown multicast is a network or service failure, not a bad token.
        result.transientFailures += fcmTokens.length;
      }
    }

    if (apnsTargets.length && this.apns) {
      const { payload, headers } = toApns(renderPush(notification, data), {
        badge: opts.badge,
        criticalAlerts: this.config.get<string>('APNS_CRITICAL_ALERTS') === 'true',
      });
      const outcomes = await Promise.all(
        apnsTargets.map((t) => this.apns!.send(t.token, t.appType, payload, headers)),
      );
      outcomes.forEach((o, i) => {
        if (o.ok) {
          result.successCount += 1;
          return;
        }
        result.failureCount += 1;
        result.errors.push(o.reason);
        if (o.dead) result.deadTokens.push(apnsTargets[i].token);
        else if (o.transient) result.transientFailures += 1;
      });
    }

    if (result.errors.length) {
      this.logger.warn(
        `[push] ${result.failureCount}/${targets.length} failed: ${summarizeErrors(result.errors)}`,
      );
    }
    return result;
  }

  /**
   * Whether a user has opted out of a given category.
   *
   * Force-on categories and critical messages are never opted out. Otherwise the
   * NotificationPreference table wins; in its absence we fall back to the legacy
   * `user.notificationPrefs` JSON for migration continuity.
   */
  private async isOptedOut(userId: string, notification: PushNotification): Promise<boolean> {
    const { category, critical } = notification;
    if (critical === true) return false;
    if (requiresResponse(notification)) return false;
    if (!category) return false;
    if (isForceOn(category)) return false;

    const pref = await this.prisma.notificationPreference.findUnique({
      where: { userId_category: { userId, category } },
      select: { enabled: true },
    });
    if (pref) return !pref.enabled;

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { notificationPrefs: true },
    });
    const prefs = (user?.notificationPrefs as any) || {};
    return prefs[category] === false;
  }

  /**
   * The FCM multicast message for Android tokens. Shares `renderPush` with the
   * direct-APNs path, so text clamping, channel, priority, collapse tag and
   * gate-prompt expiry are decided once.
   *
   * The `apns` block is kept for parity: an iOS token is now sent to Apple
   * directly (see `deliver`), but FCM would still use it for any iOS token
   * registered through Firebase.
   */
  private buildMessage(
    tokens: string[],
    fullNotification: PushNotification,
    data?: Record<string, string>,
    opts?: { badge?: number },
  ): admin.messaging.MulticastMessage {
    const push = renderPush(fullNotification, data);
    // EMERGENCY uses 'critical' here (needs the critical-alerts entitlement to
    // break through silent mode; harmless otherwise). DELIVERY uses
    // 'time-sensitive', MARKETING stays 'active'.
    const apnsInterruptionLevel = FCM_APNS_LEVEL[push.type];

    const android: admin.messaging.AndroidConfig = {
      priority: push.highPriority ? 'high' : 'normal',
    };
    // De-duplication is done with the notification TAG (a newer push for the
    // same visitor/task replaces the tray entry), NOT `android.collapseKey`:
    // FCM keeps at most 4 distinct collapse keys per device while it is
    // offline or dozing and drops the rest.
    const apnsHeaders: Record<string, string> = {};
    const { tag } = push;
    if (tag) apnsHeaders['apns-collapse-id'] = tag;
    // Time-boxed relevance for gate approval prompts only.
    if (push.expiresAt !== undefined) {
      android.ttl = GATE_PROMPT_TTL_MS;
      apnsHeaders['apns-expiration'] = String(Math.floor(push.expiresAt / 1000));
    }

    const message: admin.messaging.MulticastMessage = { tokens, data: push.data, android };
    const notificationExtras = {
      ...(tag ? { tag } : {}),
      ...(push.imageUrl ? { imageUrl: push.imageUrl } : {}),
      ...(opts?.badge !== undefined ? { notificationCount: opts.badge } : {}),
    };
    const apsCommon = {
      ...(push.apnsCategory ? { category: push.apnsCategory } : {}),
      ...(push.sound ? { sound: push.sound } : {}),
      ...(opts?.badge !== undefined ? { badge: opts.badge } : {}),
      // Group the notification-center stack per Android channel bucket.
      'thread-id': push.channelId,
      'interruption-level': apnsInterruptionLevel,
    };

    if (push.dataOnly) {
      // A backgrounded/killed Android app never gets to run the JS handler for
      // a pure data message in time, so a real tray notification ships
      // alongside the FULL data payload; the foreground client still renders
      // the rich notification + action buttons and dedupes via the tag.
      message.android = {
        ...android,
        notification: {
          channelId: push.channelId,
          title: push.title,
          body: push.body,
          ...notificationExtras,
        },
      };
      message.apns = {
        ...(Object.keys(apnsHeaders).length ? { headers: apnsHeaders } : {}),
        payload: {
          aps: {
            'content-available': 1,
            'mutable-content': 1,
            alert: { title: push.title, body: push.body },
            ...apsCommon,
          },
        },
      };
      return message;
    }

    message.notification = { title: push.title, body: push.body };
    message.android = {
      ...android,
      notification: { channelId: push.channelId, ...notificationExtras },
    };
    message.apns = {
      ...(Object.keys(apnsHeaders).length ? { headers: apnsHeaders } : {}),
      payload: { aps: apsCommon },
    };
    return message;
  }

  /** Delete Device rows + null matching user.fcmToken for the given invalid tokens. */
  private async cleanupInvalidTokens(tokens: string[]): Promise<number> {
    if (!tokens.length) return 0;
    let cleaned = 0;
    const devRes = await this.prisma.device
      .deleteMany({ where: { token: { in: tokens } } })
      .catch(() => null);
    cleaned += devRes?.count || 0;
    const userRes = await this.prisma.user
      .updateMany({ where: { fcmToken: { in: tokens } }, data: { fcmToken: null } })
      .catch(() => null);
    cleaned += userRes?.count || 0;
    return cleaned;
  }

  /**
   * NotificationLog.type — the deep-link key both app inboxes switch on.
   * Prefers the registry category key passed to send(), then the legacy
   * free-form data.type, then the coarse pipeline type.
   */
  private resolveLogType(notification: PushNotification, data?: Record<string, string>): string {
    return (
      notification.category ?? data?.type ?? (notification.critical ? 'EMERGENCY' : 'MARKETING')
    );
  }

  /**
   * Best-effort audit/inbox row; never throws into the send path. Returns the
   * row id (threaded through deferred jobs for reconciliation) or null. When
   * `id` is set, the DEFERRED row written at defer time is updated in place
   * instead of inserting a duplicate.
   */
  private async writeLog(entry: {
    id?: string | null;
    userId?: string | null;
    societyId?: string | null;
    notification: PushNotification;
    data?: Record<string, string>;
    status: 'SENT' | 'FAILED' | 'SKIPPED' | 'DEFERRED' | 'QUEUED';
    /** Why push delivery did not happen, e.g. `apns:BadDeviceToken(production,sandbox)`. */
    error?: string | null;
  }): Promise<string | null> {
    const error = entry.error ? entry.error.slice(0, 500) : null;
    if (entry.id) {
      try {
        await this.prisma.notificationLog.update({
          where: { id: entry.id },
          data: {
            status: entry.status as any,
            sentAt: entry.status === 'SENT' ? new Date() : null,
            error,
          },
        });
        return entry.id;
      } catch {
        /* deferred row vanished — fall through to a fresh insert */
      }
    }
    try {
      const row = await this.prisma.notificationLog.create({
        data: {
          userId: entry.userId ?? null,
          societyId: entry.societyId ?? null,
          category: entry.notification.category ?? 'uncategorized',
          type: this.resolveLogType(entry.notification, entry.data),
          title: entry.notification.title,
          body: entry.notification.body,
          data: (entry.data ?? undefined) as any,
          status: entry.status as any,
          dedupKey: entry.notification.collapseKey ?? null,
          sentAt: entry.status === 'SENT' ? new Date() : null,
          error,
        },
      });
      return row?.id ?? null;
    } catch (e) {
      this.logger.debug(`[push] notification log skipped: ${(e as Error).message}`);
      return null;
    }
  }

  /**
   * Mark a DEFERRED inbox row as SKIPPED when delivery can't proceed (user
   * gone, no tokens, Firebase down, empty fan-out). Both badge queries count
   * status DEFERRED, so leaving the row untouched would inflate every future
   * badge for that user forever and leave a phantom inbox entry.
   */
  private async reconcileDeferredSkipped(deferredLogId?: string): Promise<void> {
    if (!deferredLogId) return;
    await this.prisma.notificationLog
      .update({ where: { id: deferredLogId }, data: { status: 'SKIPPED' as any } })
      .catch(() => undefined);
  }

  /**
   * One inbox row per recipient of a society broadcast — the userId=null
   * summary row never matches the inbox query (it filters on userId).
   * `inAppReason` says why a recipient got it in-app only (`no_device`,
   * `provider_not_configured`), or null when their phone was pushed.
   */
  private async writeRecipientRows(
    societyId: string,
    recipientIds: string[],
    notification: PushNotification,
    data: Record<string, string> | undefined,
    inAppReason: (userId: string) => string | null,
  ): Promise<void> {
    const logType = this.resolveLogType(notification, data);
    const sentAt = new Date();
    for (const idsChunk of chunk(recipientIds, 500)) {
      try {
        await this.prisma.notificationLog.createMany({
          data: idsChunk.map((uid) => ({
            userId: uid,
            societyId,
            category: notification.category ?? 'uncategorized',
            type: logType,
            title: notification.title,
            body: notification.body,
            data: (data ?? undefined) as any,
            status: 'SENT' as any,
            dedupKey: notification.collapseKey ?? null,
            sentAt,
            error: inAppReason(uid),
          })),
        });
      } catch (e) {
        // The inbox row IS the notification for anyone without push.
        this.logger.error(`[push] fan-out inbox rows not written: ${(e as Error).message}`);
      }
    }
  }

  /**
   * Send immediately (quiet-hours and opt-out already honored by caller where needed).
   */
  private async sendNow(
    userId: string,
    notification: PushNotification,
    data?: Record<string, string>,
    deferredLogId?: string,
    attempt = 0,
  ): Promise<PushSendResult> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, phone: true },
    });
    if (!user) {
      await this.reconcileDeferredSkipped(deferredLogId);
      return { ok: false, reason: 'user_not_found' };
    }

    if (await this.isOptedOut(userId, notification)) {
      await this.writeLog({ id: deferredLogId, userId, notification, data, status: 'SKIPPED' });
      return { ok: false, reason: 'opted_out' };
    }

    const targets = await this.resolveTargets(userId);
    if (!targets.length) {
      // No device token does NOT mean "throw the message away": it lands in the
      // in-app inbox and the recipient sees it next time they open the app.
      await this.writeLog({ id: deferredLogId, userId, notification, data, status: 'SENT' });
      return { ok: false, reason: 'no_token', deliveredInApp: true };
    }

    const { reachable, unreachable } = this.deliverable(targets);
    if (!reachable.length) {
      // No configured provider for any of this user's devices (Firebase down,
      // or an iPhone before the APNs key is set). Same as no token: keep it in
      // the inbox, and say why. The tokens are kept — nothing proved them dead.
      await this.writeLog({
        id: deferredLogId,
        userId,
        notification,
        data,
        status: 'SENT',
        error: unreachable.join('; '),
      });
      return {
        ok: false,
        reason: unreachable.includes('fcm:not_configured')
          ? 'firebase_not_initialized'
          : 'provider_not_configured',
        deliveredInApp: true,
      };
    }

    // OS badge = the recipient's unread inbox count. +1 for this push (its log
    // row is written after the send); the DEFERRED row from quiet hours, if
    // any, already represents this push, so exclude it from the count.
    const unread = await this.prisma.notificationLog
      .count({
        where: {
          userId,
          readAt: null,
          status: { in: [...INBOX_VISIBLE_STATUSES] },
          ...(deferredLogId ? { id: { not: deferredLogId } } : {}),
        },
      })
      .catch(() => null);
    const badge = unread === null ? undefined : unread + 1;

    const res = await this.deliver(reachable, notification, data, { badge });
    await this.cleanupInvalidTokens(res.deadTokens);
    const error = [...res.errors, ...unreachable].length
      ? summarizeErrors([...res.errors, ...unreachable])
      : null;

    if (res.successCount > 0) {
      await this.writeLog({ id: deferredLogId, userId, notification, data, status: 'SENT', error });
      return { ok: true };
    }

    // Nothing landed. If the failure was temporary, keep the inbox row QUEUED
    // and book another attempt; it used to be FAILED for good on one hiccup.
    if (res.transientFailures > 0 && this.canRetry(notification, attempt)) {
      const logId = await this.writeLog({
        id: deferredLogId,
        userId,
        notification,
        data,
        status: 'QUEUED',
        error,
      });
      if (logId && (await this.scheduleRetry({ userId, notification, data, logId }, attempt))) {
        return { ok: false, reason: 'retrying', deliveredInApp: true };
      }
      await this.writeLog({ id: logId, userId, notification, data, status: 'FAILED', error });
      return { ok: false, reason: 'all_failed' };
    }

    await this.writeLog({ id: deferredLogId, userId, notification, data, status: 'FAILED', error });
    return { ok: false, reason: 'all_failed' };
  }

  /** Whether another attempt is allowed and still useful. */
  private canRetry(notification: PushNotification, attempt: number): boolean {
    if (!this.deferQueue || attempt >= MAX_RETRIES) return false;
    // A gate prompt is pointless once the visitor has stopped waiting.
    const { expiresAt } = renderPush(notification);
    return expiresAt === undefined || Date.now() + retryDelayMs(notification, attempt) < expiresAt;
  }

  /**
   * Queue the next attempt. The job id is `<logId>:<attempt>`, so a job
   * redelivered by BullMQ, or re-queued by a sweep, never sends twice.
   */
  private async scheduleRetry(
    job: {
      userId: string;
      notification: PushNotification;
      data?: Record<string, string>;
      logId: string;
    },
    attempt: number,
  ): Promise<boolean> {
    if (!this.deferQueue) return false;
    const next = attempt + 1;
    try {
      await rejectAfter(
        this.deferQueue.add(
          'retry',
          { kind: 'retry', ...job, attempt: next } satisfies DeferredJob,
          {
            jobId: `${job.logId}:${next}`,
            delay: retryDelayMs(job.notification, attempt),
            removeOnComplete: { count: 500 },
            removeOnFail: { count: 50 },
          },
        ),
        DEFER_ENQUEUE_TIMEOUT_MS,
      );
      return true;
    } catch (e) {
      this.logger.warn(
        `[push] could not queue a retry for log=${job.logId}: ${(e as Error).message}`,
      );
      return false;
    }
  }

  /**
   * Whether a push must be delivered IMMEDIATELY even during quiet hours.
   * Beyond `critical` (SOS), this covers:
   *   - ACTIONABLE approvals (gate/visitor/delivery) — a guard is physically
   *     waiting at the gate; deferring the resident's approval prompt to 07:00
   *     defeats the entire feature.
   *   - Force-on "always on" categories (e.g. urgent water/power/safety
   *     notices) — these are explicitly not opt-out-able and must not sit in a
   *     defer queue overnight.
   * Ordinary community/marketing pushes still respect quiet hours.
   */
  private isTimeSensitive(notification: PushNotification): boolean {
    if (notification.critical) return true;
    if (requiresResponse(notification)) return true;
    const cat = notification.category ? getCategory(notification.category) : undefined;
    if (cat?.actionable) return true;
    if (notification.category && isForceOn(notification.category)) return true;
    return false;
  }

  /**
   * Whether push delivery is actually possible right now.
   *
   * Exposed because there was no way to tell from outside whether
   * notifications worked at all: FCM init failures are logged once at boot and
   * then swallowed, `/health` returned a bare `{status:'ok'}`, and every
   * `send()` returns `{ok:false}` just as it would for an opted-out user. A
   * system whose primary delivery mechanism can be silently absent needs to
   * say so.
   */
  isConfigured(): boolean {
    return this.initialized || this.apns !== null;
  }

  /** Per-provider status for readiness: FCM reaches Android, APNs reaches iPhones. */
  providerStatus(): {
    fcm: 'up' | 'not_configured';
    apns: 'up' | 'not_configured' | 'disabled' | 'invalid_key';
  } {
    let apns = this.apnsStatus;
    if (this.apns) apns = 'up';
    else if (apns === 'up') apns = 'not_configured';
    return { fcm: this.initialized ? 'up' : 'not_configured', apns };
  }

  /**
   * Book a push for `at`. It goes out through the ordinary `send` path, so
   * opt-outs and quiet hours are applied at delivery time, not booking time.
   *
   * Returns null when there is no Redis queue: the caller must say scheduling
   * is unavailable. (It used to save a Notice that nothing ever sent, and that
   * then appeared on every resident's notice board.)
   */
  async scheduleAt(
    at: Date,
    target: ScheduledTarget,
    notification: PushNotification,
    data?: Record<string, string>,
  ): Promise<{ jobId: string } | null> {
    if (!this.deferQueue) return null;
    const delay = Math.max(0, at.getTime() - Date.now());
    const job: DeferredJob = { kind: 'scheduled', target, notification, data };
    try {
      const added = await rejectAfter(
        this.deferQueue.add('scheduled', job, {
          delay,
          removeOnComplete: { count: 500 },
          removeOnFail: { count: 50 },
        }),
        DEFER_ENQUEUE_TIMEOUT_MS,
      );
      return { jobId: String(added.id) };
    } catch (e) {
      this.logger.warn(`[push] could not schedule push: ${(e as Error).message}`);
      return null;
    }
  }

  private async deliverScheduled(
    target: ScheduledTarget,
    notification: PushNotification,
    data?: Record<string, string>,
  ): Promise<void> {
    if ('societyId' in target) {
      await this.sendToSociety(target.societyId, target.role, notification, data);
      return;
    }
    for (const batch of chunk(target.userIds, SCHEDULED_SEND_CONCURRENCY)) {
      await Promise.allSettled(batch.map((uid) => this.send(uid, notification, data)));
    }
  }

  /** True when quiet-hours deferral can actually hold a push for later. */
  hasDeferQueue(): boolean {
    return this.deferQueue !== null;
  }

  /**
   * Push one user. Never rejects: about thirty callers fire this as
   * `void this.push.send(...)`, several with an empty catch, so a database
   * error here used to vanish. It is logged with context and reported as
   * `reason: 'error'` instead.
   */
  async send(
    userId: string,
    notification: PushNotification,
    data?: Record<string, string>,
  ): Promise<PushSendResult> {
    try {
      return await this.sendUnguarded(userId, notification, data);
    } catch (e) {
      this.logger.error(
        `[push] send failed user=${userId} category=${notification.category ?? '-'}: ${(e as Error).message}`,
      );
      return { ok: false, reason: 'error' };
    }
  }

  private async sendUnguarded(
    userId: string,
    notification: PushNotification,
    data?: Record<string, string>,
  ): Promise<PushSendResult> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, phone: true },
    });
    if (!user) return { ok: false, reason: 'user_not_found' };

    if (await this.isOptedOut(userId, notification)) {
      return { ok: false, reason: 'opted_out' };
    }

    if (!this.isTimeSensitive(notification) && isInQuietHoursIST()) {
      const queued = await this.enqueueDeferred({ kind: 'user', userId, notification, data });
      if (queued) {
        return { ok: true, reason: 'queued_quiet_hours' };
      }
      // Queue unavailable (Redis down / not configured). Dropping a
      // notification is worse than a late-night buzz, and time-sensitive
      // pushes already bypass this path — so fall through to an immediate
      // send rather than losing it entirely.
      this.logger.warn(`[push] quiet-hours queue unavailable, sending immediately user=${userId}`);
      return this.sendNow(userId, notification, data);
    }

    return this.sendNow(userId, notification, data);
  }

  private async sendToSocietyNow(
    societyId: string,
    role: SocietyRoleFilter,
    notification: PushNotification,
    data?: Record<string, string>,
    deferredLogId?: string,
  ): Promise<{ sent: number; failed: number; cleaned: number }> {
    if (deferredLogId) {
      // Idempotency guard: BullMQ redelivers stalled/crashed deferred jobs, and
      // the per-recipient fan-out below has no unique key, so a re-run would
      // duplicate every recipient's inbox row and re-send every push.
      // Atomically claim the DEFERRED summary row; a redelivery finds it
      // already claimed and bails out.
      const claimed = await this.prisma.notificationLog
        .updateMany({
          where: { id: deferredLogId, status: 'DEFERRED' as any },
          data: { status: 'SENT' as any, sentAt: new Date() },
        })
        .catch(() => null);
      if (claimed && claimed.count === 0) {
        this.logger.warn(
          `[push] deferred society fan-out log=${deferredLogId} already claimed; skipping redelivery`,
        );
        return { sent: 0, failed: 0, cleaned: 0 };
      }
    }

    const where: Record<string, unknown> = {
      societyId,
      status: { notIn: [...NON_RECIPIENT_STATUSES] },
    };
    if (Array.isArray(role)) where.role = { in: role };
    else if (role) where.role = role;
    const users = await this.prisma.user.findMany({
      where: where as any,
      select: { id: true, fcmToken: true, notificationPrefs: true },
    });
    if (!users.length) {
      await this.reconcileDeferredSkipped(deferredLogId);
      return { sent: 0, failed: 0, cleaned: 0 };
    }

    // Batch eligibility (no per-user queries — avoids N+1 on a society broadcast).
    const { category } = notification;
    const bypass =
      notification.critical === true ||
      requiresResponse(notification) ||
      !category ||
      isForceOn(category);
    const userIds = users.map((u) => u.id);

    const prefByUser = new Map<string, boolean>();
    if (!bypass && category) {
      const prefRows = await this.prisma.notificationPreference.findMany({
        where: { userId: { in: userIds }, category },
        select: { userId: true, enabled: true },
      });
      for (const p of prefRows) prefByUser.set(p.userId, p.enabled);
    }

    const eligibleIds = new Set<string>();
    for (const u of users) {
      if (bypass) {
        eligibleIds.add(u.id);
        continue;
      }
      const pref = prefByUser.get(u.id);
      const optedOut =
        pref !== undefined ? !pref : ((u.notificationPrefs as any) || {})[category!] === false;
      if (!optedOut) eligibleIds.add(u.id);
    }
    if (!eligibleIds.size) {
      await this.reconcileDeferredSkipped(deferredLogId);
      return { sent: 0, failed: 0, cleaned: 0 };
    }

    const recipientIds = [...eligibleIds];

    // One query for all device tokens of eligible recipients (+ legacy fcmToken),
    // grouped per user so small fan-outs can carry per-recipient badges.
    const devices = await this.prisma.device.findMany({
      where: { userId: { in: recipientIds } },
      select: { userId: true, token: true, appType: true },
    });
    const appTypeByToken = new Map<string, string | null>();
    for (const d of devices) if (d.token) appTypeByToken.set(d.token, d.appType ?? null);
    const tokensByUser = new Map<string, Set<string>>();
    const addToken = (uid: string, token: string | null | undefined) => {
      if (!token) return;
      let set = tokensByUser.get(uid);
      if (!set) tokensByUser.set(uid, (set = new Set()));
      set.add(token);
    };
    for (const d of devices) addToken(d.userId, d.token);
    for (const u of users) if (eligibleIds.has(u.id)) addToken(u.id, u.fcmToken);

    const tokenSet = new Set<string>();
    for (const set of tokensByUser.values()) for (const t of set) tokenSet.add(t);
    const tokens = [...tokenSet];

    // Why a recipient gets this in-app only. Before, a broadcast where nobody
    // held a token — or with no push provider configured — returned early and
    // wrote NO inbox rows, so the message did not exist for anyone.
    const inAppReason = (uid: string): string | null => {
      const userTokens = [...(tokensByUser.get(uid) ?? [])];
      if (!userTokens.length) return 'no_device';
      const { reachable } = this.deliverable(userTokens.map((token) => ({ token })));
      return reachable.length ? null : 'provider_not_configured';
    };
    const reachableTokens = this.deliverable(
      tokens.map((token) => ({ token, appType: appTypeByToken.get(token) ?? null })),
    ).reachable;
    if (!reachableTokens.length) {
      await this.writeRecipientRows(societyId, recipientIds, notification, data, inAppReason);
      await this.writeLog({ id: deferredLogId, societyId, notification, data, status: 'SENT' });
      return { sent: 0, failed: 0, cleaned: 0 };
    }

    let sent = 0;
    let failed = 0;
    let cleaned = 0;

    const dispatch = async (batchTokens: string[], badge?: number) => {
      const { reachable } = this.deliverable(
        batchTokens.map((token) => ({ token, appType: appTypeByToken.get(token) ?? null })),
      );
      failed += batchTokens.length - reachable.length;
      if (!reachable.length) return;
      const res = await this.deliver(reachable, notification, data, { badge });
      sent += res.successCount;
      failed += res.failureCount;
      cleaned += await this.cleanupInvalidTokens(res.deadTokens);
    };

    // Emergencies take the fastest path: no per-recipient badge bookkeeping,
    // every 500-token chunk in flight at once.
    if (notification.critical) {
      await Promise.all(chunk(tokens, 500).map((c) => dispatch(c)));
    } else if (recipientIds.length <= SOCIETY_BADGE_MAX_RECIPIENTS) {
      // Small fan-out: one message per recipient so every device carries its
      // own unread badge. One grouped count query for all recipients (not N).
      const unreadByUser = new Map<string, number>();
      try {
        const grouped = await this.prisma.notificationLog.groupBy({
          by: ['userId'],
          where: {
            userId: { in: recipientIds },
            readAt: null,
            status: { in: [...INBOX_VISIBLE_STATUSES] },
          },
          _count: { _all: true },
        });
        for (const g of grouped) if (g.userId) unreadByUser.set(g.userId, g._count._all);
      } catch (e) {
        this.logger.debug(`[push] badge count skipped: ${(e as Error).message}`);
      }

      const withTokens = recipientIds.filter((uid) => tokensByUser.get(uid)?.size);
      for (const batch of chunk(withTokens, 20)) {
        await Promise.all(
          batch.map((uid) =>
            // +1: the fan-out log row for this push is written after the send.
            dispatch([...tokensByUser.get(uid)!], (unreadByUser.get(uid) ?? 0) + 1),
          ),
        );
      }
    } else {
      // Large broadcast: flat 500-token chunks (FCM hard limit), no badge.
      for (const c of chunk(tokens, 500)) {
        await dispatch(c);
      }
    }

    await this.writeRecipientRows(societyId, recipientIds, notification, data, inAppReason);

    // Society-level audit summary (userId=null → never surfaces in an inbox);
    // reconciles the DEFERRED row when this ran off the quiet-hours queue.
    await this.writeLog({ id: deferredLogId, societyId, notification, data, status: 'SENT' });
    return { sent, failed, cleaned };
  }

  /**
   * Multicast to all users in a society matching the role filter.
   * Splits into 500-token chunks (FCM hard limit).
   */
  async sendToSociety(
    societyId: string,
    role: SocietyRoleFilter,
    notification: PushNotification,
    data?: Record<string, string>,
  ): Promise<{ sent: number; failed: number; cleaned: number; queued?: boolean }> {
    // Never rejects, like `send`: a failure is logged with context instead.
    try {
      return await this.sendToSocietyUnguarded(societyId, role, notification, data);
    } catch (e) {
      this.logger.error(
        `[push] society send failed society=${societyId} role=${JSON.stringify(role)} category=${notification.category ?? '-'}: ${(e as Error).message}`,
      );
      return { sent: 0, failed: 0, cleaned: 0, queued: false };
    }
  }

  private async sendToSocietyUnguarded(
    societyId: string,
    role: SocietyRoleFilter,
    notification: PushNotification,
    data?: Record<string, string>,
  ): Promise<{ sent: number; failed: number; cleaned: number; queued?: boolean }> {
    if (!this.isTimeSensitive(notification) && isInQuietHoursIST()) {
      const ok = await this.enqueueDeferred({
        kind: 'society',
        societyId,
        role,
        notification,
        data,
      });
      if (ok) {
        return { sent: 0, failed: 0, cleaned: 0, queued: true };
      }
      // Queue unavailable (Redis down / not configured). Rather than dropping
      // the broadcast, send it immediately — time-sensitive/urgent broadcasts
      // already bypass this path, so only ordinary community pushes land here
      // and a late-night delivery beats losing it.
      this.logger.warn(
        `[push] quiet-hours queue unavailable, sending broadcast immediately society=${societyId}`,
      );
      const r = await this.sendToSocietyNow(societyId, role, notification, data);
      return { ...r, queued: false };
    }

    const r = await this.sendToSocietyNow(societyId, role, notification, data);
    return { ...r, queued: false };
  }
}

/** `promise`, or a rejection once `ms` have passed — whichever comes first. */
function rejectAfter<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`timed out after ${ms}ms`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

/** `fcm:unavailable ×3; apns:BadDeviceToken(production,sandbox)` — compact, bounded. */
function summarizeErrors(errors: string[]): string {
  const counts = new Map<string, number>();
  for (const e of errors) counts.set(e, (counts.get(e) ?? 0) + 1);
  return [...counts]
    .map(([e, n]) => (n > 1 ? `${e} ×${n}` : e))
    .join('; ')
    .slice(0, 500);
}
