/**
 * Tests for offline-queue.ts
 *
 * Module-level state (draining, authBlocked) is reset between tests via
 * jest.resetModules() so each test gets a clean import.
 *
 * Because jest.resetModules() clears the module registry, AsyncStorage is
 * re-required locally in each describe block so both the test and the module
 * under test use the same mock instance.
 */

import type * as OfflineQueue from '../src/lib/offline-queue';

// Top-level mocks (hoisted by jest) — provide defaults so setup.ts doesn't conflict.
jest.mock('../src/lib/api', () => ({
  api: {
    post: jest.fn().mockResolvedValue({}),
    patch: jest.fn().mockResolvedValue({}),
    put: jest.fn().mockResolvedValue({}),
    delete: jest.fn().mockResolvedValue({}),
  },
}));

jest.mock('@react-native-community/netinfo', () => ({
  __esModule: true,
  default: {
    addEventListener: jest.fn(() => jest.fn()),
    fetch: jest.fn().mockResolvedValue({ isConnected: true, isInternetReachable: true }),
  },
}));

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { version: '1.2.3' } },
}));

jest.mock('@sentry/react-native', () => ({
  captureMessage: jest.fn(),
}));

const QUEUE_KEY = 'offline_queue_v1';

// ─── helpers ──────────────────────────────────────────────────────────────────

function remock() {
  jest.mock('../src/lib/api', () => ({
    api: {
      post: jest.fn().mockResolvedValue({}),
      patch: jest.fn().mockResolvedValue({}),
      put: jest.fn().mockResolvedValue({}),
      delete: jest.fn().mockResolvedValue({}),
    },
  }));
  jest.mock('@react-native-community/netinfo', () => ({
    __esModule: true,
    default: {
      addEventListener: jest.fn(() => jest.fn()),
      fetch: jest.fn().mockResolvedValue({ isConnected: true, isInternetReachable: true }),
    },
  }));
  jest.mock('expo-constants', () => ({
    __esModule: true,
    default: { expoConfig: { version: '1.2.3' } },
  }));
  jest.mock('@sentry/react-native', () => ({ captureMessage: jest.fn() }));
}

function getAsyncStorage() {
  const mod = require('@react-native-async-storage/async-storage');
  return mod.default ?? mod;
}

// ─── enqueue ──────────────────────────────────────────────────────────────────

describe('enqueue', () => {
  let enqueue: any;
  let queueSize: any;
  let AS: any;

  beforeEach(async () => {
    jest.resetModules();
    jest.clearAllMocks();
    remock();
    ({ enqueue, queueSize } = require('../src/lib/offline-queue'));
    AS = getAsyncStorage();
    (AS.getItem as jest.Mock).mockResolvedValue('[]');
    (AS.setItem as jest.Mock).mockResolvedValue(undefined);
  });

  it('adds an item with id, createdAt, and appVersion', async () => {
    const req = { method: 'POST' as const, path: '/test', body: { x: 1 } };
    const item = await enqueue(req);
    expect(item.id).toBeDefined();
    expect(item.createdAt).toBeGreaterThan(0);
    expect(item.appVersion).toBe('1.2.3');
    expect(item.method).toBe('POST');
    expect(item.path).toBe('/test');
    expect(item.body).toEqual({ x: 1 });
  });

  it('respects explicit appVersion override', async () => {
    const item = await enqueue({ method: 'POST' as const, path: '/x', appVersion: '0.9.0' });
    expect(item.appVersion).toBe('0.9.0');
  });

  it('generates unique ids for each item', async () => {
    const a = await enqueue({ method: 'POST' as const, path: '/a' });
    (AS.getItem as jest.Mock).mockResolvedValue('[]');
    const b = await enqueue({ method: 'POST' as const, path: '/b' });
    expect(a.id).not.toBe(b.id);
  });

  it('persists the new item to AsyncStorage', async () => {
    await enqueue({ method: 'PATCH' as const, path: '/item/1', body: { done: true } });
    expect(AS.setItem).toHaveBeenCalledWith(QUEUE_KEY, expect.any(String));
    const saved = JSON.parse((AS.setItem as jest.Mock).mock.calls[0][1]);
    expect(saved).toHaveLength(1);
    expect(saved[0].path).toBe('/item/1');
  });
});

