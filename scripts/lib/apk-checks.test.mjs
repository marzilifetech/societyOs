// Run: node --test scripts/lib/apk-checks.test.mjs (also run by `pnpm test:scripts`).
//
// The checks scripts/release-staff-apk.sh runs before a staff APK reaches the
// public download. What would make these fail: an APK over the BRD §4.8 30 MB
// limit going out; an APK signed by any key but the upload key going out
// (Android refuses it as an update, so every guard would have to uninstall);
// the wrong build going out under a version it doesn't carry; latest.json
// pointing anywhere but https, or carrying no checksum for the page to show.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  UPLOAD_KEY_SHA256,
  abiFromApkName,
  assertUploadSigner,
  buildLatestJson,
  checkSize,
  parseBadging,
  parseSignerSha256,
} from './apk-checks.mjs';

const MB = 1024 * 1024;
const SHA_A = 'a'.repeat(64);
const SHA_B = 'b'.repeat(64);

const APKSIGNER_OUT = `Signer #1 certificate DN: CN=Marzi, OU=Mobile, O=Marzi, L=Bengaluru, ST=KA, C=IN
Signer #1 certificate SHA-256 digest: 69bac3df41869b49379a0d15a3697b4605b4e719d73837e1f9f59c4d25394aef
Signer #1 certificate SHA-1 digest: 0123456789abcdef0123456789abcdef01234567
Signer #1 certificate MD5 digest: 0123456789abcdef0123456789abcdef
`;
const KEYTOOL_OUT = `Signer #1:

Certificate #1:
Owner: CN=Marzi, OU=Mobile, O=Marzi, L=Bengaluru, ST=KA, C=IN
Certificate fingerprints:
	 SHA1: 01:23:45:67:89:AB:CD:EF:01:23:45:67:89:AB:CD:EF:01:23:45:67
	 SHA256: 69:BA:C3:DF:41:86:9B:49:37:9A:0D:15:A3:69:7B:46:05:B4:E7:19:D7:38:37:E1:F9:F5:9C:4D:25:39:4A:EF
Signature algorithm name: SHA384withRSA
`;
const DEBUG_KEY_OUT =
  'Signer #1 certificate SHA-256 digest: fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c\n';

// ── size ────────────────────────────────────────────────────────────────

test('accepts an APK just under 30 MB', () => {
  assert.equal(checkSize(30 * MB - 1), 30 * MB - 1);
});

test('rejects an APK over 30 MB, saying how big it is', () => {
  assert.throws(() => checkSize(30 * MB + 1), /30\.0 MB.*limit is 30 MB/);
  assert.throws(() => checkSize(41 * MB), /41\.0 MB/);
});

test('rejects a size that is not a positive whole number of bytes', () => {
  for (const bad of [0, -1, Number.NaN, 1.5, '12']) {
    assert.throws(() => checkSize(bad), /size/i, String(bad));
  }
});

// ── signer ──────────────────────────────────────────────────────────────

test('parses the SHA-256 from apksigner --print-certs output', () => {
  assert.equal(parseSignerSha256(APKSIGNER_OUT), UPLOAD_KEY_SHA256);
});

test('parses the SHA-256 from keytool -printcert output', () => {
  assert.equal(parseSignerSha256(KEYTOOL_OUT), UPLOAD_KEY_SHA256);
});

test('an unsigned APK (no SHA-256 in the output) is an error', () => {
  assert.throws(() => parseSignerSha256('DOES NOT VERIFY\n'), /no SHA-256/i);
});

test('two different signers is an error, not a pick of the first', () => {
  assert.throws(
    () => parseSignerSha256(APKSIGNER_OUT + DEBUG_KEY_OUT.replace('#1', '#2')),
    /more than one signer/i,
  );
});

test('the upload key passes the signer check', () => {
  assert.doesNotThrow(() => assertUploadSigner(APKSIGNER_OUT));
});

test("rejects a signer that isn't the upload key, naming both", () => {
  assert.throws(
    () => assertUploadSigner(DEBUG_KEY_OUT),
    (err) =>
      /not the upload key/i.test(err.message) &&
      err.message.includes('FA:C6:17:45') &&
      err.message.includes('69:BA:C3:DF'),
  );
});

