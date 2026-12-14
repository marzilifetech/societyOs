import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import Constants from 'expo-constants';

import { api } from './api';

const QUEUE_KEY = 'offline_queue_v1';
const APP_VERSION =
  (Constants?.expoConfig?.version as string | undefined) ??
  (Constants?.manifest as { version?: string } | undefined)?.version ??
  '0.0.0';

export type QueuedMethod = 'POST' | 'PATCH' | 'PUT' | 'DELETE';

export interface QueuedRequest {
  id: string;
  method: QueuedMethod;
  path: string;
  body?: unknown;
  createdAt: number;
  // O5: app-version stamp; mismatched payloads dropped on resume.
  appVersion?: string;
  /** What the person would call it — "A note on Fix tap" — for a refusal message. */
  label?: string;
  /** Failed sends so far, and when the next try is due (ms since epoch). */
  attempts?: number;
  nextAttemptAt?: number;
}

type NewRequest = Omit<QueuedRequest, 'id' | 'createdAt' | 'attempts' | 'nextAttemptAt'>;

/** A queued request the server refused for good, for the person to hear about. */
export interface QueueRejection {
  label?: string;
  message: string;
}

const FIRST_BACKOFF_MS = 30_000;
const MAX_BACKOFF_MS = 30 * 60_000;

/** The wait before try number `attempts + 1`: 30 s, doubling, at most 30 min. */
export function backoffMs(attempts: number): number {
  return Math.min(FIRST_BACKOFF_MS * 2 ** Math.max(0, attempts - 1), MAX_BACKOFF_MS);
}

/**
 * A refusal that will never succeed however often it is sent: a 4xx other
 * than 401 (sign in again), 408 (timeout) and 429 (slow down). No status at
 * all is a network failure, and 5xx is the server's trouble — both retried.
 */
function isPermanent(err: unknown): boolean {
  const status = (err as { status?: unknown } | null)?.status;
  return (
    typeof status === 'number' &&
    status >= 400 &&
    status < 500 &&
    status !== 401 &&
    status !== 408 &&
    status !== 429
  );
}

function messageOf(err: unknown): string {
  return err instanceof Error && err.message ? err.message : 'The server refused it.';
}

let authBlocked = false;
/** Set by a 401 during a drain; cleared by the auth store on a new sign-in. */
export function setAuthBlocked(v: boolean) {
  authBlocked = v;
}

const rejectionListeners = new Set<(r: QueueRejection) => void>();
/** Hear about each queued request the server refused for good. Returns unsubscribe. */
export function onQueueRejected(listener: (r: QueueRejection) => void): () => void {
  rejectionListeners.add(listener);
  return () => {
    rejectionListeners.delete(listener);
  };
}

function report(item: QueuedRequest, err: unknown) {
  const rejection = { label: item.label, message: messageOf(err) };
  console.warn('[offline-queue] dropped a request the server refused', item.path, rejection);
  for (const listener of rejectionListeners) listener(rejection);
}

/**
 * Every read-modify-write of the stored queue runs one at a time. Network
 * calls never run under it, so an enqueue during a drain waits only for a
 * storage write, never for the server.
 */
let storageChain: Promise<unknown> = Promise.resolve();
function withStorage<T>(fn: () => Promise<T>): Promise<T> {
  const run = storageChain.then(fn, fn);
  storageChain = run.catch(() => undefined);
  return run;
}

async function readQueue(): Promise<QueuedRequest[]> {
  const raw = await AsyncStorage.getItem(QUEUE_KEY);
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as QueuedRequest[]) : [];
  } catch (err) {
    // A corrupt queue cannot be replayed; starting empty beats never syncing.
    console.warn('[offline-queue] stored queue unreadable, starting empty', err);
    return [];
  }
}

async function writeQueue(q: QueuedRequest[]) {
  await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(q));
}

export function enqueue(req: NewRequest): Promise<QueuedRequest> {
  const item: QueuedRequest = {
    ...req,
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: Date.now(),
    appVersion: req.appVersion ?? APP_VERSION,
  };
  return withStorage(async () => {
    const q = await readQueue();
    q.push(item);
    await writeQueue(q);
    return item;
  });
}

/** Forget everything queued — on sign-out, so none of it is sent as the next person. */
export function clearQueue(): Promise<void> {
  return withStorage(() => AsyncStorage.removeItem(QUEUE_KEY));
}

async function send(req: Pick<QueuedRequest, 'method' | 'path' | 'body'>) {
  switch (req.method) {
    case 'POST':
      await api.post(req.path, req.body);
      break;
    case 'PATCH':
      await api.patch(req.path, req.body);
      break;
    // These used to fall through to POST — the wrong handler, or a 404.
    case 'PUT':
      await api.put(req.path, req.body);
      break;
    case 'DELETE':
      await api.delete(req.path);
      break;
  }
}