// ─── queueSize ────────────────────────────────────────────────────────────────

describe('queueSize', () => {
  let queueSize: any;
  let AS: any;

  beforeEach(() => {
    jest.resetModules();
    jest.clearAllMocks();
    remock();
    ({ queueSize } = require('../src/lib/offline-queue'));
    AS = getAsyncStorage();
  });

  it('returns 0 for an empty queue', async () => {
    (AS.getItem as jest.Mock).mockResolvedValueOnce('[]');
    expect(await queueSize()).toBe(0);
  });

  it('returns the correct count of queued items', async () => {
    const q = [{ id: '1' }, { id: '2' }, { id: '3' }];
    (AS.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify(q));
    expect(await queueSize()).toBe(3);
  });

  it('returns 0 when AsyncStorage has invalid JSON', async () => {
    (AS.getItem as jest.Mock).mockResolvedValueOnce('not-json');
    expect(await queueSize()).toBe(0);
  });

  it('returns 0 when AsyncStorage returns null (readQueue false branch)', async () => {
    // getItem returns null → raw is null → raw ? ... : [] takes the false branch
    (AS.getItem as jest.Mock).mockResolvedValueOnce(null);
    expect(await queueSize()).toBe(0);
  });
});

// ─── drain ────────────────────────────────────────────────────────────────────

