/**
 * The staff app's direct-download release, as the public /staff-app page
 * reads it: latest.json, written by scripts/lib/apk-checks.mjs and uploaded
 * by scripts/release-staff-apk.sh, next to the APKs it names.
 *
 * Everything that would make the page offer the wrong file is refused here:
 * http, a file on another host than latest.json itself, a missing checksum,
 * another app's document. A refusal is a value, never a throw — the page
 * then says "Download unavailable" and offers Play.
 */

export type StaffApkFile = { url: string; bytes: number; sha256: string };

export type StaffRelease = {
  versionName: string;
  versionCode: number;
  publishedAt?: string;
  /** Today's phones — the big button. */
  arm64: StaffApkFile;
  /** Older 32-bit phones — the "Older phone?" link. */
  armv7?: StaffApkFile;
};

export type LatestResult = { ok: true; release: StaffRelease } | { ok: false; reason: string };

/**
 * Where latest.json lives: the public staff download bucket (S3, Marzi
 * account, ap-south-1; public read on staff/* only). Set to null to take the
 * download offline — the page then says "Download unavailable" and offers
 * Play. A constant, not an env var: Amplify's SSR runtime does not see
 * console env vars unless the build writes them out, and this is not a secret.
 */
export const STAFF_APK_LATEST_URL: string | null =
  'https://marzi-staff-downloads.s3.ap-south-1.amazonaws.com/staff/latest.json';

/** The page re-reads latest.json at most this often (seconds). */
export const STAFF_APK_REVALIDATE_S = 300;

export const PLAY_STORE_URL = 'https://play.google.com/store/apps/details?id=com.marzi.staff';

/** The page's own address, for its QR code. */
export const STAFF_APP_PAGE_URL = 'https://society-admin-dev.marzitech.in/staff-app';

const APP_ID = 'com.marzi.staff';

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function readFile(raw: unknown, abi: string, host: string): StaffApkFile | string {
  if (!isRecord(raw)) return `${abi}: not an object`;
  const { url, bytes, sha256 } = raw;
  if (typeof url !== 'string') return `${abi}: no url`;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return `${abi}: url is not a URL`;
  }
  if (parsed.protocol !== 'https:') return `${abi}: url must be https`;
  if (parsed.host !== host) return `${abi}: url is on host ${parsed.host}, not ${host}`;
  if (typeof bytes !== 'number' || !Number.isInteger(bytes) || bytes <= 0) {
    return `${abi}: bytes must be a positive integer`;
  }
  if (typeof sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(sha256)) {
    return `${abi}: sha256 must be 64 lowercase hex characters`;
  }
  return { url, bytes, sha256 };
}

/** Validates a latest.json document fetched from `latestUrl`. */
export function parseLatest(raw: unknown, latestUrl: string): LatestResult {
  const fail = (reason: string): LatestResult => ({ ok: false, reason });
  if (!isRecord(raw)) return fail('not a JSON object');
  if (raw.app !== APP_ID) return fail(`app is ${String(raw.app)}, not ${APP_ID}`);
  const { versionName, versionCode, publishedAt, files } = raw;
  if (typeof versionName !== 'string' || !/^\d+\.\d+\.\d+$/.test(versionName)) {
    return fail('versionName must look like 1.0.12');
  }
  if (typeof versionCode !== 'number' || !Number.isInteger(versionCode) || versionCode <= 0) {
    return fail('versionCode must be a positive integer');
  }
  if (!isRecord(files)) return fail('no files');
  if (!files['arm64-v8a']) return fail('no arm64-v8a file');

  const { host } = new URL(latestUrl);
  const arm64 = readFile(files['arm64-v8a'], 'arm64-v8a', host);
  if (typeof arm64 === 'string') return fail(arm64);
  let armv7: StaffApkFile | undefined;
  if (files['armeabi-v7a'] !== undefined) {
    const f = readFile(files['armeabi-v7a'], 'armeabi-v7a', host);
    if (typeof f === 'string') return fail(f);
    armv7 = f;
  }

  return {
    ok: true,
    release: {
      versionName,
      versionCode,
      ...(typeof publishedAt === 'string' ? { publishedAt } : {}),
      arm64,
      ...(armv7 ? { armv7 } : {}),
    },
  };
}

export function formatMb(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

type FetchLike = (
  url: string,
  init: { next: { revalidate: number } },
) => Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }>;

/** Fetches and validates latest.json. Never throws. */
export async function fetchLatest(
  latestUrl: string | null,
  fetchImpl: FetchLike = fetch as unknown as FetchLike,
): Promise<LatestResult> {
  if (!latestUrl) return { ok: false, reason: 'not configured' };
  try {
    const res = await fetchImpl(latestUrl, { next: { revalidate: STAFF_APK_REVALIDATE_S } });
    if (!res.ok) return { ok: false, reason: `HTTP ${res.status}` };
    return parseLatest(await res.json(), latestUrl);
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : String(err) };
  }
}
