#!/usr/bin/env node
/**
 * The checks a staff APK passes before it reaches the public download page
 * (apps/admin-web /staff-app), and the latest.json that page reads.
 *
 * Library: pure functions, tested by apk-checks.test.mjs.
 * CLI (used by scripts/release-staff-apk.sh):
 *
 *   node scripts/lib/apk-checks.mjs stage \
 *     --version-name 1.0.12 --version-code 15 \
 *     --base-url https://<bucket host>/staff --out-dir <dir> \
 *     app-arm64-v8a-release.apk app-armeabi-v7a-release.apk
 *
 * For each APK: the signer must be the upload key, the badging must say
 * com.marzi.staff at that version, the size must be under 30 MB. Each APK is
 * copied to <dir>/<versionName>-<versionCode>/marzi-staff-…-<abi>.apk and
 * <dir>/latest.json is written last. Nothing is uploaded here.
 *
 * Needs apksigner and aapt2: $ANDROID_BUILD_TOOLS, or the newest
 * $ANDROID_HOME/build-tools/* (default ~/Library/Android/sdk).
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  copyFileSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

/** The Play upload key every Marzi Android build is signed with. */
export const UPLOAD_KEY_SHA256 =
  '69:BA:C3:DF:41:86:9B:49:37:9A:0D:15:A3:69:7B:46:05:B4:E7:19:D7:38:37:E1:F9:F5:9C:4D:25:39:4A:EF';

/** BRD §4.8: the staff app download stays under 30 MB. */
export const MAX_APK_BYTES = 30 * 1024 * 1024;

export const APP_ID = 'com.marzi.staff';
export const ABIS = ['arm64-v8a', 'armeabi-v7a'];

const mb = (bytes) => `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

/** Returns `bytes` when it is a size under the limit; throws otherwise. */
export function checkSize(bytes, limit = MAX_APK_BYTES) {
  if (typeof bytes !== 'number' || !Number.isInteger(bytes) || bytes <= 0) {
    throw new Error(`Not a file size: ${String(bytes)}`);
  }
  if (bytes > limit) {
    throw new Error(`The APK is ${mb(bytes)}; the limit is ${limit / (1024 * 1024)} MB`);
  }
  return bytes;
}

function colonUpper(hex) {
  return hex.toUpperCase().match(/.{2}/g).join(':');
}

/**
 * The signer's SHA-256 from `apksigner verify --print-certs` or
 * `keytool -printcert`, as AA:BB:… . Throws when there is none, or when the
 * output names more than one distinct signer.
 */
export function parseSignerSha256(output) {
  const found = new Set();
  for (const m of output.matchAll(/certificate SHA-256 digest:\s*([0-9a-fA-F]{64})\b/g)) {
    found.add(colonUpper(m[1]));
  }
  for (const m of output.matchAll(/SHA256:\s*((?:[0-9A-Fa-f]{2}:){31}[0-9A-Fa-f]{2})\b/g)) {
    found.add(m[1].toUpperCase());
  }
  if (found.size === 0) throw new Error('No SHA-256 signer in the output — is the APK signed?');
  if (found.size > 1) throw new Error(`More than one signer: ${[...found].join(', ')}`);
  return [...found][0];
}

/** Throws unless the output's single signer is the upload key. */
export function assertUploadSigner(output, expected = UPLOAD_KEY_SHA256) {
  const actual = parseSignerSha256(output);
  if (actual !== expected) {
    throw new Error(`Signed with ${actual}, which is not the upload key ${expected}`);
  }
}

/** package name, versionCode and versionName from `aapt2 dump badging`. */
export function parseBadging(output) {
  const line = output.split('\n').find((l) => l.startsWith('package:'));
  if (!line) throw new Error('No package line in the aapt2 badging output');
  const field = (name) => line.match(new RegExp(`\\b${name}='([^']*)'`))?.[1];
  return {
    packageName: field('name'),
    versionCode: Number(field('versionCode')),
    versionName: field('versionName'),
  };
}

/** The ABI in a split APK's name, e.g. app-arm64-v8a-release.apk → arm64-v8a. */
export function abiFromApkName(path) {
  const name = basename(path);
  const abi = ABIS.find((a) => name.includes(`-${a}-`));
  if (!abi) throw new Error(`No known ABI (${ABIS.join(', ')}) in the APK name ${name}`);
  return abi;
}

function httpsBase(baseUrl) {
  let url;
  try {
    url = new URL(baseUrl);
  } catch {
    throw new Error(`The base url must be an https URL, not ${JSON.stringify(baseUrl)}`);
  }
  if (url.protocol !== 'https:') {
    throw new Error(`The base url must be https, not ${url.protocol}`);
  }
  return url.href.replace(/\/+$/, '');
}