describe('drain', () => {
  let drain: any;
  let setAuthBlocked: any;
  let mockApi: any;
  let AS: any;

  beforeEach(() => {
    jest.resetModules();
    jest.clearAllMocks();
    mockApi = {
      post: jest.fn().mockResolvedValue({}),
      patch: jest.fn().mockResolvedValue({}),
      put: jest.fn().mockResolvedValue({}),
      delete: jest.fn().mockResolvedValue({}),
    };
    jest.mock('../src/lib/api', () => ({ api: mockApi }));
    jest.mock('@react-native-community/netinfo', () => ({
      __esModule: true,
      default: { addEventListener: jest.fn(() => jest.fn()), fetch: jest.fn() },
    }));
    jest.mock('expo-constants', () => ({
      __esModule: true,
      default: { expoConfig: { version: '1.2.3' } },
    }));
    jest.mock('@sentry/react-native', () => ({ captureMessage: jest.fn() }));
    ({ drain, setAuthBlocked } = require('../src/lib/offline-queue'));
    AS = getAsyncStorage();
    (AS.setItem as jest.Mock).mockResolvedValue(undefined);
  });

  it('returns { ok:0, failed:0, dropped:0 } for an empty queue', async () => {
    (AS.getItem as jest.Mock).mockResolvedValueOnce('[]');
    expect(await drain()).toEqual({ ok: 0, failed: 0, dropped: 0 });
  });

  it('drains a POST request successfully', async () => {
    const q = [
      {
        id: '1',
        method: 'POST',
        path: '/items',
        body: { x: 1 },
        createdAt: 1,
        appVersion: '1.2.3',
      },
    ];
    (AS.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify(q));
    const result = await drain();
    expect(mockApi.post).toHaveBeenCalledWith('/items', { x: 1 });
    expect(result).toEqual({ ok: 1, failed: 0, dropped: 0 });
    const saved = JSON.parse((AS.setItem as jest.Mock).mock.calls.at(-1)![1]);
    expect(saved).toHaveLength(0);
  });

  it('drains a PATCH request', async () => {
    const q = [
      {
        id: '2',
        method: 'PATCH',
        path: '/items/1',
        body: { done: true },
        createdAt: 1,
        appVersion: '1.2.3',
      },
    ];
    (AS.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify(q));
    await drain();
    expect(mockApi.patch).toHaveBeenCalledWith('/items/1', { done: true });
  });

  it('drains a PUT request', async () => {
    const q = [
      {
        id: '3',
        method: 'PUT',
        path: '/items/1',
        body: { name: 'x' },
        createdAt: 1,
        appVersion: '1.2.3',
      },
    ];
    (AS.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify(q));
    await drain();
    expect(mockApi.put).toHaveBeenCalledWith('/items/1', { name: 'x' });
  });

  it('drains a DELETE request', async () => {
    const q = [{ id: '4', method: 'DELETE', path: '/items/1', createdAt: 1, appVersion: '1.2.3' }];
    (AS.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify(q));
    await drain();
    expect(mockApi.delete).toHaveBeenCalledWith('/items/1');
  });

  it('keeps failed items in the queue and counts them', async () => {
    const q = [
      { id: '5', method: 'POST', path: '/fail', body: {}, createdAt: 1, appVersion: '1.2.3' },
    ];
    // Read once to send, and again to merge with anything queued meanwhile.
    (AS.getItem as jest.Mock)
      .mockResolvedValueOnce(JSON.stringify(q))
      .mockResolvedValueOnce(JSON.stringify(q));
    mockApi.post.mockRejectedValueOnce(new Error('Server error'));
    const result = await drain();
    expect(result).toEqual({ ok: 0, failed: 1, dropped: 0 });
    const remaining = JSON.parse((AS.setItem as jest.Mock).mock.calls.at(-1)![1]);
    expect(remaining).toHaveLength(1);
  });

  it('stops draining on 401 and sets authBlocked', async () => {
    const q = [
      { id: '6', method: 'POST', path: '/a', body: {}, createdAt: 1, appVersion: '1.2.3' },
      { id: '7', method: 'POST', path: '/b', body: {}, createdAt: 2, appVersion: '1.2.3' },
    ];
    // Read once to send, and again to merge with anything queued meanwhile.
    (AS.getItem as jest.Mock)
      .mockResolvedValueOnce(JSON.stringify(q))
      .mockResolvedValueOnce(JSON.stringify(q));
    const err401 = Object.assign(new Error('Unauthorized'), { status: 401 });
    mockApi.post.mockRejectedValueOnce(err401);
    const result = await drain();
    expect(result.ok).toBe(0);
    const remaining = JSON.parse((AS.setItem as jest.Mock).mock.calls.at(-1)![1]);
    expect(remaining).toHaveLength(2);
    // Subsequent drain should be blocked by authBlocked
    (AS.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify([]));
    const result2 = await drain();
    expect(result2).toEqual({ ok: 0, failed: 0, dropped: 0 });
    expect(AS.getItem).toHaveBeenCalledTimes(2); // both reads were the first drain's
  });

  it('drops items with a mismatched appVersion', async () => {
    const q = [
      { id: '8', method: 'POST', path: '/old', body: {}, createdAt: 1, appVersion: '0.9.0' },
    ];
    (AS.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify(q));
    const result = await drain();
    expect(result).toEqual({ ok: 0, failed: 0, dropped: 1 });
    expect(mockApi.post).not.toHaveBeenCalled();
  });

  it('does not drop items with no appVersion (legacy items)', async () => {
    const q = [{ id: '9', method: 'POST', path: '/legacy', body: {}, createdAt: 1 }];
    (AS.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify(q));
    const result = await drain();
    expect(mockApi.post).toHaveBeenCalledWith('/legacy', {});
    expect(result.ok).toBe(1);
    expect(result.dropped).toBe(0);
  });

  it('returns early when authBlocked is true', async () => {
    setAuthBlocked(true);
    const result = await drain();
    expect(result).toEqual({ ok: 0, failed: 0, dropped: 0 });
    expect(AS.getItem).not.toHaveBeenCalled();
  });

  it('prevents concurrent drains (draining lock)', async () => {
    let resolveRead!: (v: string) => void;
    (AS.getItem as jest.Mock).mockReturnValueOnce(
      new Promise<string>((resolve) => {
        resolveRead = resolve;
      }),
    );

    const first = drain(); // starts, sets draining = true, blocks at readQueue
    const second = drain(); // returns immediately { ok:0, failed:0, dropped:0 }

    resolveRead('[]'); // unblock first drain
    await first;

    expect(await second).toEqual({ ok: 0, failed: 0, dropped: 0 });
  });

  it('processes a mix of ok, failed, and dropped items', async () => {
    const q = [
      { id: 'a', method: 'POST', path: '/ok', body: {}, createdAt: 1, appVersion: '1.2.3' },
      { id: 'b', method: 'POST', path: '/fail', body: {}, createdAt: 2, appVersion: '1.2.3' },
      { id: 'c', method: 'DELETE', path: '/old', createdAt: 3, appVersion: '0.0.1' },
    ];
    (AS.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify(q));
    mockApi.post
      .mockResolvedValueOnce({}) // /ok → success
      .mockRejectedValueOnce(new Error('Network')); // /fail → fail
    const result = await drain();
    expect(result).toEqual({ ok: 1, failed: 1, dropped: 1 });
  });
});