// ── badging ─────────────────────────────────────────────────────────────

test('reads package, versionCode and versionName from aapt2 badging', () => {
  const out =
    "package: name='com.marzi.staff' versionCode='15' versionName='1.0.12' platformBuildVersionName='16'\nsdkVersion:'24'\n";
  assert.deepEqual(parseBadging(out), {
    packageName: 'com.marzi.staff',
    versionCode: 15,
    versionName: '1.0.12',
  });
});

test('badging without a package line is an error', () => {
  assert.throws(() => parseBadging("sdkVersion:'24'\n"), /package line/i);
});

// ── ABI from the file Gradle wrote ──────────────────────────────────────

test('reads the ABI from the split APK name Gradle writes', () => {
  assert.equal(abiFromApkName('app-arm64-v8a-release.apk'), 'arm64-v8a');
  assert.equal(abiFromApkName('/x/y/app-armeabi-v7a-release.apk'), 'armeabi-v7a');
});

test('an APK name with no known ABI is an error (a universal APK must not ship)', () => {
  assert.throws(() => abiFromApkName('app-release.apk'), /ABI/);
  assert.throws(() => abiFromApkName('app-x86_64-release.apk'), /ABI/);
});

// ── latest.json ─────────────────────────────────────────────────────────

const BASE = 'https://downloads.example.in/staff';
const FILES = [
  { abi: 'arm64-v8a', name: 'marzi-staff-1.0.12-15-arm64-v8a.apk', bytes: 24 * MB, sha256: SHA_A },
  {
    abi: 'armeabi-v7a',
    name: 'marzi-staff-1.0.12-15-armeabi-v7a.apk',
    bytes: 21 * MB,
    sha256: SHA_B,
  },
];

function latest(overrides = {}) {
  return buildLatestJson({
    versionName: '1.0.12',
    versionCode: 15,
    publishedAt: '2026-12-13T12:00:00.000Z',
    baseUrl: BASE,
    files: FILES,
    ...overrides,
  });
}

test('latest.json has versionName, versionCode, and url, bytes and sha256 per ABI', () => {
  assert.deepEqual(latest(), {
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
  });
});

test('a trailing slash on the base url does not double up', () => {
  assert.match(latest({ baseUrl: `${BASE}/` }).files['arm64-v8a'].url, /\/staff\/1\.0\.12-15\//);
});

test('https urls only', () => {
  assert.throws(() => latest({ baseUrl: 'http://downloads.example.in/staff' }), /https/);
  assert.throws(() => latest({ baseUrl: 'ftp://downloads.example.in/staff' }), /https/);
  assert.throws(() => latest({ baseUrl: 'not a url' }), /https/);
});

test('every file needs a 64-character hex sha256', () => {
  for (const sha256 of [undefined, '', 'abc', 'g'.repeat(64), SHA_A.toUpperCase().slice(1)]) {
    assert.throws(
      () => latest({ files: [{ ...FILES[0], sha256 }, FILES[1]] }),
      /sha256/,
      String(sha256),
    );
  }
});

test('the arm64 file is required — it is what the download button gets', () => {
  assert.throws(() => latest({ files: [FILES[1]] }), /arm64-v8a/);
});

test('an ABI listed twice is an error', () => {
  assert.throws(() => latest({ files: [FILES[0], FILES[0]] }), /twice/);
});

test('an unknown ABI is an error', () => {
  assert.throws(() => latest({ files: [FILES[0], { ...FILES[1], abi: 'x86_64' }] }), /ABI/);
});

test('versionCode must be a positive integer and versionName x.y.z', () => {
  assert.throws(() => latest({ versionCode: 0 }), /versionCode/);
  assert.throws(() => latest({ versionCode: '15' }), /versionCode/);
  assert.throws(() => latest({ versionName: '1.0' }), /versionName/);
});

test('a file over the size limit cannot be published', () => {
  assert.throws(() => latest({ files: [{ ...FILES[0], bytes: 31 * MB }, FILES[1]] }), /30 MB/);
});