function reportVersionDrop(item: QueuedRequest) {
  try {
    // Sentry may not be configured yet at module import.
    const Sentry = require('@sentry/react-native');
    Sentry?.captureMessage?.('offline-queue: dropped mismatched-version item', {
      level: 'warning',
      tags: { from: item.appVersion, current: APP_VERSION },
    });
  } catch (err) {
    console.warn('[offline-queue] could not report a dropped item', err);
  }
}

let draining = false;

/**
 * Send what is queued, oldest first. A request sent, or refused for good, or
 * queued by another app version leaves the queue; one that failed for now
 * stays, due again after {@link backoffMs}. `ignoreBackoff` (coming back
 * online) tries everything at once. Requests queued while this runs are kept.
 */
export async function drain(
  opts: { ignoreBackoff?: boolean } = {},
): Promise<{ ok: number; failed: number; dropped: number }> {
  if (draining) return { ok: 0, failed: 0, dropped: 0 };
  // O4: don't drain when auth is blocked (e.g. cached 401 — wait for re-auth).
  if (authBlocked) return { ok: 0, failed: 0, dropped: 0 };
  draining = true;
  let ok = 0;
  let failed = 0;
  let dropped = 0;
  try {
    const snapshot = await withStorage(readQueue);
    const done = new Set<string>();
    const updated = new Map<string, QueuedRequest>();
    const now = Date.now();
    for (const item of snapshot) {
      // O5: drop payloads queued by a different (older) app version.
      if (item.appVersion && item.appVersion !== APP_VERSION) {
        dropped++;
        done.add(item.id);
        reportVersionDrop(item);
        continue;
      }
      if (!opts.ignoreBackoff && item.nextAttemptAt && item.nextAttemptAt > now) continue;
      try {
        await send(item);
        ok++;
        done.add(item.id);
      } catch (e: unknown) {
        // O4: stop on 401 — this and everything after stay until re-auth.
        if ((e as { status?: unknown } | null)?.status === 401) {
          authBlocked = true;
          break;
        }
        if (isPermanent(e)) {
          dropped++;
          done.add(item.id);
          report(item, e);
          continue;
        }
        failed++;
        const attempts = (item.attempts ?? 0) + 1;
        updated.set(item.id, {
          ...item,
          attempts,
          nextAttemptAt: Date.now() + backoffMs(attempts),
        });
      }
    }
    // Merge with what is stored now, so a request enqueued meanwhile survives.
    await withStorage(async () => {
      const current = await readQueue();
      await writeQueue(current.filter((i) => !done.has(i.id)).map((i) => updated.get(i.id) ?? i));
    });
  } finally {
    draining = false;
  }
  if (failed > 0) scheduleRetry();
  return { ok, failed, dropped };
}

let unsubscribe: (() => void) | null = null;
let retryTimer: ReturnType<typeof setTimeout> | null = null;

function drainQuietly(opts?: { ignoreBackoff?: boolean }) {
  drain(opts).catch((err: unknown) => console.warn('[offline-queue] drain failed', err));
}

/** While the listener runs, try again when the earliest backoff is due. */
function scheduleRetry() {
  if (!unsubscribe) return;
  if (retryTimer) clearTimeout(retryTimer);
  void withStorage(readQueue).then((q) => {
    const due = q.map((i) => i.nextAttemptAt ?? 0).filter((t) => t > 0);
    if (!due.length || !unsubscribe) return;
    retryTimer = setTimeout(
      () => {
        retryTimer = null;
        drainQuietly();
      },
      Math.max(1_000, Math.min(...due) - Date.now()),
    );
  });
}

export function startOfflineDrainListener() {
  if (unsubscribe) return unsubscribe;
  const off = NetInfo.addEventListener((state) => {
    // Back online: everything is worth a try now, whatever the wait.
    if (state.isConnected && state.isInternetReachable !== false) {
      drainQuietly({ ignoreBackoff: true });
    }
  });
  unsubscribe = () => {
    off();
    unsubscribe = null;
    if (retryTimer) clearTimeout(retryTimer);
    retryTimer = null;
  };
  return unsubscribe;
}

export function stopOfflineDrainListener() {
  unsubscribe?.();
}

export async function queueSize(): Promise<number> {
  const q = await withStorage(readQueue);
  return q.length;
}

/**
 * Send now if online; otherwise — or if the network or the server fails —
 * queue it and resolve false. A refusal (4xx) is not queued: it is thrown,
 * for the screen to show, since sending it again cannot help.
 */
export async function performOrQueue(req: NewRequest): Promise<boolean> {
  const state = await NetInfo.fetch();
  if (state.isConnected && state.isInternetReachable !== false) {
    try {
      await send(req);
      return true;
    } catch (err) {
      if (isPermanent(err) || (err as { status?: unknown } | null)?.status === 401) throw err;
      await enqueue(req);
      return false;
    }
  }
  await enqueue(req);
  return false;
}