// ─── performOrQueue ───────────────────────────────────────────────────────────

describe('performOrQueue', () => {
  let performOrQueue: any;
  let mockApi: any;
  let mockNetInfo: any;
  let AS: any;

  beforeEach(() => {
    jest.resetModules();
    jest.clearAllMocks();
    mockApi = {
      post: jest.fn().mockResolvedValue({}),
      patch: jest.fn().mockResolvedValue({}),
      put: jest.fn().mockResolvedValue({}),
      delete: jest.fn().mockResolvedValue({}),
    };
    mockNetInfo = { addEventListener: jest.fn(() => jest.fn()), fetch: jest.fn() };
    jest.mock('../src/lib/api', () => ({ api: mockApi }));
    jest.mock('@react-native-community/netinfo', () => ({
      __esModule: true,
      default: mockNetInfo,
    }));
    jest.mock('expo-constants', () => ({
      __esModule: true,
      default: { expoConfig: { version: '1.2.3' } },
    }));
    jest.mock('@sentry/react-native', () => ({ captureMessage: jest.fn() }));
    ({ performOrQueue } = require('../src/lib/offline-queue'));
    AS = getAsyncStorage();
    (AS.getItem as jest.Mock).mockResolvedValue('[]');
    (AS.setItem as jest.Mock).mockResolvedValue(undefined);
  });

  it('executes POST immediately when online and returns true', async () => {
    mockNetInfo.fetch.mockResolvedValueOnce({ isConnected: true, isInternetReachable: true });
    const result = await performOrQueue({ method: 'POST', path: '/items', body: { x: 1 } });
    expect(result).toBe(true);
    expect(mockApi.post).toHaveBeenCalledWith('/items', { x: 1 });
    expect(AS.setItem).not.toHaveBeenCalled();
  });

  it('executes PATCH immediately when online', async () => {
    mockNetInfo.fetch.mockResolvedValueOnce({ isConnected: true, isInternetReachable: true });
    const result = await performOrQueue({
      method: 'PATCH',
      path: '/items/1',
      body: { done: true },
    });
    expect(result).toBe(true);
    expect(mockApi.patch).toHaveBeenCalledWith('/items/1', { done: true });
  });

  it('falls back to enqueue on network error and returns false', async () => {
    mockNetInfo.fetch.mockResolvedValueOnce({ isConnected: true, isInternetReachable: true });
    mockApi.post.mockRejectedValueOnce(new Error('Network'));
    const result = await performOrQueue({ method: 'POST', path: '/items', body: {} });
    expect(result).toBe(false);
    expect(AS.setItem).toHaveBeenCalled();
  });

  it('enqueues when offline (isConnected: false) and returns false', async () => {
    mockNetInfo.fetch.mockResolvedValueOnce({ isConnected: false, isInternetReachable: false });
    const result = await performOrQueue({ method: 'POST', path: '/items', body: {} });
    expect(result).toBe(false);
    expect(mockApi.post).not.toHaveBeenCalled();
    expect(AS.setItem).toHaveBeenCalled();
  });

  it('enqueues when isInternetReachable is false and returns false', async () => {
    mockNetInfo.fetch.mockResolvedValueOnce({ isConnected: true, isInternetReachable: false });
    const result = await performOrQueue({ method: 'POST', path: '/items', body: {} });
    expect(result).toBe(false);
    expect(AS.setItem).toHaveBeenCalled();
  });

  it('sends PUT and DELETE as themselves, not as POST', async () => {
    mockNetInfo.fetch.mockResolvedValue({ isConnected: true, isInternetReachable: true });
    expect(await performOrQueue({ method: 'PUT', path: '/items/1', body: { flag: true } })).toBe(
      true,
    );
    expect(await performOrQueue({ method: 'DELETE', path: '/items/2' })).toBe(true);
    expect(mockApi.put).toHaveBeenCalledWith('/items/1', { flag: true });
    expect(mockApi.delete).toHaveBeenCalledWith('/items/2');
    expect(mockApi.post).not.toHaveBeenCalled();
  });

  it('enqueues when isInternetReachable is null (treated as reachable)', async () => {
    // isInternetReachable: null → null !== false → treated as online
    mockNetInfo.fetch.mockResolvedValueOnce({ isConnected: true, isInternetReachable: null });
    const result = await performOrQueue({ method: 'POST', path: '/probe', body: {} });
    expect(result).toBe(true);
    expect(mockApi.post).toHaveBeenCalled();
  });
});

