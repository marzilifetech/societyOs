import { describe, expect, it, vi } from 'vitest';

import {
  STAFF_APK_LATEST_URL,
  fetchLatest,
  formatMb,
  parseLatest,
  STAFF_APK_REVALIDATE_S,
} from '@/lib/staff-app-release';

// latest.json is written by scripts/lib/apk-checks.mjs (buildLatestJson) and
// read here, by the public /staff-app download page. What would make these
// fail: the page offering a file from a host other than the one latest.json
// came from, over http, or without the checksum it shows; the page breaking
// (instead of saying "unavailable") when latest.json is missing or garbled.

const LATEST_URL = 'https://downloads.example.in/staff/latest.json';
const SHA_A = 'a'.repeat(64);
const SHA_B = 'b'.repeat(64);
const MB = 1024 * 1024;

function doc(overrides: Record<string, unknown> = {}) {
  return {
    app: 'com.marzi.staff',
    versionName: '1.0.12',
    versionCode: 15,
    publishedAt: '2026-12-13T12:00:00.000Z',
    files: {
      'arm64-v8a': {
        url: 'https://downloads.example.in/staff/1.0.12-15/marzi-staff-1.0.12-15-arm64-v8a.apk',
        bytes: 24 * MB,
        sha256: SHA_A,
      },
      'armeabi-v7a': {
        url: 'https://downloads.example.in/staff/1.0.12-15/marzi-staff-1.0.12-15-armeabi-v7a.apk',
        bytes: 21 * MB,
        sha256: SHA_B,
      },
    },
    ...overrides,
  };
}

function withArm64(file: Record<string, unknown>) {
  const d = doc();
  return { ...d, files: { ...d.files, 'arm64-v8a': { ...d.files['arm64-v8a'], ...file } } };
}

describe('parseLatest', () => {
  it('reads the version and both files', () => {
    expect(parseLatest(doc(), LATEST_URL)).toEqual({
      ok: true,
      release: {
        versionName: '1.0.12',
        versionCode: 15,
        publishedAt: '2026-12-13T12:00:00.000Z',
        arm64: doc().files['arm64-v8a'],
        armv7: doc().files['armeabi-v7a'],
      },
    });
  });

  it('the older-phone file is optional', () => {
    const d = doc();
    const result = parseLatest({ ...d, files: { 'arm64-v8a': d.files['arm64-v8a'] } }, LATEST_URL);
    expect(result.ok && result.release.armv7).toBeUndefined();
  });

  it('rejects a file served over http', () => {
    const result = parseLatest(
      withArm64({ url: 'http://downloads.example.in/staff/x.apk' }),
      LATEST_URL,
    );
    expect(result).toEqual({ ok: false, reason: expect.stringMatching(/https/) });
  });

  it('rejects a file on another host than latest.json', () => {
    const result = parseLatest(
      withArm64({ url: 'https://evil.example.com/staff/x.apk' }),
      LATEST_URL,
    );
    expect(result).toEqual({ ok: false, reason: expect.stringMatching(/host/) });
  });

  it('rejects a missing or malformed checksum', () => {
    for (const sha256 of [undefined, '', 'abc', 'G'.repeat(64)]) {
      expect(parseLatest(withArm64({ sha256 }), LATEST_URL)).toEqual({
        ok: false,
        reason: expect.stringMatching(/sha256/),
      });
    }
  });

  it('rejects a document with no arm64 file', () => {
    const d = doc();
    const result = parseLatest(
      { ...d, files: { 'armeabi-v7a': d.files['armeabi-v7a'] } },
      LATEST_URL,
    );
    expect(result).toEqual({ ok: false, reason: expect.stringMatching(/arm64/) });
  });

  it("rejects another app's document, a bad version, and non-objects", () => {
    expect(parseLatest(doc({ app: 'com.marzi.resident' }), LATEST_URL).ok).toBe(false);
    expect(parseLatest(doc({ versionCode: '15' }), LATEST_URL).ok).toBe(false);
    expect(parseLatest(doc({ versionName: 'latest' }), LATEST_URL).ok).toBe(false);
    expect(parseLatest(null, LATEST_URL).ok).toBe(false);
    expect(parseLatest('nope', LATEST_URL).ok).toBe(false);
  });
});

describe('formatMb', () => {
  it('shows megabytes to one decimal', () => {
    expect(formatMb(24 * MB)).toBe('24.0 MB');
    expect(formatMb(Math.round(21.47 * MB))).toBe('21.5 MB');
  });
});

describe('fetchLatest', () => {
  const ok = (body: unknown) =>
    vi.fn().mockResolvedValue({ ok: true, status: 200, json: () => Promise.resolve(body) });

  it('fetches latest.json, revalidating every 5 minutes, and parses it', async () => {
    const fetchImpl = ok(doc());
    const result = await fetchLatest(LATEST_URL, fetchImpl);
    expect(fetchImpl).toHaveBeenCalledWith(LATEST_URL, {
      next: { revalidate: STAFF_APK_REVALIDATE_S },
    });
    expect(STAFF_APK_REVALIDATE_S).toBe(300);
    expect(result.ok && result.release.versionCode).toBe(15);
  });

  it('no configured url → unavailable, and nothing is fetched', async () => {
    const fetchImpl = vi.fn();
    expect(await fetchLatest(null, fetchImpl)).toEqual({ ok: false, reason: 'not configured' });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('a 404 → unavailable', async () => {
    const fetchImpl = vi.fn().mockResolvedValue({ ok: false, status: 404, json: vi.fn() });
    expect(await fetchLatest(LATEST_URL, fetchImpl)).toEqual({ ok: false, reason: 'HTTP 404' });
  });

  it('a network failure or bad JSON → unavailable, not a thrown error', async () => {
    const down = vi.fn().mockRejectedValue(new Error('ENOTFOUND'));
    expect(await fetchLatest(LATEST_URL, down)).toEqual({ ok: false, reason: 'ENOTFOUND' });
    const garbled = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.reject(new SyntaxError('Unexpected token')),
    });
    expect(await fetchLatest(LATEST_URL, garbled)).toEqual({
      ok: false,
      reason: 'Unexpected token',
    });
  });

  it('an invalid document → unavailable with the reason', async () => {
    const result = await fetchLatest(LATEST_URL, ok(doc({ app: 'other' })));
    expect(result.ok).toBe(false);
  });
});

describe('STAFF_APK_LATEST_URL', () => {
  // The public bucket the release script uploads to (scripts/release-staff-apk.sh,
  // STAFF_APK_BUCKET=marzi-staff-downloads). The page reads only this file, and
  // only trusts APKs on the same host.
  it('is latest.json on the public staff download bucket, over https', () => {
    expect(STAFF_APK_LATEST_URL).toBe(
      'https://marzi-staff-downloads.s3.ap-south-1.amazonaws.com/staff/latest.json',
    );
  });
});