/** The document the download page and the update check read. */
export function buildLatestJson({ versionName, versionCode, publishedAt, baseUrl, files }) {
  if (typeof versionName !== 'string' || !/^\d+\.\d+\.\d+$/.test(versionName)) {
    throw new Error(`versionName must look like 1.0.12, not ${JSON.stringify(versionName)}`);
  }
  if (typeof versionCode !== 'number' || !Number.isInteger(versionCode) || versionCode <= 0) {
    throw new Error(`versionCode must be a positive integer, not ${JSON.stringify(versionCode)}`);
  }
  const base = httpsBase(baseUrl);
  const dir = `${versionName}-${versionCode}`;

  const out = {};
  for (const file of files) {
    if (!ABIS.includes(file.abi)) throw new Error(`Unknown ABI ${JSON.stringify(file.abi)}`);
    if (out[file.abi]) throw new Error(`${file.abi} is listed twice`);
    if (typeof file.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(file.sha256)) {
      throw new Error(`${file.abi}: sha256 must be 64 lowercase hex characters`);
    }
    checkSize(file.bytes);
    out[file.abi] = {
      url: `${base}/${dir}/${encodeURIComponent(file.name)}`,
      bytes: file.bytes,
      sha256: file.sha256,
    };
  }
  if (!out['arm64-v8a']) throw new Error('The arm64-v8a APK is required');

  return { app: APP_ID, versionName, versionCode, publishedAt, files: out };
}

// ── CLI ─────────────────────────────────────────────────────────────────

function buildTools() {
  if (process.env.ANDROID_BUILD_TOOLS) return process.env.ANDROID_BUILD_TOOLS;
  const sdk = process.env.ANDROID_HOME ?? join(homedir(), 'Library/Android/sdk');
  const root = join(sdk, 'build-tools');
  const newest = readdirSync(root)
    .filter((v) => /^\d+\.\d+\.\d+/.test(v))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
    .pop();
  if (!newest) throw new Error(`No Android build-tools under ${root}`);
  return join(root, newest);
}

function run(tool, args) {
  const res = spawnSync(tool, args, { encoding: 'utf8' });
  if (res.status !== 0) {
    throw new Error(`${basename(tool)} ${args[0]} failed:\n${res.stderr || res.stdout}`);
  }
  return res.stdout;
}

function stage(argv) {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      'version-name': { type: 'string' },
      'version-code': { type: 'string' },
      'base-url': { type: 'string' },
      'out-dir': { type: 'string' },
    },
  });
  const versionName = values['version-name'];
  const versionCode = Number(values['version-code']);
  const outDir = values['out-dir'];
  if (!outDir || positionals.length === 0) {
    throw new Error('usage: stage --version-name --version-code --base-url --out-dir <apk>...');
  }
  const tools = buildTools();
  const dir = `${versionName}-${versionCode}`;
  mkdirSync(join(outDir, dir), { recursive: true });

  const files = positionals.map((apk) => {
    const abi = abiFromApkName(apk);
    assertUploadSigner(run(join(tools, 'apksigner'), ['verify', '--print-certs', apk]));
    const badging = parseBadging(run(join(tools, 'aapt2'), ['dump', 'badging', apk]));
    if (badging.packageName !== APP_ID) {
      throw new Error(`${apk} is ${badging.packageName}, not ${APP_ID}`);
    }
    if (badging.versionCode !== versionCode || badging.versionName !== versionName) {
      throw new Error(
        `${apk} is ${badging.versionName} (${badging.versionCode}), not ${versionName} (${versionCode})`,
      );
    }
    const bytes = checkSize(statSync(apk).size);
    const sha256 = createHash('sha256').update(readFileSync(apk)).digest('hex');
    const name = `marzi-staff-${dir}-${abi}.apk`;
    copyFileSync(apk, join(outDir, dir, name));
    console.warn(`ok  ${abi}  ${mb(bytes)}  ${sha256}`);
    return { abi, name, bytes, sha256 };
  });

  const latest = buildLatestJson({
    versionName,
    versionCode,
    publishedAt: new Date().toISOString(),
    baseUrl: values['base-url'],
    files,
  });
  writeFileSync(join(outDir, 'latest.json'), `${JSON.stringify(latest, null, 2)}\n`);
  console.warn(`wrote ${join(outDir, 'latest.json')}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [command, ...rest] = process.argv.slice(2);
  try {
    if (command !== 'stage') throw new Error('usage: apk-checks.mjs stage …');
    stage(rest);
  } catch (err) {
    console.error(`apk-checks: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  }
}