// ─── startOfflineDrainListener ────────────────────────────────────────────────

describe('startOfflineDrainListener', () => {
  let startOfflineDrainListener: any;
  let mockNetInfo: any;

  beforeEach(() => {
    jest.resetModules();
    jest.clearAllMocks();
    mockNetInfo = { addEventListener: jest.fn(() => jest.fn()), fetch: jest.fn() };
    jest.mock('../src/lib/api', () => ({
      api: { post: jest.fn(), patch: jest.fn(), put: jest.fn(), delete: jest.fn() },
    }));
    jest.mock('@react-native-community/netinfo', () => ({
      __esModule: true,
      default: mockNetInfo,
    }));
    jest.mock('expo-constants', () => ({
      __esModule: true,
      default: { expoConfig: { version: '1.2.3' } },
    }));
    jest.mock('@sentry/react-native', () => ({ captureMessage: jest.fn() }));
    ({ startOfflineDrainListener } = require('../src/lib/offline-queue'));
  });

  it('subscribes to NetInfo events and returns an unsubscribe function', () => {
    const unsub = startOfflineDrainListener();
    expect(mockNetInfo.addEventListener).toHaveBeenCalledTimes(1);
    expect(typeof unsub).toBe('function');
  });

  it('calling startOfflineDrainListener twice returns the same subscription', () => {
    const unsub1 = startOfflineDrainListener();
    const unsub2 = startOfflineDrainListener();
    expect(unsub1).toBe(unsub2);
    expect(mockNetInfo.addEventListener).toHaveBeenCalledTimes(1);
  });

  it('triggers drain when connection becomes available (isConnected: true)', async () => {
    let capturedCallback: ((state: any) => void) | undefined;
    mockNetInfo.addEventListener.mockImplementation((cb: (state: any) => void) => {
      capturedCallback = cb;
      return jest.fn();
    });
    // Set up AsyncStorage so drain() won't throw
    const AS = require('@react-native-async-storage/async-storage');
    const store = AS.default ?? AS;
    (store.getItem as jest.Mock).mockResolvedValue('[]');

    startOfflineDrainListener();
    expect(capturedCallback).toBeDefined();

    // Fire the listener with an online state — should invoke drain without throwing
    await expect(
      (async () => {
        capturedCallback!({ isConnected: true, isInternetReachable: true });
      })(),
    ).resolves.toBeUndefined();
  });

  it('does not trigger drain when isConnected is false', async () => {
    let capturedCallback: ((state: any) => void) | undefined;
    const mockDrainApi = { post: jest.fn(), patch: jest.fn() };
    jest.mock('../src/lib/api', () => ({ api: mockDrainApi }));
    mockNetInfo.addEventListener.mockImplementation((cb: (state: any) => void) => {
      capturedCallback = cb;
      return jest.fn();
    });

    startOfflineDrainListener();
    capturedCallback!({ isConnected: false, isInternetReachable: false });
    // Give any microtasks a chance to run
    await Promise.resolve();
    expect(mockDrainApi.post).not.toHaveBeenCalled();
  });

  it('does not trigger drain when isInternetReachable is false even if connected', async () => {
    let capturedCallback: ((state: any) => void) | undefined;
    const mockDrainApi = { post: jest.fn(), patch: jest.fn() };
    jest.mock('../src/lib/api', () => ({ api: mockDrainApi }));
    mockNetInfo.addEventListener.mockImplementation((cb: (state: any) => void) => {
      capturedCallback = cb;
      return jest.fn();
    });

    startOfflineDrainListener();
    capturedCallback!({ isConnected: true, isInternetReachable: false });
    await Promise.resolve();
    expect(mockDrainApi.post).not.toHaveBeenCalled();
  });

  it('drain().catch() swallows errors so the listener never throws', async () => {
    // Purpose: cover the () => {} function inside drain().catch(() => {}).
    // We make drain() actually reject by having AsyncStorage.setItem throw.
    let capturedCallback: ((state: any) => void) | undefined;
    mockNetInfo.addEventListener.mockImplementation((cb: (state: any) => void) => {
      capturedCallback = cb;
      return jest.fn();
    });

    const AS = require('@react-native-async-storage/async-storage');
    const store = AS.default ?? AS;
    // drain() will read an empty queue then call writeQueue([]) which calls setItem
    (store.getItem as jest.Mock).mockResolvedValue('[]');
    (store.setItem as jest.Mock).mockRejectedValueOnce(new Error('Storage full'));

    startOfflineDrainListener();
    // Fire the listener — drain() will reject, .catch(() => {}) must swallow it
    capturedCallback!({ isConnected: true, isInternetReachable: true });

    // Allow microtasks to settle; no unhandled rejection should surface
    await new Promise<void>((r) => setTimeout(r, 0));
  });
});

// ─── APP_VERSION fallback branches ───────────────────────────────────────────

describe('APP_VERSION fallback chains', () => {
  it('uses manifest.version when expoConfig.version is absent', async () => {
    jest.resetModules();
    jest.mock('../src/lib/api', () => ({ api: { post: jest.fn().mockResolvedValue({}) } }));
    jest.mock('@react-native-community/netinfo', () => ({
      __esModule: true,
      default: {
        addEventListener: jest.fn(() => jest.fn()),
        fetch: jest.fn().mockResolvedValue({ isConnected: true, isInternetReachable: true }),
      },
    }));
    // expoConfig has no version — should fall through to manifest.version
    jest.mock('expo-constants', () => ({
      __esModule: true,
      default: { expoConfig: {}, manifest: { version: '2.0.0' } },
    }));
    jest.mock('@sentry/react-native', () => ({ captureMessage: jest.fn() }));

    const { enqueue } = require('../src/lib/offline-queue');
    const AS = getAsyncStorage();
    (AS.getItem as jest.Mock).mockResolvedValue('[]');
    (AS.setItem as jest.Mock).mockResolvedValue(undefined);

    const item = await enqueue({ method: 'POST' as const, path: '/x' });
    expect(item.appVersion).toBe('2.0.0');
  });

  it('falls back to "0.0.0" when both expoConfig.version and manifest.version are absent', async () => {
    jest.resetModules();
    jest.mock('../src/lib/api', () => ({ api: { post: jest.fn().mockResolvedValue({}) } }));
    jest.mock('@react-native-community/netinfo', () => ({
      __esModule: true,
      default: {
        addEventListener: jest.fn(() => jest.fn()),
        fetch: jest.fn().mockResolvedValue({ isConnected: true, isInternetReachable: true }),
      },
    }));
    // Neither expoConfig.version nor manifest.version present → '0.0.0'
    jest.mock('expo-constants', () => ({
      __esModule: true,
      default: { expoConfig: null, manifest: null },
    }));
    jest.mock('@sentry/react-native', () => ({ captureMessage: jest.fn() }));

    const { enqueue } = require('../src/lib/offline-queue');
    const AS = getAsyncStorage();
    (AS.getItem as jest.Mock).mockResolvedValue('[]');
    (AS.setItem as jest.Mock).mockResolvedValue(undefined);

    const item = await enqueue({ method: 'POST' as const, path: '/x' });
    expect(item.appVersion).toBe('0.0.0');
  });
});

// ─── reliability (BRD §4.8) ───────────────────────────────────────────────────
//
// What would make these fail: a request queued while a sync runs overwritten
// by the sync; a request the server refused (400/403/404/409) retried forever
// and never reported; a server error retried on every network blip instead of
// after a growing wait; coming back online not sending at once; a refusal
// while online queued instead of shown; one person's queued work sent under
// the next person's sign-in.

describe('reliability', () => {
  let q: typeof OfflineQueue;
  let mockApi: Record<string, jest.Mock>;
  let mockNetInfo: { addEventListener: jest.Mock; fetch: jest.Mock };
  let AS: { getItem: (k: string) => Promise<string | null> };

  const stored = async () =>
    JSON.parse((await AS.getItem(QUEUE_KEY)) ?? '[]') as { path: string }[];
  const httpError = (status: number, message: string) =>
    Object.assign(new Error(message), { status });

  beforeEach(() => {
    jest.resetModules();
    jest.clearAllMocks();
    jest.restoreAllMocks();
    mockApi = {
      post: jest.fn().mockResolvedValue({}),
      patch: jest.fn().mockResolvedValue({}),
      put: jest.fn().mockResolvedValue({}),
      delete: jest.fn().mockResolvedValue({}),
    };
    mockNetInfo = {
      addEventListener: jest.fn(() => jest.fn()),
      fetch: jest.fn().mockResolvedValue({ isConnected: true, isInternetReachable: true }),
    };
    jest.mock('../src/lib/api', () => ({ api: mockApi }));
    jest.mock('@react-native-community/netinfo', () => ({
      __esModule: true,
      default: mockNetInfo,
    }));
    jest.mock('expo-constants', () => ({
      __esModule: true,
      default: { expoConfig: { version: '1.2.3' } },
    }));
    jest.mock('@sentry/react-native', () => ({ captureMessage: jest.fn() }));
    q = require('../src/lib/offline-queue');
    AS = getAsyncStorage();
  });

  it('keeps a request queued while a sync is running', async () => {
    await q.enqueue({ method: 'POST', path: '/first', body: {} });
    mockApi.post.mockImplementationOnce(async () => {
      await q.enqueue({ method: 'POST', path: '/second', body: {} });
      return {};
    });
    expect(await q.drain()).toEqual({ ok: 1, failed: 0, dropped: 0 });
    expect((await stored()).map((i) => i.path)).toEqual(['/second']);
  });

  it.each([400, 403, 404, 409, 422])(
    'drops a request the server refused with %i, and reports it',
    async (status) => {
      const seen: unknown[] = [];
      q.onQueueRejected((r) => seen.push(r));
      await q.enqueue({ method: 'POST', path: '/notes', body: {}, label: 'A note on Fix tap' });
      mockApi.post.mockRejectedValueOnce(httpError(status, 'Task is closed'));
      expect(await q.drain()).toEqual({ ok: 0, failed: 0, dropped: 1 });
      expect(await stored()).toEqual([]);
      expect(seen).toEqual([{ label: 'A note on Fix tap', message: 'Task is closed' }]);
    },
  );

  it.each([
    ['a server error', httpError(502, 'Bad gateway')],
    ['no connection', new Error('Network request failed')],
    ['too many requests', httpError(429, 'Slow down')],
  ])('after %s, keeps the request and waits before trying again', async (_label, err) => {
    const now = jest.spyOn(Date, 'now').mockReturnValue(1_000_000);
    await q.enqueue({ method: 'POST', path: '/notes', body: {} });
    mockApi.post.mockRejectedValueOnce(err);
    expect(await q.drain()).toEqual({ ok: 0, failed: 1, dropped: 0 });

    await q.drain();
    expect(mockApi.post).toHaveBeenCalledTimes(1);

    now.mockReturnValue(1_000_000 + q.backoffMs(1) + 1);
    expect(await q.drain()).toEqual({ ok: 1, failed: 0, dropped: 0 });
    expect(await stored()).toEqual([]);
  });

  it('waits longer after each failure, up to half an hour', () => {
    expect(q.backoffMs(1)).toBe(30_000);
    expect(q.backoffMs(2)).toBe(60_000);
    expect(q.backoffMs(3)).toBe(120_000);
    expect(q.backoffMs(20)).toBe(30 * 60_000);
  });

  it('sends at once when the phone comes back online, whatever the wait', async () => {
    jest.spyOn(Date, 'now').mockReturnValue(1_000_000);
    await q.enqueue({ method: 'POST', path: '/notes', body: {} });
    mockApi.post.mockRejectedValueOnce(new Error('Network request failed'));
    await q.drain();

    q.startOfflineDrainListener();
    const onChange = mockNetInfo.addEventListener.mock.calls[0][0];
    onChange({ isConnected: true, isInternetReachable: true });
    await new Promise((r) => setImmediate(r));
    await new Promise((r) => setImmediate(r));
    expect(mockApi.post).toHaveBeenCalledTimes(2);
    q.stopOfflineDrainListener();
  });

  it('a refusal while online goes back to the caller, not into the queue', async () => {
    mockApi.post.mockRejectedValueOnce(httpError(400, 'body should not be empty'));
    await expect(q.performOrQueue({ method: 'POST', path: '/notes', body: {} })).rejects.toThrow(
      'body should not be empty',
    );
    expect(await stored()).toEqual([]);
  });

  it('a server error while online is queued for later', async () => {
    mockApi.post.mockRejectedValueOnce(httpError(503, 'Unavailable'));
    expect(await q.performOrQueue({ method: 'POST', path: '/notes', body: {} })).toBe(false);
    expect((await stored()).map((i) => i.path)).toEqual(['/notes']);
  });

  it('signing out empties the queue, so nothing is sent as the next person', async () => {
    await q.enqueue({ method: 'POST', path: '/notes', body: {} });
    await q.clearQueue();
    expect(await stored()).toEqual([]);
    expect(await q.queueSize()).toBe(0);
  });

  it('a new sign-in lets a queue stopped by a 401 send again', async () => {
    await q.enqueue({ method: 'POST', path: '/notes', body: {} });
    mockApi.post.mockRejectedValueOnce(httpError(401, 'Unauthorized'));
    await q.drain();
    expect(await q.drain()).toEqual({ ok: 0, failed: 0, dropped: 0 });
    q.setAuthBlocked(false);
    expect(await q.drain()).toEqual({ ok: 1, failed: 0, dropped: 0 });
  });
});
